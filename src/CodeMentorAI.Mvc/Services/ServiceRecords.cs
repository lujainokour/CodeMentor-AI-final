using System.Globalization;
using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Services;

// Student services: freelance service drafts/listings (draft | published), service requests (New -> In discussion -> Accepted / Declined -> Completed)
// and the local-simulation peer booking requests. Typed columns carry ownership, recipient and status; the browser's own record is the payload.
public class ServiceRecord
{
    public int RecordId { get; set; }
    public string ClientId { get; set; } = null!;
    public string RecordType { get; set; } = null!;        // draft | request | booking
    public int OwnerUserId { get; set; }
    public string? RecipientEmail { get; set; }
    public string? Status { get; set; }                     // draft: draft|published; request: workflow status
    public string PayloadJson { get; set; } = null!;
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}

public static class ServiceModel
{
    public static void Configure(ModelBuilder mb) => mb.Entity<ServiceRecord>(e =>
    {
        e.ToTable("ServiceRecords", t => t.HasCheckConstraint("CK_ServiceRecords_Type", "[RecordType] IN ('draft','request','booking')"));
        e.HasKey(x => x.RecordId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => new { x.RecordType, x.OwnerUserId }); e.HasIndex(x => x.RecipientEmail);
        e.Property(x => x.ClientId).HasMaxLength(100).IsUnicode(false); e.Property(x => x.RecordType).HasMaxLength(10).IsUnicode(false); e.Property(x => x.RecipientEmail).HasMaxLength(254); e.Property(x => x.Status).HasMaxLength(20);
        e.Property(x => x.CreatedAtUtc).HasPrecision(3); e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
        e.HasOne<User>().WithMany().HasForeignKey(x => x.OwnerUserId).OnDelete(DeleteBehavior.NoAction);
    });
}

/// <summary>Server side of js/student-services-store.js. Students only; each student sees their own records, requests addressed to them, and published listings.</summary>
public sealed class ServicesService(ApplicationDbContext db)
{
    private static ApiException Bad(string code, string message, int status = 400) => new(status, code, message);
    private static string Str(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) ? s : "";
    private static bool Text(string? s, int max) => s is not null && s.Trim().Length > 0 && s.Length <= max;
    private static DateTime Now() { var n = DateTime.UtcNow; return new DateTime(n.Ticks - n.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc); }
    private static readonly string[] Types = ["draft", "request", "booking"];
    private static readonly Dictionary<string, string[]> Transitions = new() { ["New"] = ["In discussion", "Accepted", "Declined"], ["In discussion"] = ["Accepted", "Declined"], ["Accepted"] = ["Completed"], ["Declined"] = [], ["Completed"] = [] };
    public static string Key(string type) => type switch { "draft" => "codementor-demo-service-drafts", "request" => "codementor-demo-service-requests", "booking" => "codementor-demo-peer-bookings", _ => throw Bad("not_found", "Unknown record type.", 404) };

    public async Task<JsonObject> ViewAsync(User actor, string type, CancellationToken ct)
    {
        if (!Types.Contains(type)) throw Bad("not_found", "Unknown record type.", 404);
        var email = actor.Email.ToLowerInvariant();
        var rows = await db.ServiceRecords.AsNoTracking().Where(r => r.RecordType == type && (r.OwnerUserId == actor.UserId || (type == "request" && r.RecipientEmail == email) || (type == "draft" && r.Status == "published"))).OrderBy(r => r.RecordId).ToListAsync(ct);
        return new JsonObject { ["version"] = 1, ["records"] = new JsonArray(rows.Select(r => JsonNode.Parse(r.PayloadJson)!).ToArray()) };
    }

    public async Task ApplyAsync(User actor, string type, JsonObject incoming, CancellationToken ct)
    {
        if (!Types.Contains(type) || incoming["version"]?.GetValue<int>() != 1 || incoming["records"] is not JsonArray records) throw Bad("invalid_record", "The service store has an invalid shape.");
        var email = actor.Email.ToLowerInvariant(); var now = Now();
        var languages = (await db.Languages.AsNoTracking().Select(l => l.Name).ToListAsync(ct)).ToHashSet();
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        try
        {
            var before = (await ViewAsync(actor, type, ct))["records"]!.AsArray().OfType<JsonObject>().ToDictionary(x => Str(x["id"]));
            foreach (var r in records.OfType<JsonObject>())
            {
                if (r["sample"] is not null) throw Bad("sample_not_stored", "Sample records stay in the browser and are never stored on the server.");
                var id = Str(r["id"]); before.TryGetValue(id, out var prev);
                if (prev is not null && JsonNode.DeepEquals(prev, r)) continue;
                var row = await db.ServiceRecords.FirstOrDefaultAsync(x => x.ClientId == id && x.RecordType == type, ct);
                if (row is null) { Validate(type, r, email, languages); await Create(actor, type, r, id, email, now, ct); }
                else Change(actor, type, row, r, email, now);
            }
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        }
        catch { await tx.RollbackAsync(CancellationToken.None); throw; }
        finally { db.ChangeTracker.Clear(); }
    }

    private static void Validate(string type, JsonObject r, string email, HashSet<string> languages)
    {
        if (Str(r["owner"]).Trim().ToLowerInvariant() != email) throw Bad("forbidden", "A record belongs to the signed-in student.", 403);
        if (!Text(Str(r["id"]), 100) || !DateTime.TryParse(Str(r["createdAt"]), CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out _)) throw Bad("invalid_record", "The record needs an id and a creation time.");
        double Num(string k) => r[k] is JsonValue v && v.TryGetValue<double>(out var d) ? d : double.NaN;
        switch (type)
        {
            case "booking": if (!Text(Str(r["mentorId"]), 100) || !Text(Str(r["slot"]), 100) || !Text(Str(r["notes"]), 1000) || Str(r["status"]) != "local-simulation") throw Bad("invalid_record", "Check the booking values."); break;
            case "request":
                if (!Text(Str(r["serviceId"]), 100) || !Text(Str(r["brief"]), 1200) || Str(r["status"]) != "local-simulation") throw Bad("invalid_record", "Check the request values.");
                if (r["workflowStatus"] is not null && Str(r["workflowStatus"]) != "New") throw Bad("invalid_record", "A new request starts as New.");
                if (r["budget"] is not null && !(Num("budget") is >= 0 and <= 10000)) throw Bad("invalid_record", "Check the budget.");
                if (r["targetDays"] is not null && !(Num("targetDays") is >= 1 and <= 180 && Math.Floor(Num("targetDays")) == Num("targetDays"))) throw Bad("invalid_record", "Check the target days.");
                if (r["recipientEmail"] is not null && !Text(Str(r["recipientEmail"]), 254)) throw Bad("invalid_record", "Check the recipient."); break;
            default:
                if (!Text(Str(r["title"]), 80) || !Text(Str(r["description"]), 1000) || !Text(Str(r["skills"]), 200) || !languages.Contains(Str(r["language"])) || !(Num("price") is > 0 and <= 10000) || !(Num("days") is >= 1 and <= 180 && Math.Floor(Num("days")) == Num("days")) || Str(r["status"]) is not ("draft" or "published") || (r["portfolioProject"] is not null && Str(r["portfolioProject"]).Length > 180))
                    throw Bad("invalid_record", "Check the service listing values."); break;
        }
    }
    private async Task Create(User actor, string type, JsonObject r, string id, string email, DateTime now, CancellationToken ct)
    {
        if (type == "booking")
        {
            var mine = await db.ServiceRecords.AsNoTracking().Where(x => x.RecordType == "booking" && x.OwnerUserId == actor.UserId).Select(x => x.PayloadJson).ToListAsync(ct);
            if (mine.Select(p => (JsonObject)JsonNode.Parse(p)!).Any(p => Str(p["mentorId"]) == Str(r["mentorId"]) && Str(p["slot"]) == Str(r["slot"]))) throw Bad("conflict", "This demo slot is already in your local requests. Choose another slot.", 409);
        }
        db.ServiceRecords.Add(new ServiceRecord { ClientId = id, RecordType = type, OwnerUserId = actor.UserId, RecipientEmail = type == "request" ? Str(r["recipientEmail"]).Trim().ToLowerInvariant() is { Length: > 0 } rc ? rc : null : null, Status = type == "draft" ? Str(r["status"]) : type == "request" ? "New" : Str(r["mentorId"]), PayloadJson = r.ToJsonString(), CreatedAtUtc = now, UpdatedAtUtc = now });
        await Task.CompletedTask;
    }
    private void Change(User actor, string type, ServiceRecord row, JsonObject r, string email, DateTime now)
    {
        var stored = (JsonObject)JsonNode.Parse(row.PayloadJson)!;
        if (type == "draft")
        {
            if (row.OwnerUserId != actor.UserId) throw Bad("forbidden", "Only the owner can change a listing.", 403);
            var st = Str(r["status"]); if (st is not ("draft" or "published")) throw Bad("invalid_record", "Choose a valid listing status.");
            var a = (JsonObject)stored.DeepClone(); a["status"] = st; if (!JsonNode.DeepEquals(a, r)) throw Bad("invalid_record", "Only the listing status can change.");
            row.Status = st; row.PayloadJson = a.ToJsonString();
        }
        else if (type == "request")
        {
            if (row.RecipientEmail != email) throw Bad("forbidden", "Only the recipient can update this request.", 403);
            var current = Str(stored["workflowStatus"]) is { Length: > 0 } w ? w : "New"; var next = Str(r["workflowStatus"]);
            if (!Transitions.TryGetValue(current, out var allowed) || !allowed.Contains(next)) throw Bad("invalid_transition", "This status change is not available for the current request.", 409);
            var a = (JsonObject)stored.DeepClone(); a["workflowStatus"] = next; a["updatedAt"] = Str(r["updatedAt"]);
            if (!JsonNode.DeepEquals(a, r)) throw Bad("invalid_record", "Only the request status can change.");
            row.Status = next; row.PayloadJson = a.ToJsonString();
        }
        else throw Bad("forbidden", "A booking request cannot be changed.", 403);
        row.UpdatedAtUtc = now;
    }
}
