using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Student;

/// <summary>
/// Controlled, repeatable import of the learning records that are already in StudentRecords into the relational tables
/// (dotnet run -- --import-student-records). It only ADDS facts the tables do not hold yet, with EvidenceOrigin 'browser-import'
/// (quiz attempts and lesson checks are still re-graded with the server's answer keys). Anything it cannot prove (a score without
/// answers, a task result without cases, an unknown level) is skipped and listed, never invented. StudentRecords is not changed.
/// It then compares, per student and language, what the record claims with what the tables now hold.
/// </summary>
public static class StudentImport
{
    private static readonly Regex Key = new(@"^(?:(?<lang>[a-z][a-z0-9-]*):)?codementor-demo-learning$", RegexOptions.Compiled);

    public sealed record Line(string Email, string Language, int ClaimedLessons, int ClaimedAttempts, int ClaimedTasks, int Lessons, int Quizzes, int Tasks, int Skipped, List<string> Skips);

    public static async Task<(List<Line> Lines, List<string> Problems)> RunAsync(IServiceProvider services, CancellationToken ct = default)
    {
        var lines = new List<Line>(); var problems = new List<string>();
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var ledger = scope.ServiceProvider.GetRequiredService<LearningLedger>();
        var placement = scope.ServiceProvider.GetRequiredService<PlacementLedger>();
        // 1. onboarding -> StudentProfiles, then placement attempts, placement choices (validated against the server's own recommendation) and code drafts
        var legacyRows = await db.StudentRecords.AsNoTracking().OrderBy(r => r.UserId).ThenBy(r => r.StoreKey).ToListAsync(ct);
        foreach (var kind in new[] { "codementor-demo-onboarding", "codementor-demo-placement", "codementor-demo-placement-choice", "codementor-demo-code-" })
            foreach (var row in legacyRows.Where(r => Regex.IsMatch(r.StoreKey, "(^|:)" + kind + (kind.EndsWith("-") ? "" : "$"))))
            {
                var mk = Regex.Match(row.StoreKey, @"^(?:(?<lang>[a-z][a-z0-9-]*):)?(?<name>.+)$"); var lang = mk.Groups["lang"].Success ? mk.Groups["lang"].Value : "python";
                var email = await db.Users.AsNoTracking().Where(u => u.UserId == row.UserId).Select(u => u.Email).FirstAsync(ct);
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                try
                {
                    var doc = kind.EndsWith("-") ? null : JsonNode.Parse(row.Value) as JsonObject;
                    if (kind == "codementor-demo-onboarding") await ledger.UpsertProfileAsync(row.UserId, doc!, ct);
                    else if (kind == "codementor-demo-placement") await placement.SaveAttemptAsync(row.UserId, lang, doc!, ct, import: true);
                    else if (kind == "codementor-demo-placement-choice") await placement.SaveChoiceAsync(row.UserId, lang, doc!, ct);
                    else await ledger.SaveDraftAsync(row.UserId, lang, mk.Groups["name"].Value["codementor-demo-code-".Length..], row.Value, ct);
                    await tx.CommitAsync(ct); Console.WriteLine($"IMPORT {email} [{lang}] {kind.TrimEnd((char)45)} ok");
                }
                catch (Exception e) { await tx.RollbackAsync(CancellationToken.None); db.ChangeTracker.Clear(); Console.WriteLine($"SKIP   {email} [{lang}] {kind.TrimEnd((char)45)}: {e.Message}"); }
                db.ChangeTracker.Clear();
            }
        var rows = await db.StudentRecords.AsNoTracking().Where(r => r.StoreKey.EndsWith("codementor-demo-learning")).OrderBy(r => r.UserId).ToListAsync(ct);
        foreach (var row in rows)
        {
            var m = Key.Match(row.StoreKey); if (!m.Success) continue;
            var language = m.Groups["lang"].Success ? m.Groups["lang"].Value : "python";
            var email = await db.Users.AsNoTracking().Where(u => u.UserId == row.UserId).Select(u => u.Email).FirstAsync(ct);
            JsonObject? incoming; try { incoming = JsonNode.Parse(row.Value) as JsonObject; } catch { incoming = null; }
            if (incoming is null) { problems.Add($"{email} [{language}]: the stored record is not readable."); continue; }
            var onboarding = await ReadAsync(db, row.UserId, "codementor-demo-onboarding", ct);
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            try
            {
                var report = await ledger.SyncAsync(row.UserId, language, incoming, onboarding, import: true, ct);
                await tx.CommitAsync(ct);
                var claimedAttempts = (incoming["quizAttempts"] as JsonArray)?.Count ?? (incoming["assessments"] as JsonObject)?.Count ?? 0;
                lines.Add(new Line(email, language, (incoming["lessons"] as JsonArray)?.Count ?? 0, claimedAttempts, (incoming["tasks"] as JsonArray)?.Count ?? 0, report.Lessons, report.Quizzes, report.Tasks, report.Skipped, report.Skips));
            }
            catch (Exception e) { await tx.RollbackAsync(CancellationToken.None); db.ChangeTracker.Clear(); problems.Add($"{email} [{language}]: {e.Message} {(e.InnerException?.Message)}"); }
            db.ChangeTracker.Clear();
        }
        return (lines, problems);
    }

    private static async Task<JsonObject?> ReadAsync(ApplicationDbContext db, int userId, string key, CancellationToken ct)
    {
        var raw = await db.StudentRecords.AsNoTracking().Where(r => r.UserId == userId && r.StoreKey == key).Select(r => r.Value).FirstOrDefaultAsync(ct);
        try { return raw is null ? null : JsonNode.Parse(raw) as JsonObject; } catch { return null; }
    }
}
