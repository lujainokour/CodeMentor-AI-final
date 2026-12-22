using System.Globalization;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Student;

// Two tables added for what the reference schema has no place for (Phase 6, migration PlacementTables):
//  * PlacementChoice: the starting level a student chose after placement (one current row per student and course);
//  * PlacementAttemptRef: maps the browser's placement attempt id ("placement-<uuid>") to the AssessmentAttempt that holds it.
public class PlacementChoice
{
    public int UserId { get; set; }
    public int CourseId { get; set; }
    public int StartLevel { get; set; }
    public string Mode { get; set; } = null!;              // recommended | override
    public string ClientAttemptId { get; set; } = null!;
    public short RuleVersion { get; set; }
    public short BankVersion { get; set; }
    public DateTime SelectedAtUtc { get; set; }
    public Course Course { get; set; } = null!;
}
public class PlacementAttemptRef
{
    public string ClientAttemptId { get; set; } = null!;
    public int UserId { get; set; }
    public int AttemptId { get; set; }
    public short BankVersion { get; set; }
}

/// <summary>
/// Placement on the server: the attempt (answers, retakes) lives in AssessmentAttempts + AttemptAnswers, graded with the bank in SQL Server
/// by a port of js/placement-engine.js (threshold 75% per topic, at most 2 levels skipped). A student's starting level is only accepted
/// when it equals the server's own recommendation (or Level 1 for an override), so levels cannot be skipped by editing a record.
/// </summary>
public sealed class PlacementLedger(ApplicationDbContext db)
{
    public const int RuleVersion = 1, MaxSkip = 2; public const double Threshold = 75;
    private static readonly Regex ClientId = new("^placement-[A-Za-z0-9-]{8,64}$", RegexOptions.Compiled);
    private static ApiException Bad(string code, string message, int status = 400) => new(status, code, message);

    private sealed record BankQ(Question Question, int Level, string TopicCode, int Correct, List<QuestionOption> Options);
    private sealed class Bank { public required Assessment Assessment { get; init; } public required Course Course { get; init; } public int Version; public int LevelCount; public List<BankQ> Questions = []; }

    private async Task<Bank?> LoadBankAsync(string language, CancellationToken ct)
    {
        var course = await db.Courses.AsNoTracking().Include(c => c.Levels).FirstOrDefaultAsync(c => c.Slug == language + "-core", ct); if (course is null) return null;
        var a = await db.Assessments.AsNoTracking().Include(x => x.Questions).ThenInclude(q => q.QuestionOptions).FirstOrDefaultAsync(x => x.LogicalCode == language + "-placement" && x.Kind == "Placement" && x.ScopeCourseId == course.CourseId, ct);
        if (a is null) return null;
        var topics = await db.Topics.AsNoTracking().Where(t => a.Questions.Select(q => q.TopicId).Contains(t.TopicId)).ToDictionaryAsync(t => t.TopicId, ct);
        var bank = new Bank { Assessment = a, Course = course, Version = a.VersionNo, LevelCount = course.Levels.Count };
        foreach (var q in a.Questions.OrderBy(q => q.SortOrder))
        {
            var code = topics[q.TopicId].Code; var m = Regex.Match(code, @"-l(\d+)-");
            var opts = q.QuestionOptions.OrderBy(o => o.SortOrder).ToList();
            bank.Questions.Add(new BankQ(q, int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture), code, opts.FindIndex(o => o.IsCorrect), opts));
        }
        return bank;
    }

    // ---- the placement policy (port of js/placement-engine.js evaluate) ----
    private static int RecommendedStart(Bank bank, List<int?> answers)   // null answer = unsure
    {
        var topics = new Dictionary<string, (int Level, int Correct, int Total)>();
        for (var i = 0; i < bank.Questions.Count; i++)
        {
            var q = bank.Questions[i]; (int Level, int Correct, int Total) cur = topics.TryGetValue(q.TopicCode, out var found) ? found : (q.Level, 0, 0);
            topics[q.TopicCode] = (cur.Level, cur.Correct + (answers[i] == q.Correct ? 1 : 0), cur.Total + 1);
        }
        var skipped = 0;
        for (var level = 1; level <= Math.Min(MaxSkip, bank.LevelCount - 1); level++)
        {
            var scores = topics.Values.Where(t => t.Level == level).ToList();
            if (scores.Count == 0 || !scores.All(t => t.Correct * 100 >= Threshold * t.Total)) break;
            skipped++;
        }
        return skipped + 1;
    }

    private static DateTime Clamp(JsonNode? n, DateTime now) =>
        n is JsonValue v && v.TryGetValue<string>(out var s) && DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var d) && d <= now.AddMinutes(10) ? new DateTime(d.Ticks - d.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc) : now;

    // ---- attempt ----
    public async Task SaveAttemptAsync(int userId, string language, JsonObject attempt, CancellationToken ct, bool import = false)
    {
        var bank = await LoadBankAsync(language, ct) ?? throw Bad("not_available", "Placement is not available for this language.");
        if (!await db.StudentProfiles.AnyAsync(p => p.UserId == userId, ct)) throw Bad("onboarding_required", "Choose your learning preferences first (language, experience and goal) before taking placement.", 409);
        var id = attempt["id"]?.ToString();
        if (attempt["version"]?.GetValue<int>() != 1 || id is null || !ClientId.IsMatch(id)) throw Bad("invalid_record", "The placement attempt has an invalid shape.");
        if (attempt["languageId"]?.ToString() != language || attempt["bankVersion"]?.GetValue<int>() != bank.Version) throw Bad("invalid_record", "The placement language or bank version does not match.");
        var status = attempt["status"]?.ToString(); if (status is not ("in-progress" or "submitted")) throw Bad("invalid_record", "Unknown placement status.");
        if (attempt["answers"] is not JsonArray raw || raw.Count != bank.Questions.Count) throw Bad("invalid_record", "A placement attempt needs one answer slot per question.");
        var answers = new List<int?>(); var unsure = new List<bool>();
        for (var i = 0; i < raw.Count; i++)
        {
            var node = raw[i]; var max = bank.Questions[i].Options.Count;
            if (node is null) { if (status == "submitted") throw Bad("invalid_record", "Answer every question or choose unsure before submitting."); answers.Add(null); unsure.Add(false); }
            else if (node is JsonValue sv && sv.TryGetValue<string>(out var str)) { if (str != "unsure") throw Bad("invalid_record", "Invalid placement answer."); answers.Add(null); unsure.Add(true); }
            else if (node is JsonValue nv && nv.TryGetValue<int>(out var n) && n >= 0 && n < max) { answers.Add(n); unsure.Add(false); }
            else throw Bad("invalid_record", "Invalid placement answer.");
        }
        var current = attempt["currentQuestion"]?.GetValue<int>() ?? 0;
        if (status == "in-progress" && (current < 0 || current >= bank.Questions.Count)) throw Bad("invalid_record", "Invalid placement position.");
        var now = DateTime.UtcNow; now = new DateTime(now.Ticks - now.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);

        var refRow = await db.PlacementAttemptRefs.FirstOrDefaultAsync(r => r.ClientAttemptId == id, ct);
        if (refRow is not null && refRow.UserId != userId) throw Bad("conflict", "This placement attempt belongs to another account.", 409);
        AssessmentAttempt row;
        if (refRow is null)
        {
            row = new AssessmentAttempt { UserId = userId, AssessmentId = bank.Assessment.AssessmentId, Status = "InProgress", StartedAtUtc = import ? null : Clamp(attempt["startedAt"], now), EvidenceOrigin = import ? "browser-import" : "server", ImportedAtUtc = import ? now : null, CurrentQuestionNo = (short)(current + 1) };
            db.AssessmentAttempts.Add(row); await db.SaveChangesAsync(ct);
            db.PlacementAttemptRefs.Add(new PlacementAttemptRef { ClientAttemptId = id, UserId = userId, AttemptId = row.AttemptId, BankVersion = (short)bank.Version }); await db.SaveChangesAsync(ct);
        }
        else
        {
            row = await db.AssessmentAttempts.AsNoTracking().FirstAsync(a => a.AttemptId == refRow.AttemptId, ct);
            if (row.Status == "Submitted")
            {
                var stored = await ReadAnswersAsync(bank, row.AttemptId, ct);
                if (status != "submitted" || !stored.SequenceEqual(RawOf(answers, unsure))) throw Bad("attempt_immutable", "A submitted placement attempt cannot be changed. Start a retake instead.", 409);
                return;   // identical re-save: nothing to do
            }
        }
        // in-progress answers may change; they are rewritten as a whole
        await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM dbo.AttemptAnswers WHERE AttemptId = {row.AttemptId}", ct);
        db.ChangeTracker.Clear();
        for (var i = 0; i < answers.Count; i++)
        {
            if (answers[i] is null && !unsure[i]) continue;
            db.AttemptAnswers.Add(new AttemptAnswer { AttemptId = row.AttemptId, QuestionId = bank.Questions[i].Question.QuestionId, AssessmentId = bank.Assessment.AssessmentId, OptionId = answers[i] is { } p ? bank.Questions[i].Options[p].OptionId : null, ResponseKind = unsure[i] ? "unsure" : "option", AnsweredAtUtc = now });
        }
        await db.SaveChangesAsync(ct);
        if (status == "in-progress") await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE dbo.AssessmentAttempts SET CurrentQuestionNo = {(short)(current + 1)} WHERE AttemptId = {row.AttemptId} AND Status = 'InProgress'", ct);
        else
        {
            var when = Clamp(attempt["submittedAt"], now); if (row.StartedAtUtc is { } st && when < st) when = now;
            await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE dbo.AssessmentAttempts SET Status = 'Submitted', SubmittedAtUtc = {when} WHERE AttemptId = {row.AttemptId} AND Status = 'InProgress'", ct);
        }
        db.ChangeTracker.Clear();
    }

    private static List<string?> RawOf(List<int?> answers, List<bool> unsure) => answers.Select((a, i) => unsure[i] ? "unsure" : a?.ToString()).ToList();
    private async Task<List<string?>> ReadAnswersAsync(Bank bank, int attemptId, CancellationToken ct)
    {
        var rows = await db.AttemptAnswers.AsNoTracking().Where(a => a.AttemptId == attemptId).ToListAsync(ct); var result = new List<string?>();
        foreach (var q in bank.Questions)
        {
            var r = rows.FirstOrDefault(x => x.QuestionId == q.Question.QuestionId);
            result.Add(r is null ? null : r.ResponseKind == "unsure" ? "unsure" : q.Options.FindIndex(o => o.OptionId == r.OptionId).ToString());
        }
        return result;
    }

    // ---- choice ----
    public async Task SaveChoiceAsync(int userId, string language, JsonObject choice, CancellationToken ct)
    {
        var bank = await LoadBankAsync(language, ct) ?? throw Bad("not_available", "Placement is not available for this language.");
        int Int(string k) => choice[k] is JsonValue v && v.TryGetValue<int>(out var n) ? n : -1;
        var mode = choice["mode"]?.ToString(); var attemptId = choice["attemptId"]?.ToString(); var start = Int("startLevel");
        if (Int("version") != 1 || choice["languageId"]?.ToString() != language || Int("bankVersion") != bank.Version || Int("ruleVersion") != RuleVersion || mode is not ("recommended" or "override") || attemptId is null
            || start < 1 || start > Math.Min(bank.LevelCount, MaxSkip + 1) || (mode == "override" && start != 1)) throw Bad("invalid_record", "The placement choice is not valid.");
        var refRow = await db.PlacementAttemptRefs.AsNoTracking().FirstOrDefaultAsync(r => r.ClientAttemptId == attemptId && r.UserId == userId, ct)
            ?? throw Bad("choice_mismatch", "The placement choice refers to an attempt that is not saved for this account.", 409);
        var attempt = await db.AssessmentAttempts.AsNoTracking().FirstAsync(a => a.AttemptId == refRow.AttemptId, ct);
        if (attempt.Status != "Submitted") throw Bad("choice_mismatch", "Submit the placement attempt before choosing where to start.", 409);
        var stored = await ReadAnswersAsync(bank, attempt.AttemptId, ct);
        var recommended = RecommendedStart(bank, stored.Select(s => s is null || s == "unsure" ? (int?)null : int.Parse(s, CultureInfo.InvariantCulture)).ToList());
        if (mode == "recommended" && start != recommended) throw Bad("choice_mismatch", $"The recommended starting level for this attempt is {recommended}, not {start}.", 409);
        var row = await db.PlacementChoices.FirstOrDefaultAsync(c => c.UserId == userId && c.CourseId == bank.Course.CourseId, ct);
        var now = DateTime.UtcNow; now = new DateTime(now.Ticks - now.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
        if (row is null) { row = new PlacementChoice { UserId = userId, CourseId = bank.Course.CourseId }; db.PlacementChoices.Add(row); }
        row.StartLevel = start; row.Mode = mode; row.ClientAttemptId = attemptId; row.RuleVersion = RuleVersion; row.BankVersion = (short)bank.Version; row.SelectedAtUtc = Clamp(choice["selectedAt"], now);
        await db.SaveChangesAsync(ct); db.ChangeTracker.Clear();
    }

    public async Task DeleteChoiceAsync(int userId, string language, CancellationToken ct)
    {
        var courseId = await db.Courses.AsNoTracking().Where(c => c.Slug == language + "-core").Select(c => (int?)c.CourseId).FirstOrDefaultAsync(ct);
        if (courseId is not null) await db.PlacementChoices.Where(c => c.UserId == userId && c.CourseId == courseId).ExecuteDeleteAsync(ct);
    }

    /// <summary>The starting level the server will use for unlock decisions (null = no placement choice).</summary>
    public async Task<int?> StartLevelAsync(int userId, string language, CancellationToken ct) =>
        await db.PlacementChoices.AsNoTracking().Where(c => c.UserId == userId && c.Course.Slug == language + "-core").Select(c => (int?)c.StartLevel).FirstOrDefaultAsync(ct);

    // ---- what the browser gets back ----
    public async Task<JsonObject?> ChoiceRecordAsync(int userId, string language, CancellationToken ct)
    {
        var c = await db.PlacementChoices.AsNoTracking().Where(x => x.UserId == userId && x.Course.Slug == language + "-core").FirstOrDefaultAsync(ct);
        return c is null ? null : new JsonObject { ["version"] = 1, ["ruleVersion"] = c.RuleVersion, ["languageId"] = language, ["bankVersion"] = c.BankVersion, ["startLevel"] = c.StartLevel, ["mode"] = c.Mode, ["attemptId"] = c.ClientAttemptId, ["selectedAt"] = c.SelectedAtUtc.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture) };
    }

    public async Task<string> AttemptOverlayAsync(int userId, string language, string storedJson, CancellationToken ct)
    {
        JsonObject stored; try { stored = JsonNode.Parse(storedJson) as JsonObject ?? new(); } catch { return storedJson; }
        var id = stored["id"]?.ToString(); if (id is null) return storedJson;
        var refRow = await db.PlacementAttemptRefs.AsNoTracking().FirstOrDefaultAsync(r => r.ClientAttemptId == id && r.UserId == userId, ct); if (refRow is null) return storedJson;
        var bank = await LoadBankAsync(language, ct); if (bank is null) return storedJson;
        var attempt = await db.AssessmentAttempts.AsNoTracking().FirstAsync(a => a.AttemptId == refRow.AttemptId, ct);
        var answers = await ReadAnswersAsync(bank, attempt.AttemptId, ct);
        var result = (JsonObject)stored.DeepClone();
        result["status"] = attempt.Status == "Submitted" ? "submitted" : "in-progress";
        result["answers"] = new JsonArray(answers.Select(a => a is null ? null : a == "unsure" ? JsonValue.Create("unsure") : JsonValue.Create(int.Parse(a, CultureInfo.InvariantCulture))).ToArray());
        return JsonNode.DeepEquals(result, stored) ? storedJson : result.ToJsonString();
    }
}
