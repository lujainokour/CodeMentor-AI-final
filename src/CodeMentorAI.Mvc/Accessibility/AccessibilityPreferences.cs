using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Accessibility;

public sealed class AccessibilityPreferences
{
    public int UserId { get; set; }
    public string LearningMode { get; set; } = "standard";
    public string InteractionLanguage { get; set; } = "en";
    public bool NarrationEnabled { get; set; }
    public double SpeechRate { get; set; } = 1;
    public string SymbolVerbosity { get; set; } = "detailed";
    public int Revision { get; set; }
    public DateTime UpdatedAtUtc { get; set; }

    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AccessibilityPreferences>(e =>
        {
            e.ToTable("AccessibilityPreferences", t =>
            {
                t.HasCheckConstraint("CK_AccessibilityPreferences_Mode", "[LearningMode] IN ('standard','accessible')");
                t.HasCheckConstraint("CK_AccessibilityPreferences_Language", "[InteractionLanguage] IN ('en','ar')");
                t.HasCheckConstraint("CK_AccessibilityPreferences_Rate", "[SpeechRate] >= 0.5 AND [SpeechRate] <= 2");
                t.HasCheckConstraint("CK_AccessibilityPreferences_Symbols", "[SymbolVerbosity] IN ('brief','detailed')");
                t.HasCheckConstraint("CK_AccessibilityPreferences_Revision", "[Revision] >= 1");
            });
            e.HasKey(x => x.UserId);
            e.Property(x => x.LearningMode).HasMaxLength(12).IsUnicode(false);
            e.Property(x => x.InteractionLanguage).HasMaxLength(2).IsUnicode(false);
            e.Property(x => x.SymbolVerbosity).HasMaxLength(8).IsUnicode(false);
            e.Property(x => x.Revision).IsConcurrencyToken();
            e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.HasOne<User>().WithOne().HasForeignKey<AccessibilityPreferences>(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}

public sealed record PreferencesView(string LearningMode, string InteractionLanguage, bool NarrationEnabled,
    double SpeechRate, string SymbolVerbosity, int Revision);
public sealed record SavePreferences(string? LearningMode, string? InteractionLanguage, bool NarrationEnabled,
    double SpeechRate, string? SymbolVerbosity, int Revision);
