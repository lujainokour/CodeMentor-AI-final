namespace CodeMentorAI.Mvc.Insights;

public sealed record TopicMastery(string Topic, int Mastery, int Answers, int Correct);

/// <summary>
/// Topic mastery with Bayesian Knowledge Tracing (BKT). For every answer, in time order, the probability that the student knows
/// the topic is updated: a correct answer raises it (unless it was a lucky guess), a wrong one lowers it (unless it was a slip),
/// then the student may learn from the attempt. Parameters are the standard textbook defaults.
/// </summary>
public static class Mastery
{
    public const double PInit = 0.25, PLearn = 0.15, PSlip = 0.10, PGuess = 0.20;

    /// <summary>P(known) after the answers, in order (true = correct).</summary>
    public static double Trace(IEnumerable<bool> answers)
    {
        var known = PInit;
        foreach (var correct in answers)
        {
            var posterior = correct
                ? known * (1 - PSlip) / (known * (1 - PSlip) + (1 - known) * PGuess)
                : known * PSlip / (known * PSlip + (1 - known) * (1 - PGuess));
            known = posterior + (1 - posterior) * PLearn;
        }
        return known;
    }

    /// <summary>answers: (topic, answeredAt, correct). Topics with the weakest mastery come first.</summary>
    public static List<TopicMastery> ByTopic(IEnumerable<(string Topic, DateTime At, bool Correct)> answers)
        => answers.GroupBy(a => a.Topic)
            .Select(g =>
            {
                var ordered = g.OrderBy(a => a.At).ToList();
                return new TopicMastery(g.Key, (int)Math.Round(100 * Trace(ordered.Select(a => a.Correct))), ordered.Count, ordered.Count(a => a.Correct));
            })
            .OrderBy(t => t.Mastery).ThenByDescending(t => t.Answers).ThenBy(t => t.Topic, StringComparer.Ordinal).ToList();

    /// <summary>Overall mastery = answer-weighted mean of the topic mastery values; null without answers.</summary>
    public static int? Overall(IReadOnlyCollection<TopicMastery> topics)
    {
        var total = topics.Sum(t => t.Answers);
        return total == 0 ? null : (int)Math.Round(topics.Sum(t => (double)t.Mastery * t.Answers) / total);
    }

    /// <summary>Level from overall mastery and progress. Few answers are not enough evidence for a high level.</summary>
    public static string Level(int? overall, int answers, int lessonsCompleted)
    {
        if (overall is null || answers < 3) return lessonsCompleted == 0 && answers == 0 ? "New" : "Beginner";
        var level = overall.Value switch { < 40 => "Beginner", < 60 => "Developing", < 80 => "Proficient", _ => "Advanced" };
        if (answers < 10 && level == "Advanced") level = "Proficient";
        return level;
    }
}
