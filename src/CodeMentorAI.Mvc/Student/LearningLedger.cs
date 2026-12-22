using System.Text.RegularExpressions;
using System.Globalization;
using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Student;

public sealed class LedgerReport
{
    public int Lessons, Quizzes, Tasks, Skipped;
    public List<string> Skips { get; } = [];
    public int Applied => Lessons + Quizzes + Tasks;
}

/// <summary>
/// The relational learning ledger. It turns what the browser reports (the learning record) into rows of the existing tables
/// (StudentProfiles, Enrollments, LessonCompletions, AssessmentAttempts + AttemptAnswers, CodeSubmissions + SubmissionTestResults)
/// and is the AUTHORITY for completion, scores and unlocks:
///   * quiz and lesson-check answers are re-graded here with the answer keys stored in SQL Server (the keys never leave the server);
///     a claimed score that differs from the server's score is refused;
///   * a level is available / completed by the same rules as js/domain/learning.js (all lessons + best quiz >= 70, placement choice);
///   * browser-run coding results are re-checked case by case (input, expected output, normalised comparison) and stored with
///     EvidenceOrigin 'browser-import', because the server cannot execute code;
///   * facts are append-only: nothing is deleted, nothing is invented, and what the database does not hold is never returned as progress.
/// The database's own triggers (lessons before quiz, append-only completions, immutable attempts) are a second line of defence.
/// </summary>
public sealed class LearningLedger(ApplicationDbContext db, PlacementLedger placement)
{
    public const double PassMark = 70;

    // ---------- curriculum graph (server side only: it contains the answer keys) ----------
    private sealed class LevelG { public required Level Level { get; init; } public int Id => Level.SortOrder; public List<Lesson> Lessons { get; init; } = []; public Assessment? Quiz { get; set; } public List<CodingTask> Tasks { get; init; } = []; }
    private sealed class Graph
    {
        public required Course Course { get; init; }
        public List<LevelG> Levels { get; init; } = [];
        public Dictionary<int, Assessment> LessonChecks { get; init; } = [];   // LessonId -> assessment
        public Dictionary<string, (CodingTask Task, LevelG Level)> TasksById { get; init; } = [];
        public Dictionary<string, (Lesson Lesson, LevelG Level)> LessonsById { get; init; } = [];
        public string TaskId(CodingTask t, string language) => language == "python" ? t.TaskCode : t.TaskCode[(language.Length + 1)..];
    }

    private async Task<Graph?> LoadGraphAsync(string language, CancellationToken ct)
    {
        var course = await db.Courses.AsNoTracking().FirstOrDefaultAsync(c => c.Slug == language + "-core", ct);
        if (course is null) return null;
        var levels = await db.Levels.AsNoTracking().Where(l => l.CourseId == course.CourseId).OrderBy(l => l.SortOrder).ToListAsync(ct);
        var ids = levels.Select(l => l.LevelId).ToList();
        var lessons = await db.Lessons.AsNoTracking().Where(l => ids.Contains(l.LevelId)).OrderBy(l => l.SortOrder).ToListAsync(ct);
        var lessonIds = lessons.Select(l => l.LessonId).ToList();
        var assessments = await db.Assessments.AsNoTracking().Include(a => a.Questions).ThenInclude(q => q.QuestionOptions)
            .Where(a => (a.ScopeLevelId != null && ids.Contains(a.ScopeLevelId.Value)) || (a.ScopeLessonId != null && lessonIds.Contains(a.ScopeLessonId.Value))).ToListAsync(ct);
        var tasks = await db.CodingTasks.AsNoTracking().Include(t => t.TaskTestCases).Where(t => ids.Contains(t.LevelId)).OrderBy(t => t.SortOrder).ToListAsync(ct);
        var graph = new Graph { Course = course, LessonChecks = assessments.Where(a => a.ScopeLessonId != null).ToDictionary(a => a.ScopeLessonId!.Value) };
        foreach (var level in levels)
        {
            var g = new LevelG { Level = level, Lessons = lessons.Where(l => l.LevelId == level.LevelId).ToList(), Quiz = assessments.FirstOrDefault(a => a.ScopeLevelId == level.LevelId), Tasks = tasks.Where(t => t.LevelId == level.LevelId).ToList() };
            graph.Levels.Add(g);
            foreach (var l in g.Lessons) graph.LessonsById[l.Slug] = (l, g);
            foreach (var t in g.Tasks) graph.TasksById[graph.TaskId(t, language)] = (t, g);
        }
        return graph;
    }

    // ---------- the student's facts ----------
    private sealed record AttemptView(int AttemptId, int Correct, int Total, int Score, List<int?> Answers, DateTime At);
    private sealed class State
    {
        public Enrollment? Enrollment;
        public HashSet<string> Lessons = [];
        public Dictionary<int, List<AttemptView>> Attempts = [];
        public HashSet<string> PassedTasks = [];
        public HashSet<(int TaskId, DateTime At)> Submissions = [];
        public int? Best(int level) => Attempts.TryGetValue(level, out var a) && a.Count > 0 ? a.Max(x => x.Score) : null;
    }

    private async Task<State> LoadStateAsync(int userId, Graph graph, string language, CancellationToken ct)
    {
        var s = new State { Enrollment = await db.Enrollments.AsNoTracking().FirstOrDefaultAsync(e => e.StudentId == userId && e.CourseId == graph.Course.CourseId, ct) };
        if (s.Enrollment is { } e)
        {
            var done = await db.LessonCompletions.AsNoTracking().Where(c => c.EnrollmentId == e.EnrollmentId).Select(c => c.LessonId).ToListAsync(ct);
            foreach (var kv in graph.LessonsById) if (done.Contains(kv.Value.Lesson.LessonId)) s.Lessons.Add(kv.Key);
            var passed = await db.VSubmissionOutcomes.AsNoTracking().Where(o => o.EnrollmentId == e.EnrollmentId && o.AllTestsPassed == true).Select(o => o.TaskId).Distinct().ToListAsync(ct);
            foreach (var kv in graph.TasksById) if (passed.Contains(kv.Value.Task.TaskId)) s.PassedTasks.Add(kv.Key);
            var subs = await db.CodeSubmissions.AsNoTracking().Where(c => c.EnrollmentId == e.EnrollmentId && c.SubmittedAtUtc != null).Select(c => new { c.TaskId, At = c.SubmittedAtUtc!.Value }).ToListAsync(ct);
            foreach (var x in subs) s.Submissions.Add((x.TaskId, x.At));
        }
        foreach (var level in graph.Levels.Where(l => l.Quiz is not null))
        {
            var quiz = level.Quiz!; var questions = quiz.Questions.OrderBy(q => q.SortOrder).ToList();
            var attempts = await db.AssessmentAttempts.AsNoTracking().Where(a => a.UserId == userId && a.AssessmentId == quiz.AssessmentId && a.Status == "Submitted").OrderBy(a => a.AttemptId).ToListAsync(ct);
            var list = new List<AttemptView>();
            foreach (var a in attempts)
            {
                var answers = await db.AttemptAnswers.AsNoTracking().Where(x => x.AttemptId == a.AttemptId).ToListAsync(ct);
                var view = new List<int?>(); var correct = 0;
                foreach (var q in questions)
                {
                    var given = answers.FirstOrDefault(x => x.QuestionId == q.QuestionId);
                    var opts = q.QuestionOptions.OrderBy(o => o.SortOrder).ToList();
                    var idx = given?.OptionId is { } oid ? opts.FindIndex(o => o.OptionId == oid) : -1;
                    view.Add(idx >= 0 ? idx : null);
                    if (idx >= 0 && opts[idx].IsCorrect) correct++;
                }
                list.Add(new AttemptView(a.AttemptId, correct, questions.Count, Percent(correct, questions.Count), view, a.SubmittedAtUtc ?? a.ImportedAtUtc ?? DateTime.UtcNow));
            }
            s.Attempts[level.Id] = list;
        }
        return s;
    }

    private static int Percent(int correct, int total) => (int)Math.Round(correct * 100.0 / total, MidpointRounding.AwayFromZero);   // same as Math.Round in js/domain/learning.js

    // ---------- the unlock rules (port of js/domain/learning.js) ----------
    private static bool LevelCompleted(LevelG level, State s) => level.Lessons.All(l => s.Lessons.Contains(l.Slug)) && s.Best(level.Id) is { } best && best >= PassMark;
    private static bool LevelAvailable(Graph graph, LevelG level, State s, int? startLevel)
    {
        if (startLevel is null) return graph.Levels.Where(l => l.Id < level.Id).All(l => LevelCompleted(l, s));
        var highest = graph.Levels.Where(l => LevelCompleted(l, s)).Select(l => l.Id).DefaultIfEmpty(0).Max();
        return level.Id <= Math.Max(startLevel.Value, highest + 1);
    }

    // ---------- progress snapshot for the browser (never contains answer keys) ----------
    public async Task<JsonObject?> SnapshotAsync(int userId, string language, CancellationToken ct)
    {
        var graph = await LoadGraphAsync(language, ct); if (graph is null) return null;
        var s = await LoadStateAsync(userId, graph, language, ct); var start = await placement.StartLevelAsync(userId, language, ct);   // only a server-validated placement choice counts
        var levels = new JsonArray();
        foreach (var l in graph.Levels)
        {
            var completed = LevelCompleted(l, s); var available = LevelAvailable(graph, l, s, start);
            var attempts = s.Attempts.GetValueOrDefault(l.Id) ?? [];
            levels.Add(new JsonObject
            {
                ["id"] = l.Id, ["title"] = l.Level.Title, ["completed"] = completed, ["available"] = available,
                ["placedOut"] = !completed && start is { } st && l.Id < st, ["quizUnlocked"] = l.Lessons.All(x => s.Lessons.Contains(x.Slug)),
                ["lessonsDone"] = l.Lessons.Count(x => s.Lessons.Contains(x.Slug)), ["lessonsTotal"] = l.Lessons.Count,
                ["tasksPassed"] = l.Tasks.Count(t => s.PassedTasks.Contains(graph.TaskId(t, language))), ["tasksTotal"] = l.Tasks.Count,
                ["best"] = s.Best(l.Id), ["last"] = attempts.Count > 0 ? attempts[^1].Score : null, ["attempts"] = attempts.Count, ["passMark"] = PassMark
            });
        }
        return new JsonObject { ["language"] = language, ["levels"] = levels, ["pathCompleted"] = graph.Levels.All(l => LevelCompleted(l, s)) };
    }

    // ---------- reporting what the browser claims: apply the new facts ----------
    private static bool IsInt(JsonNode? n, out int value) { value = 0; return n is JsonValue v && v.TryGetValue<int>(out value); }
    private static string Norm(string? t) => (t ?? "").Replace("\r\n", "\n").TrimEnd();
    private static DateTime? ParseIso(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) && DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var d) ? d : null;
    private static DateTime Trim3(DateTime d) => new(d.Ticks - d.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);

    public static string? ExperienceCode(string? v) => v switch { "beginner" => "Beginner", "basics" => "SomeExperience", "practising" => "Experienced", _ => null };
    public static string? GoalCode(string? v) => v switch { "foundations" => "Foundations", "problem-solving" => "ProblemSolving", "projects" => "Projects", _ => null };

    /// <summary>Applies the facts in <paramref name="incoming"/> that the database does not hold yet. In live mode any claim that fails a rule is refused (nothing is saved by the caller). In import mode it is skipped and reported.</summary>
    public async Task<LedgerReport> SyncAsync(int userId, string language, JsonObject incoming, JsonObject? onboarding, bool import, CancellationToken ct)
    {
        var report = new LedgerReport();
        void Refuse(string code, string message, int status = 409) { if (!import) throw new ApiException(status, code, message); report.Skipped++; report.Skips.Add(message); }
        var graph = await LoadGraphAsync(language, ct) ?? throw new ApiException(400, "invalid_key", "Unknown learning language.");
        var origin = import ? "browser-import" : "server"; var now = Trim3(DateTime.UtcNow);

        // profile + enrollment (the schema requires both before any lesson, attempt or submission)
        var experience = ExperienceCode(onboarding?["experience"]?.ToString()); var goal = GoalCode(onboarding?["goal"]?.ToString());
        var preferred = onboarding?["language"]?.ToString();
        var profile = await db.StudentProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null || (experience is not null && goal is not null))
        {
            if (experience is null || goal is null || preferred is null) { Refuse("onboarding_required", "Choose your learning preferences first (language, experience and goal) before saving learning progress."); return report; }
            var languageRow = await db.Languages.FirstOrDefaultAsync(l => l.Slug == preferred, ct);
            if (languageRow is null) { Refuse("onboarding_invalid", "The saved learning language is not known."); return report; }
            if (profile is null) db.StudentProfiles.Add(new StudentProfile { UserId = userId, PreferredLanguageId = languageRow.LanguageId, ExperienceCode = experience, LearningGoalCode = goal, UpdatedAtUtc = now });
            else if (profile.PreferredLanguageId != languageRow.LanguageId || profile.ExperienceCode != experience || profile.LearningGoalCode != goal) { profile.PreferredLanguageId = languageRow.LanguageId; profile.ExperienceCode = experience; profile.LearningGoalCode = goal; profile.UpdatedAtUtc = now; }
            await db.SaveChangesAsync(ct);
        }
        var enrollment = await db.Enrollments.FirstOrDefaultAsync(e => e.StudentId == userId && e.CourseId == graph.Course.CourseId, ct);
        if (enrollment is null)
        {
            enrollment = new Enrollment { StudentId = userId, CourseId = graph.Course.CourseId, EnrolledAtUtc = now, ParticipationStatus = "Active", EvidenceOrigin = origin };
            db.Enrollments.Add(enrollment); await db.SaveChangesAsync(ct);
        }
        var state = await LoadStateAsync(userId, graph, language, ct); state.Enrollment = enrollment;
        var start = await placement.StartLevelAsync(userId, language, ct);

        var claimedLessons = (incoming["lessons"] as JsonArray)?.Select(x => x!.GetValue<string>()).ToList() ?? [];
        var checks = incoming["checks"] as JsonObject; var assessments = incoming["assessments"] as JsonObject;
        var attemptsClaim = incoming["quizAttempts"] as JsonArray; var results = incoming["taskResults"] as JsonObject; var submissions = incoming["submissions"] as JsonObject;
        var claimedTasks = (incoming["tasks"] as JsonArray)?.Select(x => x!.GetValue<string>()).ToList() ?? [];

        foreach (var level in graph.Levels)
        {
            var newLessons = claimedLessons.Where(id => graph.LessonsById.TryGetValue(id, out var x) && x.Level == level && !state.Lessons.Contains(id)).ToList();

            // quiz attempts claimed for this level that the database does not hold yet
            var claimed = new List<(List<int?> Answers, int Score, DateTime? At)>();
            if (attemptsClaim is not null)
                foreach (var item in attemptsClaim.OfType<JsonObject>().Where(i => IsInt(i["levelId"], out var lv) && lv == level.Id))
                    claimed.Add((ToAnswers(item["answers"]), IsInt(item["score"], out var sc) ? sc : -1, ParseIso(item["at"])));
            if (claimed.Count == 0 && assessments?[level.Id.ToString()] is JsonObject summary && state.Attempts[level.Id].Count == 0 && summary["answers"] is JsonArray)
                claimed.Add((ToAnswers(summary["answers"]), IsInt(summary["lastScore"], out var last) ? last : (IsInt(summary["score"], out var best) ? best : -1), ParseIso(summary["submittedAt"])));
            if (claimed.Count == 0 && state.Attempts[level.Id].Count == 0 && assessments?[level.Id.ToString()] is JsonObject unprovable)
                Refuse("not_gradable", $"The quiz score saved for level {level.Id} has no answers behind it, so it cannot be verified and was not stored.");
            var have = state.Attempts[level.Id].Count; var newAttempts = claimed.Skip(have).ToList();
            if (claimed.Count < have) { /* the browser holds fewer attempts than the server: the server copy wins, nothing is removed */ }

            var results1 = results?.Where(kv => graph.TasksById.TryGetValue(kv.Key, out var x) && x.Level == level && kv.Value is JsonObject).ToList() ?? [];
            if (newLessons.Count == 0 && newAttempts.Count == 0 && results1.Count == 0) continue;

            // 1. is the level available? (same rule as the learning path)
            // Coding tasks are not part of the rule: Practice offers the tasks of every level, their results are checked case by case below, and
            // tasks never unlock a level. Refusing one here used to block every later save of the student's record.
            if ((newLessons.Count > 0 || newAttempts.Count > 0) && !LevelAvailable(graph, level, state, start))
            { Refuse("level_locked", $"Level {level.Id} is locked. Complete the earlier levels (lessons and a quiz score of at least {PassMark}%) first."); continue; }

            // 2. lessons
            foreach (var id in newLessons)
            {
                var (lesson, _) = graph.LessonsById[id]; var check = checks?[id] as JsonObject;
                if (check?["correct"] is JsonValue cv && cv.TryGetValue<bool>(out var correctClaim) && correctClaim)
                {
                    var assessment = graph.LessonChecks[lesson.LessonId]; var question = assessment.Questions.Single(); var opts = question.QuestionOptions.OrderBy(o => o.SortOrder).ToList();
                    if (!IsInt(check["answer"], out var pick) || pick < 0 || pick >= opts.Count || !opts[pick].IsCorrect)
                    { Refuse("score_mismatch", $"The answer saved for the lesson check \"{lesson.Title}\" is not the correct answer."); continue; }
                    var when = ParseIso(check["checkedAt"]) is { } t && Math.Abs((t - now).TotalMinutes) <= 10 ? Trim3(t) : now;
                    await RecordAttemptAsync(userId, assessment, [pick], origin, when, import, ct);
                    db.LessonCompletions.Add(new LessonCompletion { EnrollmentId = enrollment.EnrollmentId, LessonId = lesson.LessonId, CompletedAtUtc = import ? null : when, CompletionMethod = import ? "imported" : "correct-answer", EvidenceOrigin = origin, ImportedAtUtc = import ? now : null });
                }
                else db.LessonCompletions.Add(new LessonCompletion { EnrollmentId = enrollment.EnrollmentId, LessonId = lesson.LessonId, CompletedAtUtc = import ? null : now, CompletionMethod = import ? "imported" : "manual", EvidenceOrigin = origin, ImportedAtUtc = import ? now : null });
                await db.SaveChangesAsync(ct); state.Lessons.Add(id); report.Lessons++;
            }

            // 3. level quiz attempts: graded here with the keys in SQL Server
            foreach (var (answers, claimedScore, at) in newAttempts)
            {
                if (!level.Lessons.All(l => state.Lessons.Contains(l.Slug))) { Refuse("quiz_locked", $"Complete all lessons of level {level.Id} before its quiz."); continue; }
                if (level.Quiz is null) { Refuse("not_gradable", $"Level {level.Id} has no quiz."); continue; }
                var questions = level.Quiz.Questions.OrderBy(q => q.SortOrder).ToList();
                if (answers.Count != questions.Count) { Refuse("invalid_record", $"A quiz attempt for level {level.Id} must answer all {questions.Count} questions."); continue; }
                int correct = 0;
                for (var i = 0; i < questions.Count; i++)
                {
                    var opts = questions[i].QuestionOptions.OrderBy(o => o.SortOrder).ToList();
                    if (answers[i] is { } a && (a < 0 || a >= opts.Count)) { Refuse("invalid_record", $"Quiz answer {i + 1} of level {level.Id} is not one of the options."); correct = -1; break; }
                    if (answers[i] is { } b && opts[b].IsCorrect) correct++;
                }
                if (correct < 0) continue;
                var serverScore = Percent(correct, questions.Count);
                if (serverScore != claimedScore) { Refuse("score_mismatch", $"The score saved for the level {level.Id} quiz ({claimedScore}%) does not match the answers ({serverScore}%)."); continue; }
                var when = at is { } t && (import || Math.Abs((t - now).TotalMinutes) <= 10) ? Trim3(t) : now;
                var attemptId = await RecordAttemptAsync(userId, level.Quiz, answers, origin, when, import, ct);
                var scored = await db.VAssessmentScores.AsNoTracking().FirstAsync(x => x.AttemptId == attemptId, ct);   // second opinion from the database's own view
                if (scored.CorrectCount != correct || scored.QuestionCount != questions.Count) throw new ApiException(500, "grading_inconsistent", "The database and the server disagree about a quiz score.");
                state.Attempts[level.Id].Add(new AttemptView(attemptId, correct, questions.Count, serverScore, answers, when)); report.Quizzes++;
            }

            // 4. coding task results (browser-run; re-checked case by case)
            foreach (var (taskId, node) in results1.OrderBy(kv => ParseIso(((JsonObject)kv.Value!)["submittedAt"]) ?? DateTime.MaxValue))
            {
                var (task, _) = graph.TasksById[taskId]; var r = (JsonObject)node!; var at = ParseIso(r["submittedAt"]);
                if (at is null) { Refuse("invalid_record", $"The result saved for task \"{task.Title}\" has no valid time."); continue; }
                var submittedAt = Trim3(at.Value);
                if (language == "csharp")
                {
                    if (!state.Submissions.Contains((task.TaskId, submittedAt))) Refuse("server_execution_required", "C# task results must come from the isolated execution service.");
                    continue;
                }
                if (state.Submissions.Contains((task.TaskId, submittedAt))) continue;
                var tests = task.TaskTestCases.OrderBy(c => c.CaseNo).ToList();
                if (r["cases"] is not JsonArray cases || !IsInt(r["total"], out var total) || !IsInt(r["passed"], out var passedClaim) || total != tests.Count || cases.Count < 1 || cases.Count > tests.Count)
                { Refuse("task_mismatch", $"The result saved for task \"{task.Title}\" does not match its {tests.Count} test cases."); continue; }
                var rows = new List<SubmissionTestResult>(); string? firstError = null; var passedCount = 0; var bad = false;
                for (var i = 0; i < cases.Count && !bad; i++)
                {
                    var c = cases[i] as JsonObject; var expected = c?["expected"]?.ToString(); var output = c?["output"]?.ToString() ?? ""; var error = c?["error"]?.ToString(); var input = c?["input"]?.ToString() ?? "";
                    if (c is null || expected != tests[i].ExpectedOutput || input != tests[i].InputText) { Refuse("task_mismatch", $"Test case {i + 1} of task \"{task.Title}\" does not match the stored test."); bad = true; break; }
                    var ok = string.IsNullOrEmpty(error) && Norm(output) == Norm(tests[i].ExpectedOutput);
                    if (c["passed"] is JsonValue pv && pv.TryGetValue<bool>(out var claimedOk) && claimedOk != ok) { Refuse("score_mismatch", $"Test case {i + 1} of task \"{task.Title}\" is reported as {(claimedOk ? "passed" : "failed")} but its output says otherwise."); bad = true; break; }
                    if (ok) passedCount++;
                    if (!string.IsNullOrEmpty(error)) firstError ??= error.Length > 2000 ? error[..2000] : error;
                    // The database requires an exactly equal output for a passed case, while the application compares after normalising
                    // line endings and trailing whitespace. A passed case therefore stores the expected output (equal after that normalisation).
                    rows.Add(new SubmissionTestResult { TestCaseId = tests[i].TestCaseId, TaskId = task.TaskId, Passed = ok, ActualOutput = ok ? tests[i].ExpectedOutput : output, ErrorText = string.IsNullOrEmpty(error) ? null : (error.Length > 2000 ? error[..2000] : error), ExecutionStatus = string.IsNullOrEmpty(error) ? "Success" : "RuntimeError" });
                }
                if (bad) continue;
                if (passedClaim != passedCount || (passedCount == tests.Count && cases.Count != tests.Count)) { Refuse("score_mismatch", $"The passed count saved for task \"{task.Title}\" is not consistent with its cases."); continue; }
                var code = r["code"]?.ToString() ?? submissions?[taskId]?["code"]?.ToString();
                if (string.IsNullOrEmpty(code) || code.Length > 100_000) { Refuse("invalid_record", $"The code saved for task \"{task.Title}\" is missing or too long."); continue; }
                await RecordSubmissionAsync(enrollment, task, code, submittedAt, rows, firstError, language, now, ct);
                state.Submissions.Add((task.TaskId, submittedAt)); if (passedCount == tests.Count && state.PassedTasks.Add(taskId)) report.Tasks++;
            }
        }

        // every task the browser lists as passed must now be backed by evidence
        foreach (var id in claimedTasks.Where(id => graph.TasksById.ContainsKey(id) && !state.PassedTasks.Contains(id)))
            Refuse("task_unproven", $"Task \"{graph.TasksById[id].Task.Title}\" is listed as passed but no passing result was saved for it.");
        return report;
    }

    private static List<int?> ToAnswers(JsonNode? node) => (node as JsonArray)?.Select(x => x is JsonValue v && v.TryGetValue<int>(out var n) ? (int?)n : null).ToList() ?? [];

    private async Task<int> RecordAttemptAsync(int userId, Assessment assessment, List<int?> answers, string origin, DateTime when, bool import, CancellationToken ct)
    {
        var questions = assessment.Questions.OrderBy(q => q.SortOrder).ToList();
        var attempt = new AssessmentAttempt { UserId = userId, AssessmentId = assessment.AssessmentId, Status = "InProgress", StartedAtUtc = import ? null : when, EvidenceOrigin = origin, ImportedAtUtc = import ? Trim3(DateTime.UtcNow) : null };
        db.AssessmentAttempts.Add(attempt); await db.SaveChangesAsync(ct);
        for (var i = 0; i < questions.Count; i++)
        {
            var opts = questions[i].QuestionOptions.OrderBy(o => o.SortOrder).ToList();
            var pick = i < answers.Count ? answers[i] : null;
            db.AttemptAnswers.Add(new AttemptAnswer { AttemptId = attempt.AttemptId, QuestionId = questions[i].QuestionId, AssessmentId = assessment.AssessmentId, OptionId = pick is { } p ? opts[p].OptionId : null, ResponseKind = pick is null ? "unsure" : "option", AnsweredAtUtc = when });
        }
        await db.SaveChangesAsync(ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE dbo.AssessmentAttempts SET Status = 'Submitted', SubmittedAtUtc = {when} WHERE AttemptId = {attempt.AttemptId} AND Status = 'InProgress'", ct);
        db.ChangeTracker.Clear();
        return attempt.AttemptId;
    }

    private async Task RecordSubmissionAsync(Enrollment enrollment, CodingTask task, string code, DateTime submittedAt, List<SubmissionTestResult> rows, string? error, string language, DateTime now, CancellationToken ct)
    {
        var sub = new CodeSubmission { EnrollmentId = enrollment.EnrollmentId, TaskId = task.TaskId, CodeText = code, SubmittedAtUtc = submittedAt, EvaluationStatus = "Pending", ExecutionEnvironment = language == "python" ? "Browser (Pyodide, reported by the browser)" : "Browser (JavaScript, reported by the browser)", EvaluatorVersion = "browser-reported", EvidenceOrigin = "browser-import", ImportedAtUtc = now };
        db.CodeSubmissions.Add(sub); await db.SaveChangesAsync(ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE dbo.CodeSubmissions SET EvaluationStatus = 'Running' WHERE SubmissionId = {sub.SubmissionId}", ct);
        foreach (var row in rows) { row.SubmissionId = sub.SubmissionId; db.SubmissionTestResults.Add(row); }
        await db.SaveChangesAsync(ct);
        var finished = Trim3(DateTime.UtcNow);
        if (error is null) await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE dbo.CodeSubmissions SET EvaluationStatus = 'Completed', FinishedAtUtc = {finished} WHERE SubmissionId = {sub.SubmissionId}", ct);
        else await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE dbo.CodeSubmissions SET EvaluationStatus = 'Error', EvaluationError = {error}, FinishedAtUtc = {finished} WHERE SubmissionId = {sub.SubmissionId}", ct);
        db.ChangeTracker.Clear();
    }

    /// <summary>Onboarding record -> StudentProfiles (language, experience, goal). Values outside the application's own choices are refused.</summary>
    public async Task UpsertProfileAsync(int userId, JsonObject onboarding, CancellationToken ct)
    {
        var experience = ExperienceCode(onboarding["experience"]?.ToString()); var goal = GoalCode(onboarding["goal"]?.ToString()); var slug = onboarding["language"]?.ToString();
        if (experience is null || goal is null || slug is null) throw new ApiException(400, "invalid_record", "The learning preferences need a language, an experience level and a goal.");
        var language = await db.Languages.FirstOrDefaultAsync(x => x.Slug == slug, ct) ?? throw new ApiException(400, "invalid_record", "The learning language is not known.");
        var now = Trim3(DateTime.UtcNow); var profile = await db.StudentProfiles.FirstOrDefaultAsync(p => p.UserId == userId, ct);
        if (profile is null) db.StudentProfiles.Add(new StudentProfile { UserId = userId, PreferredLanguageId = language.LanguageId, ExperienceCode = experience, LearningGoalCode = goal, UpdatedAtUtc = now });
        else if (profile.PreferredLanguageId != language.LanguageId || profile.ExperienceCode != experience || profile.LearningGoalCode != goal) { profile.PreferredLanguageId = language.LanguageId; profile.ExperienceCode = experience; profile.LearningGoalCode = goal; profile.UpdatedAtUtc = now; }
        await db.SaveChangesAsync(ct); db.ChangeTracker.Clear();
    }

    public static string? ExperienceName(string code) => code switch { "Beginner" => "beginner", "SomeExperience" => "basics", "Experienced" => "practising", _ => null };
    public static string? GoalName(string code) => code switch { "Foundations" => "foundations", "ProblemSolving" => "problem-solving", "Projects" => "projects", _ => null };

    /// <summary>Onboarding as stored in the profile table (the authority); null when the student has no profile row.</summary>
    public async Task<(string Language, string Experience, string Goal)?> ProfileAsync(int userId, CancellationToken ct)
    {
        var p = await db.StudentProfiles.AsNoTracking().Where(x => x.UserId == userId).Select(x => new { x.ExperienceCode, x.LearningGoalCode, Slug = x.PreferredLanguage.Slug }).FirstOrDefaultAsync(ct);
        return p is null || ExperienceName(p.ExperienceCode) is not { } e || GoalName(p.LearningGoalCode) is not { } g ? null : (p.Slug, e, g);
    }

    // ---------- code drafts (TaskWorkspaceState) ----------
    private static readonly Regex DraftKey = new(@"^(?<task>[a-z0-9-]{1,80})$", RegexOptions.Compiled);
    public async Task SaveDraftAsync(int userId, string language, string taskId, string value, CancellationToken ct)
    {
        if (!DraftKey.IsMatch(taskId) || value.Length > 200_000) throw new ApiException(400, "invalid_record", "The code draft is not valid.");
        JsonObject? draft; try { draft = JsonNode.Parse(value) as JsonObject; } catch { draft = null; }
        if (draft is null || draft["version"]?.GetValue<int>() != 1 || draft["taskId"]?.ToString() != taskId || draft["code"] is not JsonValue cv || !cv.TryGetValue<string>(out var code) || draft["input"] is not JsonValue iv || !iv.TryGetValue<string>(out var input) || code.Length > 100_000 || input.Length > 20_000)
            throw new ApiException(400, "invalid_record", "A code draft needs version 1, its task id, the code and the input.");
        var graph = await LoadGraphAsync(language, ct) ?? throw new ApiException(400, "invalid_key", "Unknown learning language.");
        if (!graph.TasksById.TryGetValue(taskId, out var found)) throw new ApiException(400, "unknown_item", "Unknown coding task.");
        if (!await db.StudentProfiles.AnyAsync(p => p.UserId == userId, ct)) throw new ApiException(409, "onboarding_required", "Choose your learning preferences first.");
        var enrollment = await db.Enrollments.FirstOrDefaultAsync(e => e.StudentId == userId && e.CourseId == graph.Course.CourseId, ct);
        if (enrollment is null) { enrollment = new Enrollment { StudentId = userId, CourseId = graph.Course.CourseId, EnrolledAtUtc = Trim3(DateTime.UtcNow), ParticipationStatus = "Active", EvidenceOrigin = "server" }; db.Enrollments.Add(enrollment); await db.SaveChangesAsync(ct); }
        var now = Trim3(DateTime.UtcNow); var at = ParseIso(draft["updatedAt"]) is { } t && t <= now.AddMinutes(10) ? Trim3(t) : now;
        var state = await db.TaskWorkspaceStates.FirstOrDefaultAsync(s => s.EnrollmentId == enrollment.EnrollmentId && s.TaskId == found.Task.TaskId, ct);
        if (state is null) db.TaskWorkspaceStates.Add(new TaskWorkspaceState { EnrollmentId = enrollment.EnrollmentId, TaskId = found.Task.TaskId, DraftCode = code, DraftInput = input, DraftUpdatedAtUtc = at, StateUpdatedAtUtc = now });
        else { state.DraftCode = code; state.DraftInput = input; state.DraftUpdatedAtUtc = at; state.StateUpdatedAtUtc = now; }
        await db.SaveChangesAsync(ct); db.ChangeTracker.Clear();
    }
    /// <summary>The draft as the browser stores it ({version, taskId, code, input, updatedAt}), rebuilt from TaskWorkspaceState.</summary>
    public async Task<string?> ReadDraftAsync(int userId, string language, string taskId, CancellationToken ct)
    {
        var graph = await LoadGraphAsync(language, ct); if (graph is null || !graph.TasksById.TryGetValue(taskId, out var found)) return null;
        var s = await db.TaskWorkspaceStates.AsNoTracking().Where(x => x.TaskId == found.Task.TaskId && x.Enrollment.StudentId == userId && x.Enrollment.CourseId == graph.Course.CourseId).FirstOrDefaultAsync(ct);
        if (s?.DraftCode is null) return null;
        var o = new JsonObject { ["version"] = 1, ["taskId"] = taskId, ["code"] = s.DraftCode, ["input"] = s.DraftInput ?? "", ["updatedAt"] = (s.DraftUpdatedAtUtc ?? s.StateUpdatedAtUtc).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture) };
        return o.ToJsonString(new System.Text.Json.JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
    }

    // ---------- what the server returns: the browser's own record with the authoritative facts laid over it ----------
    public async Task<string> ReconstructAsync(int userId, string language, string storedJson, CancellationToken ct)
    {
        var graph = await LoadGraphAsync(language, ct); if (graph is null) return storedJson;
        JsonObject stored; try { stored = JsonNode.Parse(storedJson) as JsonObject ?? new(); } catch { return storedJson; }
        var s = await LoadStateAsync(userId, graph, language, ct);
        var result = (JsonObject)stored.DeepClone();

        JsonArray Ordered(string key, HashSet<string> facts)
        {
            var kept = (stored[key] as JsonArray)?.Select(x => x?.GetValue<string>()).Where(x => x is not null && facts.Contains(x)).Cast<string>().ToList() ?? [];
            foreach (var f in facts.OrderBy(x => x)) if (!kept.Contains(f)) kept.Add(f);
            return new JsonArray(kept.Select(x => (JsonNode)x).ToArray());
        }
        result["lessons"] = Ordered("lessons", s.Lessons);
        result["tasks"] = Ordered("tasks", s.PassedTasks);
        if (language == "csharp")
        {
            // Rebuild attempt and passing-code snapshots from trusted submissions, never browser claims or hidden test data.
            var passedIds = db.VSubmissionOutcomes.Where(v => v.AllTestsPassed == true).Select(v => v.SubmissionId);
            var passing = await db.CodeSubmissions.Where(x => x.Enrollment.StudentId == userId && passedIds.Contains(x.SubmissionId)).Select(x => x.SubmissionId).ToListAsync(ct);
            var submissions = await db.CodeSubmissions.AsNoTracking().Where(x => x.Enrollment.StudentId == userId && x.Enrollment.Course.Slug == "csharp-core" && x.EvidenceOrigin == "server" && (x.EvaluationStatus == "Completed" || x.EvaluationStatus == "Error"))
                .Include(x => x.SubmissionTestResults).Include(x => x.Task).ThenInclude(t => t.TaskTestCases).OrderBy(x => x.SubmissionId).ToListAsync(ct);
            var snapshots = new JsonObject(); var latest = new JsonObject();
            foreach (var sub in submissions)
            {
                var id = graph.TaskId(sub.Task, language); var total = sub.Task.TaskTestCases.Count;
                var cases = new JsonArray();
                foreach (var test in sub.Task.TaskTestCases.Where(t => t.IsPublic).OrderBy(t => t.CaseNo))
                {
                    var executed = sub.SubmissionTestResults.FirstOrDefault(r => r.TestCaseId == test.TestCaseId); if (executed is null) continue;
                    cases.Add(new JsonObject { ["passed"] = executed.Passed, ["input"] = test.InputText, ["expected"] = test.ExpectedOutput, ["output"] = executed.ActualOutput, ["error"] = executed.ErrorText });
                }
                var snapshot = new JsonObject { ["passed"] = sub.SubmissionTestResults.Count(r => r.Passed), ["total"] = total, ["code"] = sub.CodeText, ["submittedAt"] = sub.SubmittedAtUtc?.ToString("O"), ["cases"] = cases };
                latest[id] = snapshot; if (passing.Contains(sub.SubmissionId)) snapshots[id] = snapshot.DeepClone();
            }
            result["submissions"] = snapshots; result["taskResults"] = latest;
        }

        var assessments = new JsonObject(); var attempts = new JsonArray();
        foreach (var level in graph.Levels)
        {
            var list = s.Attempts.GetValueOrDefault(level.Id) ?? []; if (list.Count == 0) continue;
            var storedSummary = (stored["assessments"] as JsonObject)?[level.Id.ToString()] as JsonObject;
            var best = list.Max(a => a.Score); var last = list[^1]; var bestAttempt = list.Last(a => a.Score == best);
            JsonNode Answers(AttemptView a) => new JsonArray(a.Answers.Select(x => x is { } n ? JsonValue.Create(n) : null).ToArray());
            assessments[level.Id.ToString()] = new JsonObject { ["score"] = best, ["lastScore"] = last.Score, ["answers"] = Answers(last), ["bestAnswers"] = Answers(bestAttempt), ["kind"] = storedSummary?["kind"]?.ToString() ?? "local-quiz-demo", ["submittedAt"] = last.At.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture) };
            var storedAttempts = (stored["quizAttempts"] as JsonArray)?.OfType<JsonObject>().Where(i => IsInt(i["levelId"], out var lv) && lv == level.Id).ToList() ?? [];
            for (var i = 0; i < list.Count; i++)
            {
                var a = list[i]; var entry = new JsonObject { ["attempt"] = i + 1, ["levelId"] = level.Id };
                if (i < storedAttempts.Count && storedAttempts[i]["language"] is JsonValue lang) entry["language"] = lang.DeepClone();
                entry["score"] = a.Score; entry["correct"] = a.Correct; entry["total"] = a.Total; entry["passed"] = a.Score >= PassMark; entry["answers"] = Answers(a);
                entry["at"] = a.At.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture); attempts.Add(entry);
            }
        }
        result["assessments"] = assessments;
        if (attempts.Count > 0 || stored.ContainsKey("quizAttempts")) result["quizAttempts"] = attempts;

        // a task result that claims a pass without evidence in the database is not returned
        foreach (var key in new[] { "taskResults", "submissions" })
            if (result[key] is JsonObject map)
                foreach (var id in map.Select(kv => kv.Key).ToList())
                    if (map[id] is JsonObject r && IsInt(r["total"], out var total) && IsInt(r["passed"], out var passed) && passed == total && !s.PassedTasks.Contains(id)) map.Remove(id);
        return JsonNode.DeepEquals(result, stored) ? storedJson : result.ToJsonString();
    }
}
