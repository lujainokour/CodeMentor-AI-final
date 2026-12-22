using CodeMentorAI.Mvc.Insights;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>Unit tests for the learning-insights maths: ONNX model, explanations, BKT mastery and feature extraction.</summary>
public sealed class RiskModelTests
{
    private static readonly RiskModel Model = new();

    [Fact]
    public void Model_has_the_trained_scaler_and_coefficients()
    {
        Assert.Equal(14, Model.Offset.Length);
        Assert.Equal(7.8307f, Model.Offset[0], 3);          // mean active_days of the training data
        Assert.Equal(82.4167f, Model.Offset[9], 3);         // best_quiz_score is on a 0..100 scale
        Assert.Equal(-0.4973f, Model.RiskCoefficients[0], 3);   // more active days -> lower risk
        Assert.Equal(-0.0574f, Model.RiskIntercept, 3);
    }

    [Fact]
    public void Onnx_runtime_and_explanation_maths_agree()
    {
        var rows = new[]
        {
            Model.Offset.ToArray(),
            new float[] { 0, 0, 0, 0, 0.5f, 0.5f, 0, 0.67f, 0, 82, 0, 30, 0, 0 },
            new float[] { 14, 80, 20, 60, 0.9f, 0.85f, 12, 0.9f, 6, 100, 1, 0, 10, 2 }
        };
        var onnx = Model.Predict(rows);
        for (var i = 0; i < rows.Length; i++) Assert.Equal(Model.ManualProbability(rows[i]), onnx[i], 4);
    }

    [Fact]
    public void Inputs_are_clipped_to_three_standard_deviations()
    {
        var row = Model.Offset.ToArray(); row[12] = 63;   // activity_trend far outside the training range
        var clipped = Model.Clip(row);
        Assert.Equal(Model.Offset[12] + 3 / Model.Scale[12], clipped[12], 3);
        Assert.Equal(Model.Offset[0], clipped[0]);
    }

    [Fact]
    public void Inactive_beginner_is_flagged_and_busy_student_is_not()
    {
        var idle = new float[] { 0, 0, 0, 0, 0.51f, 0.52f, 0, 0.67f, 0, 82.4f, 0, 30, 0, 0 };
        var busy = new float[] { 13, 70, 18, 55, 0.85f, 0.8f, 10, 0.9f, 5, 95, 2, 0, 8, 2 };
        Assert.True(Model.Predict(idle) >= RiskModel.Threshold);
        Assert.True(Model.Predict(busy) < RiskModel.Threshold);
    }
}

public sealed class MasteryTests
{
    [Fact]
    public void Bkt_moves_up_with_correct_and_down_with_wrong_answers()
    {
        var start = Mastery.Trace([]);
        Assert.Equal(Mastery.PInit, start, 6);
        Assert.True(Mastery.Trace([true]) > start);
        Assert.True(Mastery.Trace([true, true, true, true]) > 0.9);
        Assert.True(Mastery.Trace([false, false]) < start);
        // one correct answer, by hand: posterior = .25*.9 / (.25*.9 + .75*.2) = .6; then learning: .6 + .4*.15 = .66
        Assert.Equal(0.66, Mastery.Trace([true]), 6);
    }

    [Fact]
    public void Topics_are_sorted_weakest_first_and_levels_need_evidence()
    {
        var t0 = new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc);
        var topics = Mastery.ByTopic([("Loops", t0, true), ("Loops", t0.AddMinutes(1), true), ("Lists", t0, false), ("Lists", t0.AddMinutes(1), false)]);
        Assert.Equal("Lists", topics[0].Topic);
        Assert.Equal(2, topics[1].Correct);
        Assert.Equal("New", Mastery.Level(null, 0, 0));
        Assert.Equal("Beginner", Mastery.Level(95, 2, 3));          // too few answers to judge
        Assert.Equal("Proficient", Mastery.Level(95, 5, 3));        // Advanced needs 10+ answers
        Assert.Equal("Advanced", Mastery.Level(95, 12, 3));
        Assert.Equal("Developing", Mastery.Level(50, 12, 3));
    }
}

public sealed class FeatureExtractorTests
{
    private static readonly float[] Neutral = new RiskModel().Offset;
    private static readonly DateTime Now = new(2026, 12, 4, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Features_follow_the_documented_definitions()
    {
        var s = new StudentEvents { UserId = 1, CreatedAtUtc = Now.AddDays(-40), Experience = 1 };
        s.Lessons.AddRange([Now.AddDays(-1), Now.AddDays(-2), Now.AddDays(-20)]);                 // 2 in window
        s.Checks.AddRange([(Now.AddDays(-1), 10, true, "T"), (Now.AddDays(-1), 11, false, "T"), (Now.AddDays(-1).AddMinutes(1), 11, true, "T"), (Now.AddDays(-9), 12, true, "T")]);
        s.Quizzes.AddRange([(Now.AddDays(-3), 60m), (Now.AddDays(-2), 90m)]);
        s.Code.AddRange([(Now.AddDays(-2), true), (Now.AddDays(-2), false)]);
        s.Hints.Add((Now.AddDays(-2), 3));
        s.StudyDays.Add((DateOnly.FromDateTime(Now.AddDays(-5)), 600));                            // a study-only day
        var f = FeatureExtractor.Extract(s, Now, Neutral);
        var by = RiskModel.Features.Select((n, i) => (n, i)).ToDictionary(x => x.n, x => f[x.i]);

        Assert.Equal(2, by["lessons_completed"]);
        Assert.Equal(4, by["check_attempts"]);
        Assert.Equal(0.75f, by["check_accuracy"], 3);
        Assert.Equal(2f / 3, by["first_try_rate"], 3);   // q10 right, q11 wrong first, q12 right
        Assert.Equal(2, by["code_submissions"]);
        Assert.Equal(0.5f, by["code_pass_rate"], 3);
        Assert.Equal(2, by["quiz_attempts"]);
        Assert.Equal(90, by["best_quiz_score"]);
        Assert.Equal(3, by["hints_used"]);
        Assert.Equal(1, by["experience"]);
        Assert.Equal(10, by["events"]);                    // 2 lessons + 4 checks + 2 quizzes + 2 code
        Assert.Equal(5, by["active_days"]);                // days -1, -2, -3, -9 and the study day -5
        Assert.Equal(8, by["activity_trend"]);             // 9 in the last 7 days - 1 the week before
        Assert.Equal(1, by["days_since_last"], 2);
    }

    [Fact]
    public void Missing_rates_use_the_training_mean_and_new_students_count_days_since_signup()
    {
        var s = new StudentEvents { UserId = 2, CreatedAtUtc = Now.AddDays(-3) };
        var f = FeatureExtractor.Extract(s, Now, Neutral);
        Assert.Equal(Neutral[4], f[4]);
        Assert.Equal(Neutral[9], f[9]);
        Assert.Equal(3, f[11], 2);
        Assert.Equal(0, f[0]);
    }
}

public sealed class RhythmMessageTests
{
    private static StudentInsight Row(string level, bool atRisk, double daysSinceLast) =>
        new() { Level = level, AtRisk = atRisk, FeaturesJson = $"{{\"days_since_last\":{daysSinceLast.ToString(System.Globalization.CultureInfo.InvariantCulture)}}}" };

    [Fact]
    public void New_and_active_students_are_never_told_they_slowed_down()
    {
        Assert.StartsWith("Welcome", InsightsService.RhythmMessage(Row("New", true, 20)));
        Assert.DoesNotContain("slowed", InsightsService.RhythmMessage(Row("Proficient", true, 0.1)));
        Assert.Contains("good rhythm", InsightsService.RhythmMessage(Row("Proficient", false, 0.1)));
    }

    [Fact]
    public void A_flagged_student_who_was_away_is_told_so() => Assert.Contains("slowed down", InsightsService.RhythmMessage(Row("Developing", true, 5)));
}

public sealed class StudyPlanTests
{
    private static PlanInput Input(int minutes, int lessons = 12, int weak = 2, int tasks = 3) => new(minutes, new DateOnly(2026, 12, 5),
        Enumerable.Range(1, lessons).Select(i => ($"lesson-{i}", $"Lesson {i}", 15, "Topic")).ToList(),
        Enumerable.Range(1, weak).Select(i => ($"Weak {i}", 40, (string?)$"lesson-{i}")).ToList(),
        Enumerable.Range(1, tasks).Select(i => ($"task-{i}", $"Task {i}")).ToList(), "Level 1");

    [Fact]
    public void Plan_has_seven_dated_days_that_fit_the_daily_minutes()
    {
        var days = StudyService.Build(Input(30));
        Assert.Equal(7, days.Count);
        Assert.Equal("2026-12-05", days[0].Date); Assert.Equal("2026-12-11", days[6].Date);
        Assert.All(days, d => { Assert.NotEmpty(d.Items); Assert.True(d.Minutes <= 30, $"{d.Date} has {d.Minutes} min"); });
    }

    [Fact]
    public void Lessons_stay_in_order_weak_topics_are_reviewed_and_day_seven_is_review_and_quiz()
    {
        var days = StudyService.Build(Input(45));
        var lessons = days.SelectMany(d => d.Items).Where(i => i.Kind == "lesson").Select(i => i.Title).ToList();
        Assert.Equal(Enumerable.Range(1, lessons.Count).Select(i => $"Lesson {i}"), lessons);
        Assert.Contains(days.SelectMany(d => d.Items), i => i.Kind == "review" && i.Topic == "Weak 1");
        Assert.Equal(["review", "quiz"], days[6].Items.Select(i => i.Kind));
        Assert.Contains(days.SelectMany(d => d.Items), i => i.Kind == "practice" && i.Href == "workspace.html?task=task-1");
    }

    [Fact]
    public void More_time_means_more_lessons_and_finished_paths_still_get_practice()
    {
        int Count(int m) => StudyService.Build(Input(m, lessons: 40)).SelectMany(d => d.Items).Count(i => i.Kind == "lesson");
        Assert.True(Count(90) > Count(20));
        var empty = StudyService.Build(Input(30, lessons: 0, weak: 0, tasks: 0));
        Assert.All(empty.Take(6), d => Assert.Equal("practice", d.Items[0].Kind));
    }
}
