using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Accessibility;

/// <summary>Interaction preferences only: never writes enrollment, placement, learning records or code drafts.</summary>
public sealed class AccessibilityService(ApplicationDbContext db)
{
    private static PreferencesView View(AccessibilityPreferences p) =>
        new(p.LearningMode, p.InteractionLanguage, p.NarrationEnabled, p.SpeechRate, p.SymbolVerbosity, p.Revision);

    public async Task<PreferencesView> ReadAsync(int userId, CancellationToken ct)
    {
        var row = await db.Set<AccessibilityPreferences>().AsNoTracking().SingleOrDefaultAsync(x => x.UserId == userId, ct);
        return View(row ?? new AccessibilityPreferences());
    }

    public async Task<PreferencesView> SaveAsync(int userId, string role, SavePreferences input, CancellationToken ct)
    {
        if (input.LearningMode is not ("standard" or "accessible") || input.InteractionLanguage is not ("en" or "ar")
            || input.SymbolVerbosity is not ("brief" or "detailed") || !double.IsFinite(input.SpeechRate)
            || input.SpeechRate is < 0.5 or > 2 || input.Revision < 0 || input.Revision == int.MaxValue)
            throw new ApiException(400, "invalid_preferences", "Choose a supported learning mode, language, speech rate and symbol detail.");
        if (role != "student" && input.LearningMode != "standard")
            throw new ApiException(403, "student_mode_only", "Learning modes are available within Student accounts.");

        var row = await db.Set<AccessibilityPreferences>().SingleOrDefaultAsync(x => x.UserId == userId, ct);
        const string conflict = "Your preferences changed in another tab. Reload preferences before saving again.";
        if ((row?.Revision ?? 0) != input.Revision) throw new ApiException(409, "preferences_conflict", conflict);
        if (row is null) { row = new AccessibilityPreferences { UserId = userId }; db.Add(row); }
        row.LearningMode = input.LearningMode;
        row.InteractionLanguage = input.InteractionLanguage;
        row.NarrationEnabled = input.NarrationEnabled;
        row.SpeechRate = input.SpeechRate;
        row.SymbolVerbosity = input.SymbolVerbosity;
        row.Revision++;
        row.UpdatedAtUtc = DateTime.UtcNow;
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex) when (ex is DbUpdateConcurrencyException || ex.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 })
        {
            throw new ApiException(409, "preferences_conflict", conflict);
        }
        return View(row);
    }
}
