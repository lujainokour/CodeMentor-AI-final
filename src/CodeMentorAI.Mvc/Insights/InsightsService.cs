using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Assistant;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Insights;

public sealed record Reason(string Feature, string Text, double Effect);

/// <summary>
/// Student level and risk insights. Loads each student's learning history from SQL Server, turns it into the 14 model inputs,
/// runs the ONNX risk model, estimates topic mastery with BKT and stores one snapshot per student (StudentInsights).
/// Admins see every student; a student sees only their own level and mastery, never the risk wording.
/// </summary>
public sealed class InsightsService(ApplicationDbContext db, RiskModel model, IModelClient ai, ILogger<InsightsService> log)
{
    public static readonly TimeSpan Fresh = TimeSpan.FromHours(6);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static string? Iso(DateTime? d) => d is null ? null : DateTime.SpecifyKind(d.Value, DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    private static ApiException Bad(string code, string message, int status = 400) => new(status, code, message);

    private IQueryable<Data.Entities.User> Students() => db.Users.AsNoTracking().Where(u => u.RoleCode == "Student" && u.Email != CurriculumSeeder.OwnerEmail);

    // ------------------------------------------------------------------ loading
    public async Task<Dictionary<int, StudentEvents>> LoadAsync(ICollection<int>? userIds, CancellationToken ct)
    {
        var users = await Students().Where(u => userIds == null || userIds.Contains(u.UserId)).Select(u => new { u.UserId, u.CreatedAtUtc }).ToListAsync(ct);
        var ids = users.Select(u => u.UserId).ToList();
        var experience = await db.StudentProfiles.AsNoTracking().Where(p => ids.Contains(p.UserId)).ToDictionaryAsync(p => p.UserId, p => p.ExperienceCode, ct);
        var map = users.ToDictionary(u => u.UserId, u => new StudentEvents
        {
            UserId = u.UserId, CreatedAtUtc = u.CreatedAtUtc,
            Experience = experience.GetValueOrDefault(u.UserId) switch { "Experienced" => 2, "SomeExperience" => 1, _ => 0 }
        });

        foreach (var l in await (from c in db.LessonCompletions.AsNoTracking() join e in db.Enrollments on c.EnrollmentId equals e.EnrollmentId
                                 where ids.Contains(e.StudentId) && c.CompletedAtUtc != null select new { e.StudentId, At = c.CompletedAtUtc!.Value }).ToListAsync(ct))
            map[l.StudentId].Lessons.Add(l.At);

        var answers = await (from aa in db.AttemptAnswers.AsNoTracking()
                             join at in db.AssessmentAttempts on aa.AttemptId equals at.AttemptId
                             join a in db.Assessments on at.AssessmentId equals a.AssessmentId
                             join q in db.Questions on aa.QuestionId equals q.QuestionId
                             join t in db.Topics on q.TopicId equals t.TopicId
                             where ids.Contains(at.UserId) && (a.Kind == "LessonCheck" || a.Kind == "LevelQuiz") && (aa.AnsweredAtUtc != null || at.SubmittedAtUtc != null)
                             select new
                             {
                                 at.UserId, a.Kind, aa.QuestionId, At = aa.AnsweredAtUtc ?? at.SubmittedAtUtc!.Value,
                                 Correct = aa.OptionId != null && db.QuestionOptions.Any(o => o.OptionId == aa.OptionId && o.IsCorrect),
                                 Topic = t.Language.Name + " · " + t.Name
                             }).ToListAsync(ct);
        foreach (var a in answers) (a.Kind == "LessonCheck" ? map[a.UserId].Checks : map[a.UserId].QuizAnswers).Add((a.At, a.QuestionId, a.Correct, a.Topic));

        foreach (var q in await (from s in db.VAssessmentScores.AsNoTracking() join a in db.Assessments on s.AssessmentId equals a.AssessmentId
                                 where ids.Contains(s.UserId) && a.Kind == "LevelQuiz" && s.SubmittedAtUtc != null select new { s.UserId, At = s.SubmittedAtUtc!.Value, s.ScorePercent }).ToListAsync(ct))
            map[q.UserId].Quizzes.Add((q.At, q.ScorePercent));

        foreach (var c in await (from s in db.CodeSubmissions.AsNoTracking() join e in db.Enrollments on s.EnrollmentId equals e.EnrollmentId
                                 where ids.Contains(e.StudentId) && s.SubmittedAtUtc != null
                                 select new
                                 {
                                     e.StudentId, At = s.SubmittedAtUtc!.Value,
                                     Passed = s.EvaluationStatus == "Completed" && db.SubmissionTestResults.Any(r => r.SubmissionId == s.SubmissionId) && !db.SubmissionTestResults.Any(r => r.SubmissionId == s.SubmissionId && !r.Passed)
                                 }).ToListAsync(ct))
            map[c.StudentId].Code.Add((c.At, c.Passed));

        foreach (var a in await db.AssistantAttempts.AsNoTracking().Where(a => ids.Contains(a.UserId)).Select(a => new { a.UserId, a.CreatedAtUtc }).ToListAsync(ct))
            map[a.UserId].Assistant.Add(a.CreatedAtUtc);

        foreach (var h in await (from w in db.TaskWorkspaceStates.AsNoTracking() join e in db.Enrollments on w.EnrollmentId equals e.EnrollmentId
                                 where ids.Contains(e.StudentId) && w.HintsRevealedCount > 0 select new { e.StudentId, w.StateUpdatedAtUtc, w.HintsRevealedCount }).ToListAsync(ct))
            map[h.StudentId].Hints.Add((h.StateUpdatedAtUtc, h.HintsRevealedCount));

        var since = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-60));
        foreach (var d in await db.StudyActivity.AsNoTracking().Where(d => ids.Contains(d.UserId) && d.DayUtc >= since).Select(d => new { d.UserId, d.DayUtc, d.ActiveSeconds }).ToListAsync(ct))
            map[d.UserId].StudyDays.Add((d.DayUtc, d.ActiveSeconds));
        return map;
    }

    // ------------------------------------------------------------------ computing
    public sealed record Snapshot(int UserId, float[] Features, double Risk, bool AtRisk, string Level, int? Overall, List<TopicMastery> Topics, List<Reason> Reasons);

    public List<Snapshot> Compute(IEnumerable<StudentEvents> students, DateTime now)
    {
        var list = students.ToList();
        var rows = list.Select(s => FeatureExtractor.Extract(s, now, model.Offset)).ToList();
        var risks = model.Predict(rows.Select(model.Clip).ToList());
        return list.Select((s, i) =>
        {
            var topics = Mastery.ByTopic(s.Checks.Concat(s.QuizAnswers).Select(a => (a.Topic, a.At, a.Correct)));
            var overall = Mastery.Overall(topics);
            var answers = s.Checks.Count + s.QuizAnswers.Count;
            var atRisk = risks[i] >= RiskModel.Threshold;
            return new Snapshot(s.UserId, rows[i], risks[i], atRisk, Mastery.Level(overall, answers, s.Lessons.Count), overall, topics, Reasons(rows[i], atRisk));
        }).ToList();
    }

    /// <summary>The three inputs that moved this prediction the most, in the direction of the result.</summary>
    public List<Reason> Reasons(float[] row, bool atRisk)
    {
        var effects = model.Contributions(model.Clip(row));
        return Enumerable.Range(0, row.Length)
            .Where(i => atRisk ? effects[i] > 0.01 : effects[i] < -0.01)
            .OrderByDescending(i => Math.Abs(effects[i])).Take(3)
            .Select(i => new Reason(RiskModel.Features[i], Describe(i, row[i], model.Offset[i]), Math.Round(effects[i], 3))).ToList();
    }

    private static string Describe(int i, float v, float neutral)
    {
        var n = (int)Math.Round(v); string Pct(float x) => $"{Math.Round(x * 100)}%";
        bool None() => Math.Abs(v - neutral) < 1e-6;
        return RiskModel.Features[i] switch
        {
            "active_days" => $"Studied on {n} of the last 14 days",
            "events" => $"{n} learning actions in the last 14 days",
            "lessons_completed" => $"{n} lessons completed in the last 14 days",
            "check_attempts" => $"{n} lesson-check answers in the last 14 days",
            "check_accuracy" => None() ? "No lesson checks answered recently" : $"{Pct(v)} of lesson-check answers correct",
            "first_try_rate" => None() ? "No new questions tried recently" : $"{Pct(v)} of questions right on the first try",
            "code_submissions" => $"{n} code submissions in the last 14 days",
            "code_pass_rate" => None() ? "No code submitted recently" : $"{Pct(v)} of code submissions passed all tests",
            "quiz_attempts" => $"{n} level quizzes taken in the last 14 days",
            "best_quiz_score" => None() ? "No level quiz taken recently" : $"Best level-quiz score {n}%",
            "hints_used" => $"{n} hints used in the last 14 days",
            "days_since_last" => v < 1 ? "Active today" : $"Last active {Math.Round(v)} days ago",
            "activity_trend" => n == 0 ? "Same activity as the week before" : n > 0 ? $"{n} more actions than the week before" : $"{-n} fewer actions than the week before",
            "experience" => n switch { 2 => "Experienced programmer", 1 => "Some programming experience", _ => "Beginner programmer" },
            _ => RiskModel.Features[i]
        };
    }

    /// <summary>Recomputes and stores snapshots. userIds null = every student.</summary>
    public async Task<int> RefreshAsync(ICollection<int>? userIds, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var snapshots = Compute((await LoadAsync(userIds, ct)).Values, now);
        var ids = snapshots.Select(s => s.UserId).ToList();
        var existing = await db.StudentInsights.Where(x => ids.Contains(x.UserId)).ToDictionaryAsync(x => x.UserId, ct);
        foreach (var s in snapshots)
        {
            if (!existing.TryGetValue(s.UserId, out var row)) { row = new StudentInsight { UserId = s.UserId }; db.StudentInsights.Add(row); }
            row.ComputedAtUtc = now; row.ModelVersion = RiskModel.Version;
            row.RiskProbability = Math.Round((decimal)s.Risk, 4); row.AtRisk = s.AtRisk; row.Level = s.Level;
            row.OverallMastery = s.Overall is null ? null : (byte)Math.Clamp(s.Overall.Value, 0, 100);
            row.FeaturesJson = JsonSerializer.Serialize(RiskModel.Features.Select((f, i) => new { f, v = s.Features[i] }).ToDictionary(x => x.f, x => Math.Round(x.v, 4)), Json);
            row.MasteryJson = JsonSerializer.Serialize(s.Topics, Json);
            row.ReasonsJson = JsonSerializer.Serialize(s.Reasons, Json);
        }
        await db.SaveChangesAsync(ct);
        return snapshots.Count;
    }

    public async Task EnsureFreshAsync(ICollection<int>? userIds, CancellationToken ct)
    {
        var cutoff = DateTime.UtcNow - Fresh;
        var stale = await Students().Where(u => userIds == null || userIds.Contains(u.UserId))
            .Where(u => !db.StudentInsights.Any(i => i.UserId == u.UserId && i.ComputedAtUtc >= cutoff && i.ModelVersion == RiskModel.Version)).Select(u => u.UserId).ToListAsync(ct);
        if (stale.Count > 0) await RefreshAsync(stale, ct);
    }

    /// <summary>The student's own view follows what they just did, so it is not served from the six-hour snapshot.</summary>
    public async Task EnsureCurrentAsync(int userId, CancellationToken ct)
    {
        var cutoff = DateTime.UtcNow.AddSeconds(-20);
        if (!await db.StudentInsights.AnyAsync(i => i.UserId == userId && i.ComputedAtUtc >= cutoff && i.ModelVersion == RiskModel.Version, ct)) await RefreshAsync([userId], ct);
    }

    /// <summary>"Slowed down" is said only to a student who studied before and has really been away; the pilot risk model alone also flags brand-new students.</summary>
    public static bool SlowedDown(StudentInsight i)
    {
        if (!i.AtRisk || i.Level == "New") return false;
        try { return (JsonSerializer.Deserialize<Dictionary<string, double>>(i.FeaturesJson, Json) ?? []).GetValueOrDefault("days_since_last") >= 3; }
        catch (JsonException) { return false; }
    }

    public static string RhythmMessage(StudentInsight i) => i.Level == "New" ? "Welcome! Finish your first lesson and its check to see your level here."
        : SlowedDown(i) ? "Your study rhythm slowed down a little. A short session today will help you keep going."
        : i.AtRisk ? "Good to see you here. A short session each day will help you keep going." : "You are keeping a good rhythm. Keep it up!";

    // ------------------------------------------------------------------ admin views
    public async Task<object> AdminListAsync(bool includeTest, CancellationToken ct)
    {
        await EnsureFreshAsync(null, ct);
        var rows = await (from u in Students()
                          join c in db.UserCredentials.AsNoTracking() on u.UserId equals c.UserId
                          join i in db.StudentInsights.AsNoTracking() on u.UserId equals i.UserId
                          join p in db.StudentProfiles.AsNoTracking() on u.UserId equals p.UserId into pp
                          from p in pp.DefaultIfEmpty()
                          select new { u.UserId, c.PublicId, u.FullName, u.Email, u.AccountStatus, Language = p == null ? null : p.PreferredLanguage.Name, Insight = i }).ToListAsync(ct);
        if (!includeTest) rows = rows.Where(r => !Admin.AdminService.IsTest(r.Email)).ToList();
        var ids = rows.Select(r => r.UserId).ToList();
        var seen = (await db.UserSessions.AsNoTracking().Where(s => ids.Contains(s.UserId)).GroupBy(s => s.UserId).Select(g => new { g.Key, Last = g.Max(s => s.LastSeenAtUtc) }).ToListAsync(ct)).ToDictionary(x => x.Key, x => x.Last);
        var week = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-6));
        var minutes = (await db.StudyActivity.AsNoTracking().Where(d => ids.Contains(d.UserId) && d.DayUtc >= week).GroupBy(d => d.UserId).Select(g => new { g.Key, S = g.Sum(d => d.ActiveSeconds) }).ToListAsync(ct)).ToDictionary(x => x.Key, x => x.S / 60);
        var students = rows.Select(r =>
        {
            var topics = JsonSerializer.Deserialize<List<TopicMastery>>(r.Insight.MasteryJson, Json) ?? [];
            return new
            {
                id = r.PublicId.ToString(), name = r.FullName, email = r.Email, isTest = Admin.AdminService.IsTest(r.Email), status = r.AccountStatus == "Suspended" ? "suspended" : "enabled",
                language = r.Language ?? "Not chosen", level = r.Insight.Level, mastery = (int?)r.Insight.OverallMastery,
                risk = (double)r.Insight.RiskProbability, atRisk = r.Insight.AtRisk,
                weakTopics = topics.Where(t => t.Answers >= 2 && t.Mastery < 60).Take(3).Select(t => t.Topic).ToList(),
                reasons = (JsonSerializer.Deserialize<List<Reason>>(r.Insight.ReasonsJson, Json) ?? []).Select(x => x.Text).ToList(),
                studyMinutesThisWeek = minutes.GetValueOrDefault(r.UserId),
                lastSeenAt = Iso(seen.TryGetValue(r.UserId, out var s) ? s : null), computedAt = Iso(r.Insight.ComputedAtUtc), hasAiSummary = r.Insight.AiSummary != null
            };
        }).OrderByDescending(s => s.atRisk).ThenByDescending(s => s.risk).ThenBy(s => s.name, StringComparer.OrdinalIgnoreCase).ToList();
        return new
        {
            source = "sql-server", model = ModelInfo(),
            totals = new { students = students.Count, atRisk = students.Count(s => s.atRisk), byLevel = InsightsModel.Levels.ToDictionary(l => l, l => students.Count(s => s.level == l)) },
            students
        };
    }

    public static object ModelInfo() => new
    {
        version = RiskModel.Version, kind = "Logistic regression (scaler + classifier), ONNX Runtime", threshold = RiskModel.Threshold, testAuc = 0.676,
        pilot = true, note = "Pilot model trained on simulated learning data. Use it to decide whom to check on, not to grade students.",
        features = RiskModel.Features, windowDays = FeatureExtractor.WindowDays
    };

    private async Task<(int UserId, Guid PublicId, string Name, string Email, string? Language)> FindAsync(Guid publicId, CancellationToken ct)
    {
        var r = await (from u in Students() join c in db.UserCredentials.AsNoTracking() on u.UserId equals c.UserId
                       join p in db.StudentProfiles.AsNoTracking() on u.UserId equals p.UserId into pp from p in pp.DefaultIfEmpty()
                       where c.PublicId == publicId select new { u.UserId, c.PublicId, u.FullName, u.Email, Language = p == null ? null : p.PreferredLanguage.Name }).FirstOrDefaultAsync(ct)
            ?? throw Bad("not_found", "Student not found.", 404);
        return (r.UserId, r.PublicId, r.FullName, r.Email, r.Language);
    }

    public async Task<object> AdminDetailAsync(Guid publicId, bool recompute, CancellationToken ct)
    {
        var s = await FindAsync(publicId, ct);
        if (recompute) await RefreshAsync([s.UserId], ct); else await EnsureFreshAsync([s.UserId], ct);
        var i = await db.StudentInsights.AsNoTracking().FirstAsync(x => x.UserId == s.UserId, ct);
        var features = JsonSerializer.Deserialize<Dictionary<string, double>>(i.FeaturesJson, Json) ?? [];
        var row = RiskModel.Features.Select(f => (float)features.GetValueOrDefault(f)).ToArray();
        var effects = model.Contributions(model.Clip(row));
        var days = await StudyDaysAsync(s.UserId, 14, ct);
        return new
        {
            source = "sql-server", model = ModelInfo(),
            student = new { id = s.PublicId.ToString(), name = s.Name, email = s.Email, language = s.Language ?? "Not chosen" },
            insight = new
            {
                computedAt = Iso(i.ComputedAtUtc), level = i.Level, mastery = (int?)i.OverallMastery, risk = (double)i.RiskProbability, atRisk = i.AtRisk,
                reasons = JsonSerializer.Deserialize<List<Reason>>(i.ReasonsJson, Json),
                topics = JsonSerializer.Deserialize<List<TopicMastery>>(i.MasteryJson, Json),
                features = RiskModel.Features.Select((f, k) => new { name = f, value = Math.Round(row[k], 3), effect = Math.Round(effects[k], 3) }).ToList(),
                aiSummary = i.AiSummary, aiSummaryAt = Iso(i.AiSummaryAtUtc)
            },
            studyDays = days, aiAvailable = ai.Available
        };
    }

    public async Task<List<object>> StudyDaysAsync(int userId, int count, CancellationToken ct)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow); var from = today.AddDays(-(count - 1));
        var rows = await db.StudyActivity.AsNoTracking().Where(d => d.UserId == userId && d.DayUtc >= from).ToDictionaryAsync(d => d.DayUtc, d => d.ActiveSeconds, ct);
        return Enumerable.Range(0, count).Select(k => from.AddDays(k)).Select(d => (object)new { day = d.ToString("yyyy-MM-dd"), minutes = rows.GetValueOrDefault(d) / 60 }).ToList();
    }

    /// <summary>Optional AI-written summary for the admin. Works only with a model key; the numbers never depend on it.</summary>
    public async Task<object> AiSummaryAsync(Guid publicId, CancellationToken ct)
    {
        if (!ai.Available) throw Bad("assistant_unavailable", "AI summaries need a Gemini or OpenAI key on the server. The level, mastery and risk above do not.", 503);
        var s = await FindAsync(publicId, ct);
        await EnsureFreshAsync([s.UserId], ct);
        var i = await db.StudentInsights.FirstAsync(x => x.UserId == s.UserId, ct);
        var data = new JsonObject
        {
            ["level"] = i.Level, ["overallMastery"] = i.OverallMastery is null ? null : (int)i.OverallMastery, ["riskProbability"] = (double)i.RiskProbability, ["flagged"] = i.AtRisk,
            ["learningPath"] = s.Language ?? "not chosen",
            ["features14Days"] = JsonNode.Parse(i.FeaturesJson), ["topReasons"] = JsonNode.Parse(i.ReasonsJson),
            ["topicMastery"] = JsonNode.Parse(i.MasteryJson)
        };
        const string instructions = "You write short notes for a programming-course administrator about ONE student. Input is JSON with model outputs and learning statistics. " +
            "Return JSON {summary:string}. summary: 3 to 5 plain sentences in English: current level and strongest/weakest topics, recent activity, whether the pilot risk model flagged the student and why, " +
            "and one or two concrete actions the admin or mentor can take. Do not invent data that is not in the input. Do not mention names or emails. Be kind and factual; the model is a pilot, so say 'the model suggests', never certain.";
        try
        {
            var result = await ai.AskAsync(instructions, data, ct);
            var text = result?["summary"] is JsonValue v && v.TryGetValue<string>(out var t) ? t.Trim() : null;
            if (string.IsNullOrWhiteSpace(text)) throw Bad("provider_error", "The AI returned an empty summary. Try again.", 502);
            i.AiSummary = text.Length > 1500 ? text[..1500] : text; i.AiSummaryAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            return new { aiSummary = i.AiSummary, aiSummaryAt = Iso(i.AiSummaryAtUtc) };
        }
        catch (AssistantException e) { log.LogWarning("AI summary failed: {Code}", e.Code); throw new ApiException(e.Status, e.Code, e.Message); }
    }

    // ------------------------------------------------------------------ student's own view (no risk wording)
    public async Task<object> MineAsync(int userId, CancellationToken ct)
    {
        await EnsureCurrentAsync(userId, ct);
        var i = await db.StudentInsights.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == userId, ct) ?? throw Bad("not_found", "No learning data yet.", 404);
        var topics = JsonSerializer.Deserialize<List<TopicMastery>>(i.MasteryJson, Json) ?? [];
        return new
        {
            level = i.Level, mastery = (int?)i.OverallMastery, computedAt = Iso(i.ComputedAtUtc),
            needsAttention = SlowedDown(i),
            message = RhythmMessage(i),
            strongest = topics.Where(t => t.Answers >= 2).OrderByDescending(t => t.Mastery).Take(3).ToList(),
            focus = topics.Where(t => t.Answers >= 1 && t.Mastery < 60).Take(3).ToList(),
            topics,
            studyDays = await StudyDaysAsync(userId, 7, ct)
        };
    }
}
