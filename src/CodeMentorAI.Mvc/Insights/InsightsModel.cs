using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Insights;

/// <summary>Latest learning snapshot of one student: risk model output, level, topic mastery and the reasons behind them.</summary>
public sealed class StudentInsight
{
    public int UserId { get; set; }
    public DateTime ComputedAtUtc { get; set; }
    public string ModelVersion { get; set; } = null!;
    public decimal RiskProbability { get; set; }
    public bool AtRisk { get; set; }
    public string Level { get; set; } = null!;          // New | Beginner | Developing | Proficient | Advanced
    public byte? OverallMastery { get; set; }            // 0..100, null when the student has answered no questions yet
    public string FeaturesJson { get; set; } = null!;    // the 14 model inputs, by name
    public string MasteryJson { get; set; } = null!;     // [{topic, mastery, answers, correct}]
    public string ReasonsJson { get; set; } = null!;     // [{feature, text, effect}]
    public string? AiSummary { get; set; }
    public DateTime? AiSummaryAtUtc { get; set; }
}

/// <summary>Active study time of one student on one UTC day, collected by the page heartbeat.</summary>
public sealed class StudyActivity
{
    public int UserId { get; set; }
    public DateOnly DayUtc { get; set; }
    public int ActiveSeconds { get; set; }
    public int Beats { get; set; }
    public DateTime LastBeatAtUtc { get; set; }
    public string PagesJson { get; set; } = "{}";        // {"pages/student/lesson.html": seconds, ...} top pages only
}

/// <summary>A generated 7-day study plan. The newest row of a student is the current plan.</summary>
public sealed class StudyPlan
{
    public int PlanId { get; set; }
    public int UserId { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateOnly StartDayUtc { get; set; }
    public short MinutesPerDay { get; set; }
    public string MinutesSource { get; set; } = null!;   // chosen | average | default
    public string PlanJson { get; set; } = null!;
    public string? CoachNote { get; set; }
    public short DoneMask { get; set; }                  // bit i = day i marked done (0..127)
}

public static class InsightsModel
{
    public static readonly string[] Levels = ["New", "Beginner", "Developing", "Proficient", "Advanced"];

    public static void Configure(ModelBuilder b)
    {
        b.Entity<StudentInsight>(e =>
        {
            e.ToTable("StudentInsights", t =>
            {
                t.HasCheckConstraint("CK_StudentInsights_Risk", "[RiskProbability] >= 0 AND [RiskProbability] <= 1");
                t.HasCheckConstraint("CK_StudentInsights_Level", "[Level] IN ('New','Beginner','Developing','Proficient','Advanced')");
                t.HasCheckConstraint("CK_StudentInsights_Mastery", "[OverallMastery] IS NULL OR [OverallMastery] <= 100");
            });
            e.HasKey(x => x.UserId);
            e.Property(x => x.UserId).ValueGeneratedNever();
            e.Property(x => x.ComputedAtUtc).HasPrecision(3);
            e.Property(x => x.AiSummaryAtUtc).HasPrecision(3);
            e.Property(x => x.ModelVersion).HasMaxLength(40).IsUnicode(false);
            e.Property(x => x.RiskProbability).HasPrecision(5, 4);
            e.Property(x => x.Level).HasMaxLength(12).IsUnicode(false);
            e.Property(x => x.FeaturesJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.MasteryJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.ReasonsJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.AiSummary).HasMaxLength(1500);
            e.HasOne<User>().WithOne().HasForeignKey<StudentInsight>(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.AtRisk, x.Level });
        });
        b.Entity<StudyActivity>(e =>
        {
            e.ToTable("StudyActivity", t =>
            {
                t.HasCheckConstraint("CK_StudyActivity_Seconds", "[ActiveSeconds] >= 0 AND [ActiveSeconds] <= 86400");
                t.HasCheckConstraint("CK_StudyActivity_Beats", "[Beats] >= 0");
            });
            e.HasKey(x => new { x.UserId, x.DayUtc });
            e.Property(x => x.LastBeatAtUtc).HasPrecision(3);
            e.Property(x => x.PagesJson).HasMaxLength(4000);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<StudyPlan>(e =>
        {
            e.ToTable("StudyPlans", t =>
            {
                t.HasCheckConstraint("CK_StudyPlans_Minutes", "[MinutesPerDay] BETWEEN 10 AND 240");
                t.HasCheckConstraint("CK_StudyPlans_Source", "[MinutesSource] IN ('chosen','average','default')");
                t.HasCheckConstraint("CK_StudyPlans_Done", "[DoneMask] BETWEEN 0 AND 127");
            });
            e.HasKey(x => x.PlanId);
            e.Property(x => x.CreatedAtUtc).HasPrecision(3);
            e.Property(x => x.MinutesSource).HasMaxLength(10).IsUnicode(false);
            e.Property(x => x.PlanJson).HasColumnType("nvarchar(max)");
            e.Property(x => x.CoachNote).HasMaxLength(1500);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.UserId, x.CreatedAtUtc });
        });
    }
}
