using System.Globalization;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Student;

// The Virtual Internship simulation (independent C# project, five tasks, optional GitHub submission, optional portfolio inclusion).
// It is a private, owner-scoped record: a student reads and writes only their own row. It does not create completed student activity
// by itself: the task states and the submission are exactly what the student saved.
public class VirtualInternship
{
    public int UserId { get; set; }
    public string ProjectId { get; set; } = null!;
    public string? SubmissionUrl { get; set; }
    public string? SubmissionNotes { get; set; }
    public DateTime? SubmissionSavedAtUtc { get; set; }
    public bool ShowInPortfolio { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public List<VirtualInternshipTask> Tasks { get; set; } = [];
}
public class VirtualInternshipTask
{
    public int UserId { get; set; }
    public string TaskId { get; set; } = null!;
    public string State { get; set; } = null!;   // To Do | In Progress | Done
}

public sealed class InternshipLedger(ApplicationDbContext db)
{
    public const string ProjectId = "school-manager-csharp";
    public static readonly string[] TaskIds = ["plan", "students", "classes", "storage", "verify"];
    private static readonly string[] States = ["To Do", "In Progress", "Done"];
    private static ApiException Bad(string message) => new(400, "invalid_record", message);
    private static string Iso(DateTime d) => DateTime.SpecifyKind(d, DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    private static DateTime Trim3(DateTime d) => new(d.Ticks - d.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
    private static DateTime? Parse(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) && DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var d) ? Trim3(d) : null;

    /// <summary>Same rule as githubUrl() in js/virtual-internship-store.js: https://github.com/<owner>/<repo>, no credentials, port, query or fragment.</summary>
    public static string? GithubUrl(string? value)
    {
        if (value is null || value.Length > 500 || !Uri.TryCreate(value.Trim(), UriKind.Absolute, out var u)) return null;
        if (u.Scheme != Uri.UriSchemeHttps || (u.Host != "github.com" && u.Host != "www.github.com") || !string.IsNullOrEmpty(u.UserInfo) || !u.IsDefaultPort || u.Query.Length > 0 || u.Fragment.Length > 0) return null;
        var parts = u.AbsolutePath.TrimEnd('/').Split('/', StringSplitOptions.None).Skip(1).ToArray();
        if (parts.Length != 2 || !Regex.IsMatch(parts[0], "^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$") || !Regex.IsMatch(parts[1], "^[a-zA-Z0-9_.-]{1,100}$") || parts[1] is "." or "..") return null;
        return $"https://github.com/{parts[0]}/{parts[1]}";
    }

    /// <summary>Validates the browser's store ({version:1, records:[...]}) and saves the signed-in student's own record. Another owner's record is refused.</summary>
    public async Task SaveAsync(User user, JsonObject store, CancellationToken ct)
    {
        if (store["version"]?.GetValue<int>() != 1 || store["records"] is not JsonArray records) throw Bad("The internship store has an invalid shape.");
        var email = user.Email.ToLowerInvariant();
        foreach (var node in records)
        {
            if (node is not JsonObject r) throw Bad("Invalid internship record.");
            if (r["owner"]?.ToString().Trim().ToLowerInvariant() != email) throw new ApiException(403, "forbidden", "An internship record belongs to the signed-in student.");
            if (r["projectId"]?.ToString() != ProjectId) throw Bad("Unknown internship project.");
            var tasks = r["tasks"] as JsonObject ?? throw Bad("Task states are required.");
            foreach (var id in TaskIds) if (!States.Contains(tasks[id]?.ToString())) throw Bad("Every task needs a valid state.");
            var show = r["showInPortfolio"] is JsonValue sv && sv.TryGetValue<bool>(out var b) ? b : throw Bad("showInPortfolio must be true or false.");
            string? url = null, notes = null; DateTime? savedAt = null;
            if (r["submission"] is JsonObject sub)
            {
                url = GithubUrl(sub["url"]?.ToString()) ?? throw Bad("Use a public GitHub repository link (https://github.com/owner/repository).");
                notes = sub["notes"]?.ToString() ?? throw Bad("Submission notes are required."); if (notes.Length > 3000) throw Bad("Notes can be up to 3000 characters.");
                savedAt = Parse(sub["savedAt"]) ?? throw Bad("The submission needs a save time.");
            }
            else if (r["submission"] is not null) throw Bad("Invalid submission.");
            if (show && url is null) throw Bad("A project can be shown in the portfolio only after a repository link was saved.");
            var created = Parse(r["createdAt"]) ?? throw Bad("The record needs a creation time."); var updated = Parse(r["updatedAt"]) ?? throw Bad("The record needs an update time.");
            var row = await db.VirtualInternships.Include(x => x.Tasks).FirstOrDefaultAsync(x => x.UserId == user.UserId, ct);
            if (row is null) { row = new VirtualInternship { UserId = user.UserId, ProjectId = ProjectId, CreatedAtUtc = created }; db.VirtualInternships.Add(row); }
            row.SubmissionUrl = url; row.SubmissionNotes = notes; row.SubmissionSavedAtUtc = savedAt; row.ShowInPortfolio = show; row.UpdatedAtUtc = updated;
            foreach (var id in TaskIds)
            {
                var t = row.Tasks.FirstOrDefault(x => x.TaskId == id);
                if (t is null) row.Tasks.Add(new VirtualInternshipTask { UserId = user.UserId, TaskId = id, State = tasks[id]!.ToString() }); else t.State = tasks[id]!.ToString();
            }
        }
        if (records.Count > 1) throw Bad("A student has one internship record.");
        await db.SaveChangesAsync(ct); db.ChangeTracker.Clear();
    }

    /// <summary>The student's own record in the browser's shape, or null when none was saved.</summary>
    public async Task<string?> ReadAsync(User user, CancellationToken ct)
    {
        var x = await db.VirtualInternships.AsNoTracking().Include(r => r.Tasks).FirstOrDefaultAsync(r => r.UserId == user.UserId, ct);
        if (x is null) return null;
        var record = new JsonObject { ["owner"] = user.Email.ToLowerInvariant(), ["projectId"] = x.ProjectId, ["createdAt"] = Iso(x.CreatedAtUtc), ["tasks"] = new JsonObject(TaskIds.Select(id => KeyValuePair.Create(id, (JsonNode?)(x.Tasks.FirstOrDefault(t => t.TaskId == id)?.State ?? "To Do"))).ToArray()), ["submission"] = x.SubmissionUrl is null ? null : new JsonObject { ["url"] = x.SubmissionUrl, ["notes"] = x.SubmissionNotes ?? "", ["savedAt"] = Iso(x.SubmissionSavedAtUtc ?? x.UpdatedAtUtc) }, ["showInPortfolio"] = x.ShowInPortfolio, ["updatedAt"] = Iso(x.UpdatedAtUtc) };
        return new JsonObject { ["version"] = 1, ["records"] = new JsonArray(record) }.ToJsonString();
    }
}

public static class InternshipModel
{
    public static void Configure(ModelBuilder mb)
    {
        mb.Entity<VirtualInternship>(e =>
        {
            e.ToTable("VirtualInternships", t => t.HasCheckConstraint("CK_VirtualInternships_Portfolio", "[ShowInPortfolio] = 0 OR [SubmissionUrl] IS NOT NULL"));
            e.HasKey(x => x.UserId); e.Property(x => x.ProjectId).HasMaxLength(60).IsUnicode(false); e.Property(x => x.SubmissionUrl).HasMaxLength(500); e.Property(x => x.SubmissionNotes).HasMaxLength(3000);
            e.Property(x => x.SubmissionSavedAtUtc).HasPrecision(3); e.Property(x => x.CreatedAtUtc).HasPrecision(3); e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.HasOne<User>().WithOne().HasForeignKey<VirtualInternship>(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(x => x.Tasks).WithOne().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        mb.Entity<VirtualInternshipTask>(e =>
        {
            e.ToTable("VirtualInternshipTasks", t => t.HasCheckConstraint("CK_VirtualInternshipTasks_State", "[State] IN ('To Do','In Progress','Done')"));
            e.HasKey(x => new { x.UserId, x.TaskId }); e.Property(x => x.TaskId).HasMaxLength(30).IsUnicode(false); e.Property(x => x.State).HasMaxLength(12).IsUnicode(false);
        });
    }
}
