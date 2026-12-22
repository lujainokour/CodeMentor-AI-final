namespace CodeMentorAI.Mvc.Insights;

/// <summary>Everything the model and the mastery estimate need about one student, already loaded from SQL Server.</summary>
public sealed class StudentEvents
{
    public required int UserId { get; init; }
    public required DateTime CreatedAtUtc { get; init; }
    public int Experience { get; init; }                                      // 0 beginner, 1 some experience, 2 experienced
    public List<DateTime> Lessons { get; } = [];                              // lesson completions
    public List<(DateTime At, int QuestionId, bool Correct, string Topic)> Checks { get; } = [];   // lesson-check answers
    public List<(DateTime At, int QuestionId, bool Correct, string Topic)> QuizAnswers { get; } = []; // level-quiz answers (mastery only)
    public List<(DateTime At, decimal? Score)> Quizzes { get; } = [];          // level-quiz attempts, score 0..100
    public List<(DateTime At, bool Passed)> Code { get; } = [];               // code submissions
    public List<DateTime> Assistant { get; } = [];                            // server-checked practice attempts
    public List<(DateTime At, int Hints)> Hints { get; } = [];                // hints revealed per task, stamped with the task state time
    public List<(DateOnly Day, int Seconds)> StudyDays { get; } = [];         // heartbeat study time
}

/// <summary>
/// Turns a student's history into the 14 model inputs over the last 14 days (see docs/ai-model.md).
/// Rates without any attempt in the window get the training mean ("no evidence"), so they neither raise nor lower the risk.
/// </summary>
public static class FeatureExtractor
{
    public const int WindowDays = 14;

    public static float[] Extract(StudentEvents s, DateTime now, IReadOnlyList<float> neutral)
    {
        var from = now.AddDays(-WindowDays); var mid = now.AddDays(-7);
        bool In(DateTime t) => t > from && t <= now;

        var events = s.Lessons.Concat(s.Checks.Select(c => c.At)).Concat(s.Quizzes.Select(q => q.At)).Concat(s.Code.Select(c => c.At)).Concat(s.Assistant).Where(t => t <= now).ToList();
        var inWindow = events.Where(In).ToList();
        var firstDay = DateOnly.FromDateTime(from).AddDays(1); var today = DateOnly.FromDateTime(now);
        var studyDays = s.StudyDays.Where(d => d.Seconds >= 60 && d.Day >= firstDay && d.Day <= today).Select(d => d.Day);
        var activeDays = Math.Min(WindowDays, inWindow.Select(DateOnly.FromDateTime).Concat(studyDays).Distinct().Count());

        var checks = s.Checks.Where(c => In(c.At)).ToList();
        var firstTries = s.Checks.GroupBy(c => c.QuestionId).Select(g => g.OrderBy(c => c.At).First()).Where(c => In(c.At)).ToList();
        var code = s.Code.Where(c => In(c.At)).ToList();
        var quizzes = s.Quizzes.Where(q => In(q.At)).ToList();
        var scored = quizzes.Where(q => q.Score is not null).ToList();

        var lastStudy = s.StudyDays.Where(d => d.Seconds >= 60).Select(d => (DateTime?)d.Day.ToDateTime(new TimeOnly(12, 0))).DefaultIfEmpty(null).Max();
        var last = events.Select(t => (DateTime?)t).Append(lastStudy).Where(t => t is not null && t <= now).DefaultIfEmpty(null).Max() ?? s.CreatedAtUtc;
        var daysSince = Math.Clamp((now - last).TotalDays, 0, 30);

        var trend = inWindow.Count(t => t > mid) - inWindow.Count(t => t <= mid);

        return
        [
            activeDays,
            inWindow.Count,
            s.Lessons.Count(In),
            checks.Count,
            checks.Count == 0 ? neutral[4] : (float)checks.Count(c => c.Correct) / checks.Count,
            firstTries.Count == 0 ? neutral[5] : (float)firstTries.Count(c => c.Correct) / firstTries.Count,
            code.Count,
            code.Count == 0 ? neutral[7] : (float)code.Count(c => c.Passed) / code.Count,
            quizzes.Count,
            scored.Count == 0 ? neutral[9] : (float)scored.Max(q => q.Score!.Value),
            s.Hints.Where(h => In(h.At)).Sum(h => h.Hints),
            (float)Math.Round(daysSince, 2),
            trend,
            Math.Clamp(s.Experience, 0, 2)
        ];
    }
}
