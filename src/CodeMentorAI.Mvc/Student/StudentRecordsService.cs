using System.Reflection;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Student;

/// <summary>
/// One stored learning record of one student (onboarding, placement, learning progress, code drafts...).
/// StoreKey is the frontend's own key without the owner prefix, for example "codementor-demo-learning" or
/// "javascript:codementor-demo-learning", so the existing browser code keeps its exact contract.
/// </summary>
public class StudentRecord
{
    public int UserId { get; set; }
    public string StoreKey { get; set; } = null!;
    public string Value { get; set; } = null!;
    public int Revision { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}

public sealed record RecordView(string Value, int Revision);
public sealed record PutRecordRequest(string? Value, int? ExpectedRevision);

/// <summary>
/// Validates and stores student learning records. The signed-in user comes from the session, never from the request, so a
/// student can only ever read or write their own rows. The record rules are the ones of js/domain/learning.js
/// (validateProgress strict) plus: known lesson, task and level ids only, scores in 0..100, and a revision that never goes backwards.
/// </summary>
public sealed class StudentRecordsService(ApplicationDbContext db, LearningLedger ledger, PlacementLedger placement, InternshipLedger internship, CurrentSession session)
{
    private const int MaxBytes = 256 * 1024, MaxRecords = 300;
    private static readonly Regex KeyPattern = new(@"^(?:(?<lang>[a-z][a-z0-9-]*):)?(?<name>codementor-demo-(?:language|language-notifications|onboarding|onboarding-draft|placement|placement-choice|placement-recommendation|learning|subscription|virtual-internship)|codementor-demo-code-[a-z0-9-]{1,80})$", RegexOptions.Compiled);
    private static readonly Lazy<Dictionary<string, CurriculumIds>> Curricula = new(LoadCurricula);

    private sealed record CurriculumIds(HashSet<int> Levels, HashSet<string> Lessons, HashSet<string> Tasks);

    private static Dictionary<string, CurriculumIds> LoadCurricula()
    {
        var asm = Assembly.GetExecutingAssembly();
        using var s = asm.GetManifestResourceStream(asm.GetManifestResourceNames().Single(n => n.EndsWith("curriculum-ids.json")))!;
        var doc = JsonNode.Parse(s)!.AsObject();
        return doc.ToDictionary(kv => kv.Key, kv => new CurriculumIds(
            kv.Value!["levels"]!.AsArray().Select(x => x!.GetValue<int>()).ToHashSet(),
            kv.Value["lessons"]!.AsArray().Select(x => x!.GetValue<string>()).ToHashSet(),
            kv.Value["tasks"]!.AsArray().Select(x => x!.GetValue<string>()).ToHashSet()));
    }

    private static ApiException Bad(string message, string code = "invalid_record") => new(400, code, message);

    /// <summary>The student's records. Learning records come back with the facts held in the relational tables laid over them (the server is the authority).</summary>
    public async Task<Dictionary<string, RecordView>> ListAsync(int userId, CancellationToken ct = default)
    {
        var rows = await db.StudentRecords.AsNoTracking().Where(r => r.UserId == userId).ToListAsync(ct);
        var result = new Dictionary<string, RecordView>();
        foreach (var r in rows)
        {
            var value = r.Value;
            if (KeyPattern.Match(r.StoreKey) is { Success: true } m && m.Groups["name"].Value == "codementor-demo-learning")
                value = await ledger.ReconstructAsync(userId, m.Groups["lang"].Success ? m.Groups["lang"].Value : "python", r.Value, ct);
            else if (KeyPattern.Match(r.StoreKey) is { Success: true } mp && mp.Groups["name"].Value == "codementor-demo-placement")
                value = await placement.AttemptOverlayAsync(userId, mp.Groups["lang"].Success ? mp.Groups["lang"].Value : "python", r.Value, ct);
            else if (KeyPattern.Match(r.StoreKey) is { Success: true } mc && mc.Groups["name"].Value == "codementor-demo-placement-choice")
            {
                // only a placement choice the server has validated and stored is returned (the stored copy of a choice is never trusted)
                var rec = await placement.ChoiceRecordAsync(userId, mc.Groups["lang"].Success ? mc.Groups["lang"].Value : "python", ct);
                if (rec is null) continue; value = rec.ToJsonString();
            }
            else if (KeyPattern.Match(r.StoreKey) is { Success: true } mo && mo.Groups["name"].Value == "codementor-demo-onboarding" && await ledger.ProfileAsync(userId, ct) is { } profile)
            {
                // the profile table is the authority for language, experience and goal
                try { var o = JsonNode.Parse(r.Value) as JsonObject; if (o is not null) { o["language"] = profile.Language; o["experience"] = profile.Experience; o["goal"] = profile.Goal; value = JsonNode.DeepEquals(o, JsonNode.Parse(r.Value)) ? r.Value : o.ToJsonString(); } } catch { /* keep the stored value */ }
            }
            else if (KeyPattern.Match(r.StoreKey) is { Success: true } mi && mi.Groups["name"].Value == "codementor-demo-virtual-internship")
            {
                var own = await internship.ReadAsync(session.User!, ct);
                if (own is null) continue; value = own;   // only a record the server holds is returned
            }
            else if (KeyPattern.Match(r.StoreKey) is { Success: true } md && md.Groups["name"].Value.StartsWith("codementor-demo-code-"))
            {
                var draft = await ledger.ReadDraftAsync(userId, md.Groups["lang"].Success ? md.Groups["lang"].Value : "python", md.Groups["name"].Value["codementor-demo-code-".Length..], ct);
                if (draft is not null) value = draft;
            }
            result[r.StoreKey] = new RecordView(value, r.Revision);
        }
        return result;
    }

    public async Task<JsonObject?> ReadObjectAsync(int userId, string key, CancellationToken ct = default)
    {
        var raw = await db.StudentRecords.AsNoTracking().Where(r => r.UserId == userId && r.StoreKey == key).Select(r => r.Value).FirstOrDefaultAsync(ct);
        try { return raw is null ? null : JsonNode.Parse(raw) as JsonObject; } catch { return null; }
    }

    public static (string? Language, string Name) ParseKey(string key)
    {
        var m = KeyPattern.Match(key ?? "");
        if (!m.Success) throw Bad("This record cannot be stored.", "invalid_key");
        return (m.Groups["lang"].Success ? m.Groups["lang"].Value : null, m.Groups["name"].Value);
    }

    public async Task<RecordView> PutAsync(int userId, string key, PutRecordRequest request, CancellationToken ct = default)
    {
        var (lang, name) = ParseKey(key);
        if (lang is not null && !Curricula.Value.ContainsKey(lang) && name == "codementor-demo-learning") throw Bad("Unknown learning language.", "invalid_key");
        var value = request.Value ?? throw Bad("A record value is required.");
        if (System.Text.Encoding.UTF8.GetByteCount(value) > MaxBytes) throw new ApiException(413, "record_too_large", "This record is too large to save.");
        var incomingRevision = Validate(lang ?? "python", name, value);
        const string Conflict = "This record changed elsewhere. Reload to see the latest version. Nothing was overwritten.";

        var current = await db.StudentRecords.AsNoTracking().Where(r => r.UserId == userId && r.StoreKey == key).Select(r => new { r.Revision }).FirstOrDefaultAsync(ct);
        if (current is null && request.ExpectedRevision is > 0) throw new ApiException(409, "conflict", Conflict);
        if (current is not null && request.ExpectedRevision is { } expected && expected != current.Revision) throw new ApiException(409, "conflict", Conflict);
        // A learning record carries its own revision (js/data/learning-repository.js). It may never go backwards.
        if (current is not null && incomingRevision is { } rev && name == "codementor-demo-learning" && rev < current.Revision) throw new ApiException(409, "conflict", "A newer version of this record is already saved. Nothing was overwritten.");
        if (current is null && await db.StudentRecords.CountAsync(r => r.UserId == userId, ct) >= MaxRecords) throw new ApiException(413, "too_many_records", "Too many saved records.");

        // everything below is one transaction: the relational facts and the record are saved together or not at all
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        try
        {
            if (name == "codementor-demo-learning")
            {
                var language = lang ?? "python";
                var onboarding = await ReadObjectAsync(userId, "codementor-demo-onboarding", ct);
                await ledger.SyncAsync(userId, language, (JsonObject)JsonNode.Parse(value)!, onboarding, import: false, ct);
            }
            else if (name == "codementor-demo-onboarding") await ledger.UpsertProfileAsync(userId, (JsonObject)JsonNode.Parse(value)!, ct);
            else if (name == "codementor-demo-placement") await placement.SaveAttemptAsync(userId, lang ?? "python", (JsonObject)JsonNode.Parse(value)!, ct);
            else if (name == "codementor-demo-placement-choice") await placement.SaveChoiceAsync(userId, lang ?? "python", (JsonObject)JsonNode.Parse(value)!, ct);
            else if (name == "codementor-demo-virtual-internship") await internship.SaveAsync(session.User!, (JsonObject)JsonNode.Parse(value)!, ct);
            else if (name.StartsWith("codementor-demo-code-")) await ledger.SaveDraftAsync(userId, lang ?? "python", name["codementor-demo-code-".Length..], value, ct);
            var row = await db.StudentRecords.FirstOrDefaultAsync(r => r.UserId == userId && r.StoreKey == key, ct);
            if (row is null) { row = new StudentRecord { UserId = userId, StoreKey = key, Value = value, Revision = incomingRevision ?? 1, UpdatedAtUtc = DateTime.UtcNow }; db.StudentRecords.Add(row); }
            else { row.Value = value; row.Revision = incomingRevision is { } r2 && name == "codementor-demo-learning" ? r2 : row.Revision + 1; row.UpdatedAtUtc = DateTime.UtcNow; }
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateException) { throw new ApiException(409, "conflict", Conflict); }
            await tx.CommitAsync(ct);
            return new RecordView(row.Value, row.Revision);
        }
        catch { await tx.RollbackAsync(CancellationToken.None); db.ChangeTracker.Clear(); throw; }
    }

    public async Task DeleteAsync(int userId, string key, CancellationToken ct = default)
    {
        var (lang, name) = ParseKey(key);
        if (name == "codementor-demo-placement-choice") await placement.DeleteChoiceAsync(userId, lang ?? "python", ct);   // the relational choice goes with it
        await db.StudentRecords.Where(r => r.UserId == userId && r.StoreKey == key).ExecuteDeleteAsync(ct);
    }

    /// <summary>Returns the record's own revision for learning records (or null), and throws a 400 for any invalid record.</summary>
    private static int? Validate(string language, string name, string value)
    {
        if (name.StartsWith("codementor-demo-code-")) return null;  // code drafts are free text
        JsonNode? node;
        try { node = JsonNode.Parse(value); } catch (JsonException) { throw Bad("The record is not valid JSON."); }
        switch (name)
        {
            case "codementor-demo-learning": return ValidateLearning(language, node);
            case "codementor-demo-language": if (node is not JsonValue lv || !lv.TryGetValue<string>(out var l) || !Regex.IsMatch(l, "^[a-z][a-z0-9-]*$")) throw Bad("Invalid language selection."); return null;
            case "codementor-demo-onboarding":
            case "codementor-demo-onboarding-draft":
            case "codementor-demo-placement":
            case "codementor-demo-placement-choice":
            case "codementor-demo-placement-recommendation":
            case "codementor-demo-language-notifications":
            case "codementor-demo-virtual-internship":
            case "codementor-demo-subscription":
                if (node is not JsonObject) throw Bad("This record must be an object."); return null;
            default: return null;
        }
    }

    private static int? ValidateLearning(string language, JsonNode? node)
    {
        if (node is not JsonObject o || o["version"] is not JsonValue ver || !ver.TryGetValue<int>(out var v) || v != 1 || o["lessons"] is not JsonArray lessons || o["tasks"] is not JsonArray tasks || o["assessments"] is not JsonObject assessments)
            throw Bad("The learning record has an invalid shape.");
        if (!Curricula.Value.TryGetValue(language, out var known)) throw Bad("Unknown learning language.", "invalid_key");
        static List<string> Strings(JsonArray a, string what)
        {
            if (a.Count > 500) throw Bad($"Too many {what}.");
            var list = new List<string>();
            foreach (var x in a) { if (x is not JsonValue sv || !sv.TryGetValue<string>(out var s) || s.Length is 0 or > 100) throw Bad($"Invalid {what}."); list.Add(s); }
            if (list.Distinct().Count() != list.Count) throw Bad($"Duplicate {what}.");
            return list;
        }
        var lessonIds = Strings(lessons, "lessons"); var taskIds = Strings(tasks, "tasks");
        if (lessonIds.FirstOrDefault(id => !known.Lessons.Contains(id)) is { } badLesson) throw Bad($"Unknown lesson \"{badLesson}\".", "unknown_item");
        if (taskIds.FirstOrDefault(id => !known.Tasks.Contains(id)) is { } badTask) throw Bad($"Unknown coding task \"{badTask}\".", "unknown_item");
        foreach (var (levelKey, item) in assessments)
        {
            if (!int.TryParse(levelKey, out var level) || !known.Levels.Contains(level)) throw Bad($"Unknown level \"{levelKey}\".", "unknown_item");
            if (item is not JsonObject a || a["score"] is not JsonValue sc || !sc.TryGetValue<double>(out var score) || !double.IsFinite(score) || score < 0 || score > 100) throw Bad("A quiz score must be a number from 0 to 100.", "invalid_score");
            if (a["lastScore"] is JsonValue ls && (!ls.TryGetValue<double>(out var last) || !double.IsFinite(last) || last < 0 || last > 100)) throw Bad("A quiz score must be a number from 0 to 100.", "invalid_score");
            if (a["lastScore"] is JsonValue ls2 && ls2.TryGetValue<double>(out var l2) && l2 > score) throw Bad("The best score cannot be lower than the last score.", "invalid_score");
        }
        if (o["revision"] is JsonValue rv)
        {
            if (!rv.TryGetValue<int>(out var rev) || rev < 0) throw Bad("Invalid revision.");
            return rev;
        }
        return null;
    }
}
