using CodeMentorAI.Mvc.Admin;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Accessibility;

/// <summary>
/// One usage event of the accessible-learning tools: a voice call, camera hints turned on, a "looks unsure" hint, or an error the
/// mentor explained. Only the kind, an error type (such as NameError or CS1002) and the language are kept: never images, audio,
/// transcripts or code.
/// </summary>
public sealed class AccessibilityUsageEvent
{
    public long EventId { get; set; }
    public int UserId { get; set; }
    public string Kind { get; set; } = "";
    public string? Detail { get; set; }
    public string? Language { get; set; }
    public DateTime AtUtc { get; set; }

    public static readonly string[] Kinds = ["voice_call", "camera_on", "confused_hint", "error_explained"];

    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AccessibilityUsageEvent>(e =>
        {
            e.ToTable("AccessibilityUsageEvents", t => t.HasCheckConstraint("CK_AccessibilityUsageEvents_Kind", "[Kind] IN ('voice_call','camera_on','confused_hint','error_explained')"));
            e.HasKey(x => x.EventId);
            e.Property(x => x.Kind).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.Detail).HasMaxLength(60).IsUnicode(false);
            e.Property(x => x.Language).HasMaxLength(10).IsUnicode(false);
            e.Property(x => x.AtUtc).HasPrecision(3);
            e.HasIndex(x => new { x.Kind, x.AtUtc });
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}

public sealed record UsageInput(string? Kind, string? Detail, string? Language);

public sealed class AccessibilityUsageService(ApplicationDbContext db)
{
    private static string? Clean(string? value, int max)
    {
        var v = new string((value ?? "").Where(c => char.IsLetterOrDigit(c) || c is '_' or '.' or '#').ToArray());
        return v.Length == 0 ? null : v.Length > max ? v[..max] : v;
    }

    public async Task RecordAsync(int userId, UsageInput input, CancellationToken ct)
    {
        if (input?.Kind is null || !AccessibilityUsageEvent.Kinds.Contains(input.Kind))
            throw new ApiException(400, "invalid_usage", "Unknown usage event.");
        db.Add(new AccessibilityUsageEvent
        {
            UserId = userId, Kind = input.Kind, AtUtc = DateTime.UtcNow,
            Detail = input.Kind == "error_explained" ? Clean(input.Detail, 60) : null,
            Language = input.Language is "python" or "csharp" ? input.Language : null
        });
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Admin summary over real student accounts (@example.test test accounts are left out).</summary>
    public async Task<object> SummaryAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow; var week = now.AddDays(-7);
        var students = await db.Users.AsNoTracking().Where(u => u.RoleCode == "Student" && u.Email != CurriculumSeeder.OwnerEmail)
            .Select(u => new { u.UserId, u.Email }).ToListAsync(ct);
        var real = students.Where(s => !AdminService.IsTest(s.Email)).Select(s => s.UserId).ToHashSet();
        var voiceMode = (await db.Set<AccessibilityPreferences>().AsNoTracking()
            .Where(p => p.LearningMode == "accessible" && p.NarrationEnabled).Select(p => p.UserId).ToListAsync(ct)).Count(real.Contains);
        var events = (await db.Set<AccessibilityUsageEvent>().AsNoTracking()
            .Select(e => new { e.UserId, e.Kind, e.Detail, e.Language, e.AtUtc }).ToListAsync(ct)).Where(e => real.Contains(e.UserId)).ToList();
        object Count(string kind) => new
        {
            total = events.Count(e => e.Kind == kind),
            thisWeek = events.Count(e => e.Kind == kind && e.AtUtc >= week),
            students = events.Where(e => e.Kind == kind).Select(e => e.UserId).Distinct().Count()
        };
        var errors = events.Where(e => e.Kind == "error_explained").ToList();
        return new
        {
            source = "sql-server", generatedAt = now,
            students = new { total = real.Count, voiceMode },
            voiceCalls = Count("voice_call"), cameraOn = Count("camera_on"), confusedHints = Count("confused_hint"), errorsExplained = Count("error_explained"),
            topErrors = errors.GroupBy(e => new { Type = e.Detail ?? "Unknown", Lang = e.Language ?? "" })
                .Select(g => new { type = g.Key.Type, language = g.Key.Lang == "csharp" ? "C#" : g.Key.Lang == "python" ? "Python" : null, count = g.Count() })
                .OrderByDescending(x => x.count).ThenBy(x => x.type).Take(6)
        };
    }
}
