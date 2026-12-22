using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Assistant;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Insights;

public sealed record PlanItem(string Kind, string Title, int Minutes, string Href, string? Topic = null);
public sealed record PlanDay(string Date, int Minutes, List<PlanItem> Items);
public sealed record PlanInput(int MinutesPerDay, DateOnly Start, List<(string Slug, string Title, int Minutes, string Topic)> NextLessons,
    List<(string Topic, int Mastery, string? LessonSlug)> WeakTopics, List<(string Code, string Title)> Tasks, string? QuizLevel);

/// <summary>
/// Study time and study plans. Time comes from a page heartbeat (only while the tab is visible and the student is active);
/// the 7-day plan is built deterministically from the next lessons, the weakest topics and open practice tasks, sized to the
/// student's minutes per day. An optional AI note (Gemini) adds a friendly explanation; the plan itself never depends on it.
/// </summary>
public sealed partial class StudyService(ApplicationDbContext db, IModelClient ai, ILogger<StudyService> log)
{
    public const int BeatSeconds = 30;
    private const int DailyCap = 16 * 3600;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static ApiException Bad(string code, string message, int status = 400) => new(status, code, message);

    [GeneratedRegex(@"^/?[a-z0-9/_.-]{1,80}$")] private static partial Regex PagePattern();

    // ------------------------------------------------------------------ heartbeat
    public async Task<object> BeatAsync(int userId, string? page, CancellationToken ct)
    {
        var now = DateTime.UtcNow; var day = DateOnly.FromDateTime(now);
        var key = page is not null && PagePattern().IsMatch(page.ToLowerInvariant()) ? page.ToLowerInvariant().TrimStart('/') : "other";
        for (var attempt = 0; ; attempt++)
        {
            var row = await db.StudyActivity.FirstOrDefaultAsync(d => d.UserId == userId && d.DayUtc == day, ct);
            var credited = 0;
            if (row is null) { row = new StudyActivity { UserId = userId, DayUtc = day, LastBeatAtUtc = now }; db.StudyActivity.Add(row); credited = BeatSeconds; }
            else if ((now - row.LastBeatAtUtc).TotalSeconds >= BeatSeconds - 5) credited = BeatSeconds;   // beats closer together (other tabs) add nothing
            credited = Math.Min(credited, Math.Max(0, DailyCap - row.ActiveSeconds));
            if (credited > 0)
            {
                row.ActiveSeconds += credited; row.Beats++; row.LastBeatAtUtc = now;
                var pages = JsonSerializer.Deserialize<Dictionary<string, int>>(row.PagesJson) ?? [];
                pages[key] = pages.GetValueOrDefault(key) + credited;
                row.PagesJson = JsonSerializer.Serialize(pages.OrderByDescending(p => p.Value).Take(15).ToDictionary(p => p.Key, p => p.Value));
            }
            try { await db.SaveChangesAsync(ct); return new { day = day.ToString("yyyy-MM-dd"), minutesToday = row.ActiveSeconds / 60, credited }; }
            catch (DbUpdateException) when (attempt == 0) { db.ChangeTracker.Clear(); }   // two tabs created today's row at once: retry as an update
        }
    }

    public async Task<int> AverageMinutesAsync(int userId, CancellationToken ct)
    {
        var from = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-6));
        var seconds = await db.StudyActivity.Where(d => d.UserId == userId && d.DayUtc >= from).SumAsync(d => (int?)d.ActiveSeconds, ct) ?? 0;
        return (int)Math.Round(seconds / 60.0 / 7);
    }

    // ------------------------------------------------------------------ plan building (pure, unit-tested)
    public static List<PlanDay> Build(PlanInput input)
    {
        var lessons = new Queue<(string Slug, string Title, int Minutes, string Topic)>(input.NextLessons);
        var weak = new Queue<(string Topic, int Mastery, string? LessonSlug)>(input.WeakTopics);
        var tasks = new Queue<(string Code, string Title)>(input.Tasks);
        var budget = input.MinutesPerDay; var days = new List<PlanDay>();
        for (var i = 0; i < 7; i++)
        {
            var items = new List<PlanItem>(); var left = budget;
            void Add(PlanItem item) { items.Add(item); left -= item.Minutes; }
            if (i == 6)
            {
                Add(new PlanItem("review", "Weekly review: redo the lesson checks you found hardest", Math.Min(15, budget), "progress.html"));
                if (input.QuizLevel is not null && left >= 10) Add(new PlanItem("quiz", $"Take the {input.QuizLevel} quiz", Math.Min(20, left), "learning-path.html"));
            }
            else
            {
                if ((i % 3 == 1 || lessons.Count == 0) && weak.TryDequeue(out var w))
                    Add(new PlanItem("review", $"Review {w.Topic} (mastery {w.Mastery}/100)", Math.Min(15, budget), w.LessonSlug is null ? "progress.html" : $"lesson.html?lesson={Uri.EscapeDataString(w.LessonSlug)}", w.Topic));
                while (lessons.TryPeek(out var l) && (items.Count == 0 || l.Minutes <= left))
                {
                    lessons.Dequeue(); Add(new PlanItem("lesson", l.Title, Math.Max(10, l.Minutes), $"lesson.html?lesson={Uri.EscapeDataString(l.Slug)}", l.Topic));
                }
                if (left >= 15 && tasks.TryDequeue(out var t)) Add(new PlanItem("practice", $"Practice task: {t.Title}", Math.Min(25, left), $"workspace.html?task={Uri.EscapeDataString(t.Code)}"));
                if (items.Count == 0) Add(new PlanItem("practice", "Free practice in the code editor", Math.Min(20, budget), "workspace.html"));
            }
            days.Add(new PlanDay(input.Start.AddDays(i).ToString("yyyy-MM-dd"), items.Sum(x => x.Minutes), items));
        }
        return days;
    }

    // ------------------------------------------------------------------ plan from the database
    private async Task<PlanInput> InputAsync(int userId, int minutes, CancellationToken ct)
    {
        var languageId = await db.StudentProfiles.Where(p => p.UserId == userId).Select(p => (int?)p.PreferredLanguageId).FirstOrDefaultAsync(ct);
        var enrollment = await db.Enrollments.Where(e => e.StudentId == userId && (languageId == null || e.Course.LanguageId == languageId))
            .OrderByDescending(e => e.EnrolledAtUtc).Select(e => new { e.EnrollmentId, e.CourseId }).FirstOrDefaultAsync(ct);
        var courseId = enrollment?.CourseId ?? await db.Courses.Where(c => languageId != null && c.LanguageId == languageId).Select(c => (int?)c.CourseId).FirstOrDefaultAsync(ct);
        var start = DateOnly.FromDateTime(DateTime.UtcNow);
        if (courseId is null) return new PlanInput(minutes, start, [], [], [], null);

        var done = enrollment is null ? [] : await db.LessonCompletions.Where(c => c.EnrollmentId == enrollment.EnrollmentId).Select(c => c.LessonId).ToListAsync(ct);
        var lessons = await db.Lessons.Where(l => l.Level.CourseId == courseId && l.PublicationStatus == "Published" && l.Level.PublicationStatus == "Published")
            .OrderBy(l => l.Level.SortOrder).ThenBy(l => l.SortOrder)
            .Select(l => new { l.LessonId, l.Slug, l.Title, l.EstimatedMinutes, l.LevelId, Level = l.Level.Title, LevelNo = l.Level.SortOrder, Topic = l.Topic.Name, l.TopicId }).ToListAsync(ct);
        var next = lessons.Where(l => !done.Contains(l.LessonId)).ToList();
        var currentLevel = next.FirstOrDefault()?.LevelId;

        var insight = await db.StudentInsights.AsNoTracking().FirstOrDefaultAsync(i => i.UserId == userId, ct);
        var topics = insight is null ? [] : JsonSerializer.Deserialize<List<TopicMastery>>(insight.MasteryJson, Json) ?? [];
        var weak = topics.Where(t => t.Mastery < 60 && t.Answers >= 1).Take(3)
            .Select(t => { var name = Regex.Replace(t.Topic, @"^[^·]+·\s*", ""); return (name, t.Mastery, lessons.FirstOrDefault(l => l.Topic == name)?.Slug); }).ToList();

        var passedTasks = enrollment is null ? [] : await db.CodeSubmissions.Where(s => s.EnrollmentId == enrollment.EnrollmentId && s.EvaluationStatus == "Completed"
                && db.SubmissionTestResults.Any(r => r.SubmissionId == s.SubmissionId) && !db.SubmissionTestResults.Any(r => r.SubmissionId == s.SubmissionId && !r.Passed)).Select(s => s.TaskId).Distinct().ToListAsync(ct);
        var tasks = currentLevel is null ? [] : await db.CodingTasks.Where(t => t.LevelId == currentLevel && t.PublicationStatus == "Published" && !passedTasks.Contains(t.TaskId))
            .OrderBy(t => t.SortOrder).Select(t => new { t.TaskCode, t.Title }).Take(4).ToListAsync(ct);

        var levelLessonsLeft = next.Count(l => l.LevelId == currentLevel);
        var quizLevel = next.FirstOrDefault() is { } first && levelLessonsLeft <= 4 ? $"Level {first.LevelNo}" : null;
        return new PlanInput(minutes, start, next.Take(30).Select(l => (l.Slug, l.Title, (int)l.EstimatedMinutes, l.Topic)).ToList(), weak, tasks.Select(t => (t.TaskCode, t.Title)).ToList(), quizLevel);
    }

    public async Task<object> CurrentAsync(int userId, CancellationToken ct)
    {
        var plan = await db.StudyPlans.AsNoTracking().Where(p => p.UserId == userId).OrderByDescending(p => p.CreatedAtUtc).ThenByDescending(p => p.PlanId).FirstOrDefaultAsync(ct);
        return new { plan = plan is null ? null : Shape(plan), averageMinutes = await AverageMinutesAsync(userId, ct), aiAvailable = ai.Available };
    }

    public async Task<object> GenerateAsync(int userId, int? chosen, bool useAverage, bool withAiNote, CancellationToken ct)
    {
        if (chosen is not null && (chosen < 10 || chosen > 240)) throw Bad("invalid_record", "Choose between 10 and 240 minutes a day.");
        var average = await AverageMinutesAsync(userId, ct);
        var previous = await db.StudyPlans.AsNoTracking().Where(p => p.UserId == userId && p.MinutesSource == "chosen").OrderByDescending(p => p.CreatedAtUtc).Select(p => (short?)p.MinutesPerDay).FirstOrDefaultAsync(ct);
        var (minutes, source) = chosen is not null ? (chosen.Value, "chosen")
            : previous is not null && !useAverage ? (previous.Value, "chosen")
            : average >= 10 ? (Math.Clamp((int)(Math.Round(average / 5.0) * 5), 10, 240), "average") : (30, "default");
        var input = await InputAsync(userId, minutes, ct);
        var days = Build(input);
        var plan = new StudyPlan
        {
            UserId = userId, CreatedAtUtc = DateTime.UtcNow, StartDayUtc = input.Start, MinutesPerDay = (short)minutes, MinutesSource = source,
            PlanJson = JsonSerializer.Serialize(new { days, focusTopics = input.WeakTopics.Select(w => w.Topic).ToList(), lessonsLeft = input.NextLessons.Count }, Json),
            CoachNote = RuleNote(input, minutes, source, average)
        };
        if (withAiNote && ai.Available)
        {
            try
            {
                var data = new JsonObject
                {
                    ["minutesPerDay"] = minutes, ["minutesSource"] = source, ["averageMinutesLast7Days"] = average,
                    ["focusTopics"] = new JsonArray(input.WeakTopics.Select(w => (JsonNode)JsonValue.Create(w.Topic)!).ToArray()),
                    ["days"] = JsonNode.Parse(JsonSerializer.Serialize(days, Json))
                };
                const string instructions = "You are a friendly programming study coach. Input: a student's 7-day study plan as JSON. Return JSON {note:string}. " +
                    "note: 2 to 4 short, warm sentences in English for the student: why the plan looks like this (time per day, focus topics), one study tip. " +
                    "Do not change or add plan items, do not invent data, no markdown.";
                var result = await ai.AskAsync(instructions, data, ct);
                if (result?["note"] is JsonValue v && v.TryGetValue<string>(out var note) && note.Trim().Length is > 0 and <= 1500) plan.CoachNote = note.Trim();
            }
            catch (AssistantException e) { log.LogInformation("AI study note skipped: {Code}", e.Code); }   // the rule-based note stays
        }
        db.StudyPlans.Add(plan); await db.SaveChangesAsync(ct);
        return new { plan = Shape(plan), averageMinutes = average, aiAvailable = ai.Available };
    }

    private static string RuleNote(PlanInput input, int minutes, string source, int average)
    {
        var why = source switch
        {
            "average" => $"You studied about {average} minutes a day this week, so each day has about {minutes} minutes.",
            "default" => $"We do not know your rhythm yet, so each day starts with {minutes} minutes. Choose your own time above.",
            _ => $"Each day fits the {minutes} minutes you chose."
        };
        var focus = input.WeakTopics.Count > 0 ? $" Short reviews of {string.Join(", ", input.WeakTopics.Select(w => w.Topic))} are mixed in because those topics need more practice." : "";
        var lessons = input.NextLessons.Count == 0 ? " You finished every lesson of this path, so the week is practice and review." : "";
        return why + focus + lessons + " Short daily sessions beat one long session.";
    }

    public async Task<object> MarkAsync(int userId, int planId, int day, bool done, CancellationToken ct)
    {
        if (day is < 0 or > 6) throw Bad("invalid_record", "Day must be 0 to 6.");
        var plan = await db.StudyPlans.FirstOrDefaultAsync(p => p.PlanId == planId && p.UserId == userId, ct) ?? throw Bad("not_found", "Plan not found.", 404);
        plan.DoneMask = (short)(done ? plan.DoneMask | (1 << day) : plan.DoneMask & ~(1 << day));
        await db.SaveChangesAsync(ct);
        return Shape(plan);
    }

    private static object Shape(StudyPlan p)
    {
        var body = JsonNode.Parse(p.PlanJson)!.AsObject();
        return new
        {
            id = p.PlanId, createdAt = DateTime.SpecifyKind(p.CreatedAtUtc, DateTimeKind.Utc).ToString("o", CultureInfo.InvariantCulture), start = p.StartDayUtc.ToString("yyyy-MM-dd"),
            minutesPerDay = p.MinutesPerDay, minutesSource = p.MinutesSource, coachNote = p.CoachNote,
            done = Enumerable.Range(0, 7).Select(i => (p.DoneMask & (1 << i)) != 0).ToList(),
            days = body["days"], focusTopics = body["focusTopics"], lessonsLeft = body["lessonsLeft"]
        };
    }
}
