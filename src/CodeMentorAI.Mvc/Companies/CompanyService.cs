using System.Globalization;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using CodeMentorAI.Mvc.Student;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Companies;

/// <summary>
/// Company portal on the server (store: js/company-store.js, JSON shape unchanged, existing status names kept).
/// Company: manages ONLY its own profile, opportunities, applications received (Under Review -> Interview Scheduled -> Accepted / Declined), training reviews and messages
///          to its applicants. Student: applies to an Active opportunity, works on the accepted training project, replies in their own threads.
/// A student never sees another student's application; a company never sees another company's data. Sample records never reach the server.
/// The published-student talent pool is not served (published profiles are a separate, not yet migrated store).
/// </summary>
public sealed class CompanyService(ApplicationDbContext db)
{
    private static ApiException Bad(string code, string message, int status = 400) => new(status, code, message);
    private static string Iso(DateTime d) => DateTime.SpecifyKind(d, DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    private static DateTime Now() { var n = DateTime.UtcNow; return new DateTime(n.Ticks - n.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc); }
    private static string Str(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) ? s : "";
    private static string Initials(string name) => string.Concat(name.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(p => char.ToUpperInvariant(p[0])));
    private static readonly Dictionary<string, string[]> Transitions = new() { ["Under Review"] = ["Interview Scheduled", "Accepted", "Declined"], ["Interview Scheduled"] = ["Accepted", "Declined"], ["Accepted"] = [], ["Declined"] = [] };
    private static readonly string[] TaskStates = ["To Do", "In Progress", "Done"];
    public sealed record Actor(int UserId, string Email, string Name, string Role) { public static Actor From(User u) => new(u.UserId, u.Email.ToLowerInvariant(), u.FullName, AuthService.ApiRole(u.RoleCode)); public bool IsCompany => Role == "company"; }

    private sealed record Snap(CompanyProfile? Profile, List<CompanyOpportunity> Opps, List<CompanyApplication> Apps, List<CompanyThread> Threads, Dictionary<int, (string Email, string Name)> Users, Dictionary<int, CompanyProfile> Companies);
    private async Task<Snap> LoadAsync(Actor actor, CancellationToken ct)
    {
        var companies = await db.CompanyProfiles.AsNoTracking().ToDictionaryAsync(c => c.UserId, ct);
        var opps = await db.CompanyOpportunities.AsNoTracking().Where(o => actor.IsCompany ? o.CompanyUserId == actor.UserId : o.Status == "Active").OrderByDescending(o => o.OpportunityId).ToListAsync(ct);
        var apps = await db.CompanyApplications.AsNoTracking().Where(a => actor.IsCompany ? a.CompanyUserId == actor.UserId : a.StudentUserId == actor.UserId).OrderBy(a => a.ApplicationId).ToListAsync(ct);
        var threads = await db.CompanyThreads.AsNoTracking().Include(t => t.Messages).Where(t => actor.IsCompany ? t.CompanyUserId == actor.UserId : t.StudentUserId == actor.UserId).ToListAsync(ct);
        var ids = apps.Select(a => a.StudentUserId).Concat(threads.Select(t => t.StudentUserId)).Concat(actor.IsCompany ? [] : opps.Select(o => o.CompanyUserId)).Distinct().ToList();
        var users = await db.Users.AsNoTracking().Where(u => ids.Contains(u.UserId)).ToDictionaryAsync(u => u.UserId, u => (u.Email.ToLowerInvariant(), u.FullName), ct);
        return new Snap(companies.GetValueOrDefault(actor.UserId), opps, apps, threads, users, companies);
    }
    private static JsonArray Skills(CompanyOpportunity o) => (JsonNode.Parse(o.SkillsJson) as JsonArray) ?? [];

    public async Task<JsonObject> ViewAsync(Actor actor, CancellationToken ct) => Build(actor, await LoadAsync(actor, ct));
    private static JsonObject Build(Actor actor, Snap s)
    {
        var p = s.Profile;
        var profile = actor.IsCompany ? new JsonObject { ["name"] = p?.Name ?? actor.Name, ["industry"] = p?.Industry ?? "", ["email"] = actor.Email, ["phone"] = p?.Phone ?? "", ["location"] = p?.Location ?? "", ["website"] = p?.Website ?? "", ["size"] = p?.Size ?? "", ["about"] = p?.About ?? "", ["techStack"] = JsonNode.Parse(p?.TechStackJson ?? "[]"), ["hiringStatus"] = p?.HiringStatus ?? "" }
            : new JsonObject { ["name"] = "", ["industry"] = "", ["email"] = "", ["phone"] = "", ["location"] = "", ["website"] = "", ["size"] = "", ["about"] = "", ["techStack"] = new JsonArray(), ["hiringStatus"] = "" };
        if (actor.IsCompany && p?.FoundedYear is { } fy) profile["foundedYear"] = fy;
        var opps = s.Opps.Select(o =>
        {
            var j = new JsonObject { ["id"] = o.ClientId, ["title"] = o.Title, ["type"] = o.OpportunityType, ["department"] = o.Department, ["location"] = o.Location, ["duration"] = o.Duration, ["stipend"] = o.Stipend, ["status"] = o.Status, ["applicantsCount"] = s.Apps.Count(a => a.OpportunityClientId == o.ClientId) + 0, ["skillsRequired"] = Skills(o), ["description"] = o.Description, ["postedAt"] = Iso(o.PostedAtUtc) };
            if (!actor.IsCompany && s.Companies.TryGetValue(o.CompanyUserId, out var c)) { j["companyName"] = c.Name; j["companyEmail"] = s.Users.TryGetValue(o.CompanyUserId, out var u) ? u.Email : ""; }
            return (JsonNode)j;
        });
        var apps = s.Apps.Select(a => (JsonNode)new JsonObject
        {
            ["id"] = a.ClientId, ["opportunityId"] = a.OpportunityClientId, ["opportunityTitle"] = a.OpportunityTitle, ["opportunityDescription"] = a.OpportunityDescription,
            ["companyEmail"] = s.Companies.ContainsKey(a.CompanyUserId) && s.Users.TryGetValue(a.CompanyUserId, out var cu) ? cu.Email : (actor.IsCompany ? actor.Email : ""), ["companyName"] = s.Companies.TryGetValue(a.CompanyUserId, out var cc) ? cc.Name : "",
            ["studentEmail"] = s.Users[a.StudentUserId].Email, ["studentName"] = a.StudentName, ["studentInitials"] = Initials(a.StudentName), ["major"] = "Local student account", ["university"] = "Not shared", ["gpa"] = "Not shared", ["coverNote"] = a.CoverNote,
            ["status"] = a.Status, ["appliedAt"] = Iso(a.AppliedAtUtc), ["linkedStudent"] = true,
            ["interviewDate"] = a.InterviewDate, ["meetingLink"] = a.MeetingLink,
            ["training"] = new JsonObject { ["tasks"] = new JsonObject { ["plan"] = a.PlanState, ["build"] = a.BuildState, ["test"] = a.TestState, ["deliver"] = a.DeliverState }, ["submission"] = a.SubmissionUrl is null ? null : new JsonObject { ["url"] = a.SubmissionUrl, ["notes"] = a.SubmissionNotes ?? "", ["submittedAt"] = Iso(a.SubmittedAtUtc ?? a.AppliedAtUtc) }, ["review"] = a.ReviewStatus is null ? null : new JsonObject { ["status"] = a.ReviewStatus, ["reviewedAt"] = Iso(a.ReviewedAtUtc ?? a.AppliedAtUtc) } }
        });
        var threads = s.Threads.Select(t => (JsonNode)new JsonObject { ["id"] = t.ClientId, ["studentEmail"] = s.Users[t.StudentUserId].Email, ["studentName"] = t.StudentName, ["studentInitials"] = Initials(t.StudentName), ["lastUpdated"] = Iso(t.LastUpdatedUtc), ["linkedStudent"] = true, ["companyName"] = s.Companies.TryGetValue(t.CompanyUserId, out var tc) ? tc.Name : (actor.IsCompany ? actor.Name : "Company"), ["thread"] = new JsonArray(t.Messages.OrderBy(m => m.MessageId).Select(m => (JsonNode)new JsonObject { ["sender"] = m.Sender, ["text"] = m.Text, ["time"] = Iso(m.TimeUtc) }).ToArray()) });
        var o = new JsonObject { ["profile"] = profile, ["opportunities"] = new JsonArray(opps.ToArray()), ["talentPool"] = new JsonArray(), ["applications"] = new JsonArray(apps.ToArray()), ["messages"] = new JsonArray(threads.ToArray()) };
        if (actor.IsCompany) o["talentViews"] = p?.TalentViews ?? 0;
        return o;
    }

    // ------------------------------------------------------------------ apply
    public async Task ApplyAsync(Actor actor, JsonObject incoming, CancellationToken ct)
    {
        if (incoming["profile"] is not JsonObject inProfile || incoming["opportunities"] is not JsonArray inOpps || incoming["applications"] is not JsonArray inApps || incoming["messages"] is not JsonArray inMsgs) throw Bad("invalid_record", "The company store has an invalid shape.");
        if (incoming["sample"] is not null || inOpps.Concat(inApps).Concat(inMsgs).Any(n => n is JsonObject o && o["sample"] is not null)) throw Bad("sample_not_stored", "Sample records stay in the browser and are never stored on the server.");
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        try
        {
            var snap = await LoadAsync(actor, ct); var before = Build(actor, snap); var now = Now();
            JsonObject? Prev(string t, string id) => (before[t] as JsonArray)!.OfType<JsonObject>().FirstOrDefault(x => Str(x["id"]) == id);
            if (actor.IsCompany) await ApplyCompany(actor, snap, before, inProfile, inOpps, inApps, inMsgs, incoming, Prev, now, ct);
            else await ApplyStudent(actor, snap, inApps, inMsgs, Prev, now, ct);
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        }
        catch { await tx.RollbackAsync(CancellationToken.None); throw; }
        finally { db.ChangeTracker.Clear(); }
    }

    private async Task<bool> SuspendedAsync(int companyUserId, CancellationToken ct) => await db.CompanyProfiles.AsNoTracking().AnyAsync(c => c.UserId == companyUserId && c.Verification == "Suspended", ct);

    private async Task ApplyCompany(Actor actor, Snap snap, JsonObject before, JsonObject inProfile, JsonArray inOpps, JsonArray inApps, JsonArray inMsgs, JsonObject incoming, Func<string, string, JsonObject?> prev, DateTime now, CancellationToken ct)
    {
        var suspended = snap.Profile?.Verification == "Suspended";
        // profile
        var wanted = (JsonObject)inProfile.DeepClone(); wanted["email"] = actor.Email;
        if (!JsonNode.DeepEquals(before["profile"], wanted))
        {
            if (!Str(wanted["name"]).Trim().Any()) throw Bad("invalid_record", "Enter a company name.");
            var row = await db.CompanyProfiles.FirstOrDefaultAsync(c => c.UserId == actor.UserId, ct) ?? db.CompanyProfiles.Add(new CompanyProfile { UserId = actor.UserId }).Entity;
            string F(string k, int max) { var v = Str(wanted[k]); if (v.Length > max) throw Bad("invalid_record", $"{k} is too long."); return v; }
            row.Name = F("name", 200).Trim(); row.Industry = F("industry", 120); row.Phone = F("phone", 60); row.Location = F("location", 160); row.Website = F("website", 300); row.Size = F("size", 80); row.About = F("about", 3000); row.HiringStatus = F("hiringStatus", 80);
            row.TechStackJson = (wanted["techStack"] as JsonArray ?? []).ToJsonString(); row.FoundedYear = wanted["foundedYear"] is JsonValue fv && fv.TryGetValue<int>(out var fy) ? fy : null; row.UpdatedAtUtc = now;
            await db.SaveChangesAsync(ct);
        }
        if (!await db.CompanyProfiles.AnyAsync(c => c.UserId == actor.UserId, ct) && (inOpps.Count > 0 || inApps.Count > 0)) throw Bad("conflict", "Save the company profile first.", 409);
        if (incoming["talentViews"] is JsonValue tv && tv.TryGetValue<int>(out var views) && views == (snap.Profile?.TalentViews ?? 0) + 1) { var row = await db.CompanyProfiles.FirstAsync(c => c.UserId == actor.UserId, ct); row.TalentViews = views; }

        // opportunities (applicantsCount is computed by the server; edits to it are ignored)
        var seen = new HashSet<string>();
        foreach (var item in inOpps.OfType<JsonObject>())
        {
            var id = Str(item["id"]); seen.Add(id); var p = prev("opportunities", id);
            var comparable = (JsonObject)item.DeepClone(); if (p is not null) comparable["applicantsCount"] = p["applicantsCount"]?.DeepClone();
            if (p is not null && JsonNode.DeepEquals(p, comparable)) continue;
            var existing = snap.Opps.FirstOrDefault(o => o.ClientId == id);
            if (existing is null)
            {
                if (suspended) throw Bad("forbidden", $"This company account is suspended by an administrator{(snap.Profile?.VerificationNotes is { Length: > 0 } n ? ": " + n : "")}. Posting opportunities and messaging candidates are disabled.", 403);
                if (!Regex.IsMatch(id, "^opp-[A-Za-z0-9-]{3,60}$") || Str(item["title"]).Trim().Length == 0 || Str(item["description"]).Trim().Length == 0 || Str(item["status"]) != "Active") throw Bad("invalid_record", "Enter an opportunity title and description.");
                db.CompanyOpportunities.Add(new CompanyOpportunity { ClientId = id, CompanyUserId = actor.UserId, Title = Str(item["title"]).Trim(), OpportunityType = Str(item["type"]) is { Length: > 0 } t ? t : "Virtual Internship", Department = Str(item["department"]) is { Length: > 0 } d ? d : "Engineering", Location = Str(item["location"]) is { Length: > 0 } l ? l : "Remote", Duration = Str(item["duration"]) is { Length: > 0 } du ? du : "3 Months", Stipend = Str(item["stipend"]) is { Length: > 0 } sp ? sp : "$300 / month", Status = "Active", SkillsJson = (item["skillsRequired"] as JsonArray ?? []).ToJsonString(), Description = Str(item["description"]).Trim(), PostedAtUtc = now });
            }
            else
            {
                var onlyStatus = p is not null && item.Select(k => k.Key).All(k => k == "status" || JsonNode.DeepEquals(p[k], item[k]) || k == "applicantsCount");
                if (suspended && !(onlyStatus && Str(item["status"]) != "Active")) throw Bad("forbidden", "This company account is suspended by an administrator. A listing can only be closed or paused.", 403);
                var tracked = await db.CompanyOpportunities.FirstAsync(o => o.OpportunityId == existing.OpportunityId, ct);
                if (Str(item["title"]).Trim().Length == 0 || Str(item["description"]).Trim().Length == 0) throw Bad("invalid_record", "Enter an opportunity title and description.");
                tracked.Title = Str(item["title"]).Trim(); tracked.OpportunityType = Str(item["type"]); tracked.Department = Str(item["department"]); tracked.Location = Str(item["location"]); tracked.Duration = Str(item["duration"]); tracked.Stipend = Str(item["stipend"]);
                tracked.Status = Str(item["status"]) is { Length: > 0 and <= 12 } st ? st : throw Bad("invalid_record", "Choose a valid opportunity status."); tracked.SkillsJson = (item["skillsRequired"] as JsonArray ?? []).ToJsonString(); tracked.Description = Str(item["description"]).Trim();
            }
        }
        foreach (var gone in snap.Opps.Where(o => !seen.Contains(o.ClientId))) db.CompanyOpportunities.Remove(await db.CompanyOpportunities.FirstAsync(o => o.OpportunityId == gone.OpportunityId, ct));
        await db.SaveChangesAsync(ct);

        // applications: only status decisions and training reviews on this company's own applications
        foreach (var item in inApps.OfType<JsonObject>())
        {
            var id = Str(item["id"]); var p = prev("applications", id);
            if (p is not null && JsonNode.DeepEquals(p, item)) continue;
            var a = snap.Apps.FirstOrDefault(x => x.ClientId == id) ?? throw Bad("forbidden", "A company cannot create applications.", 403);
            var tracked = await db.CompanyApplications.FirstAsync(x => x.ApplicationId == a.ApplicationId, ct);
            var newStatus = Str(item["status"]);
            if (newStatus != a.Status)
            {
                if (!Transitions.TryGetValue(a.Status, out var allowed) || !allowed.Contains(newStatus)) throw Bad("invalid_transition", "This application changed. Reload before updating its status.", 409);
                if (Str(item["interviewDate"]).Length > 120) throw Bad("invalid_record", "Choose a valid interview date and time.");
                var link = Str(item["meetingLink"]); if (link.Length > 0 && !(Uri.TryCreate(link, UriKind.Absolute, out var u) && u.Scheme == Uri.UriSchemeHttps)) throw Bad("invalid_record", "Enter a valid HTTPS meeting link.");
                tracked.Status = newStatus; tracked.InterviewDate = Str(item["interviewDate"]) is { Length: > 0 } idt ? idt : tracked.InterviewDate; tracked.MeetingLink = link.Length > 0 ? link : tracked.MeetingLink; tracked.UpdatedAtUtc = now;
            }
            var review = (item["training"] as JsonObject)?["review"] as JsonObject; var reviewStatus = Str(review?["status"]);
            if (reviewStatus.Length > 0 && reviewStatus != a.ReviewStatus)
            {
                if (a.Status != "Accepted" || a.SubmissionUrl is null || reviewStatus is not ("Completed" or "Changes requested")) throw Bad("invalid_transition", "A submitted accepted training project is required.", 409);
                if (a.ReviewStatus == "Completed") throw Bad("invalid_transition", "This training review is already complete.", 409);
                tracked.ReviewStatus = reviewStatus; tracked.ReviewedAtUtc = now;
            }
            var tr = item["training"] as JsonObject; var tasks = tr?["tasks"] as JsonObject;
            if (tasks is not null && (Str(tasks["plan"]) != a.PlanState || Str(tasks["build"]) != a.BuildState || Str(tasks["test"]) != a.TestState || Str(tasks["deliver"]) != a.DeliverState)) throw Bad("forbidden", "Only the student works on the training board.", 403);
        }

        // messages: a company writes only to students who applied to it
        foreach (var item in inMsgs.OfType<JsonObject>())
        {
            var email = Str(item["studentEmail"]).Trim().ToLowerInvariant(); var student = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Email == email, ct);
            var thread = snap.Threads.FirstOrDefault(t => t.ClientId == Str(item["id"]));
            var entries = (item["thread"] as JsonArray)?.OfType<JsonObject>().ToList() ?? [];
            var known = thread?.Messages.Count ?? 0; if (entries.Count <= known) continue;
            if (suspended) throw Bad("forbidden", "This company account is suspended by an administrator. Messaging candidates is disabled.", 403);
            if (student is null || !snap.Apps.Any(a => a.StudentUserId == student.UserId)) throw Bad("forbidden", "Choose an applicant before starting a conversation.", 403);
            var t = thread is null ? db.CompanyThreads.Add(new CompanyThread { ClientId = Str(item["id"]), CompanyUserId = actor.UserId, StudentUserId = student.UserId, StudentName = student.FullName, LastUpdatedUtc = now }).Entity : await db.CompanyThreads.FirstAsync(x => x.ThreadId == thread.ThreadId, ct);
            foreach (var m in entries.Skip(known))
            {
                var text = Str(m["text"]); if (Str(m["sender"]) != "company" || text.Trim().Length == 0 || text.Length > 3000) throw Bad("invalid_record", "Enter a message of up to 3000 characters.");
                t.Messages.Add(new CompanyMessage { Sender = "company", Text = text.Trim(), TimeUtc = now }); t.LastUpdatedUtc = now;
            }
        }
        await Task.CompletedTask;
    }

    private async Task ApplyStudent(Actor actor, Snap snap, JsonArray inApps, JsonArray inMsgs, Func<string, string, JsonObject?> prev, DateTime now, CancellationToken ct)
    {
        foreach (var item in inApps.OfType<JsonObject>())
        {
            var id = Str(item["id"]); var p = prev("applications", id);
            if (p is not null && JsonNode.DeepEquals(p, item)) continue;
            var a = snap.Apps.FirstOrDefault(x => x.ClientId == id);
            if (a is null)
            {
                var opp = await db.CompanyOpportunities.AsNoTracking().FirstOrDefaultAsync(o => o.ClientId == Str(item["opportunityId"]) && o.Status == "Active", ct) ?? throw Bad("conflict", "This opportunity is no longer open. Refresh the list.", 409);
                if (await SuspendedAsync(opp.CompanyUserId, ct)) throw Bad("conflict", "Applications to this company are paused while an administrator reviews it.", 409);
                var note = Str(item["coverNote"]); if (note.Trim().Length == 0 || note.Length > 3000) throw Bad("invalid_record", "Enter an application note of up to 3000 characters.");
                if (Str(item["studentEmail"]).ToLowerInvariant() != actor.Email || Str(item["status"]) != "Under Review" || !Regex.IsMatch(id, "^app-[A-Za-z0-9-]{8,60}$")) throw Bad("forbidden", "An application belongs to the signed-in student and starts as Under Review.", 403);
                if (await db.CompanyApplications.AnyAsync(x => x.StudentUserId == actor.UserId && x.OpportunityClientId == opp.ClientId, ct)) throw Bad("conflict", "You already applied to this opportunity. Check My applications.", 409);
                db.CompanyApplications.Add(new CompanyApplication { ClientId = id, OpportunityId = opp.OpportunityId, OpportunityClientId = opp.ClientId, OpportunityTitle = opp.Title, OpportunityDescription = opp.Description, CompanyUserId = opp.CompanyUserId, StudentUserId = actor.UserId, StudentName = actor.Name.Trim(), CoverNote = note.Trim(), Status = "Under Review", AppliedAtUtc = now });
                continue;
            }
            // existing own application: only the training project can change (when Accepted and not already completed)
            var tracked = await db.CompanyApplications.FirstAsync(x => x.ApplicationId == a.ApplicationId, ct);
            if (Str(item["status"]) != a.Status || Str(item["coverNote"]) != a.CoverNote) throw Bad("forbidden", "A student cannot change an application's decision.", 403);
            var tr = item["training"] as JsonObject ?? throw Bad("invalid_record", "Training data is required.");
            if (a.Status != "Accepted") throw Bad("conflict", "Training is available after the company accepts your application.", 409);
            if (a.ReviewStatus == "Completed") throw Bad("conflict", "The company already completed its review. Training is read-only.", 409);
            var tasks = tr["tasks"] as JsonObject ?? throw Bad("invalid_record", "Choose a valid task status.");
            var ids = new[] { "plan", "build", "test", "deliver" };
            if (!ids.All(k => TaskStates.Contains(Str(tasks[k])))) throw Bad("invalid_record", "Choose a valid task status.");
            tracked.PlanState = Str(tasks["plan"]); tracked.BuildState = Str(tasks["build"]); tracked.TestState = Str(tasks["test"]); tracked.DeliverState = Str(tasks["deliver"]);
            if (tr["submission"] is JsonObject sub)
            {
                var url = InternshipLedger.GithubUrl(Str(sub["url"])); var notes = Str(sub["notes"]);
                if (url is null || notes.Length > 3000 || !ids.All(k => Str(tasks[k]) == "Done")) throw Bad("invalid_record", "Complete the task board and enter a valid GitHub repository with notes up to 3000 characters.");
                if (url != a.SubmissionUrl || notes.Trim() != (a.SubmissionNotes ?? "")) { tracked.SubmissionUrl = url; tracked.SubmissionNotes = notes.Trim(); tracked.SubmittedAtUtc = now; tracked.ReviewStatus = null; tracked.ReviewedAtUtc = null; }
            }
            else if (a.SubmissionUrl is not null) throw Bad("forbidden", "A submission cannot be withdrawn.", 403);
        }
        foreach (var item in inMsgs.OfType<JsonObject>())
        {
            var thread = snap.Threads.FirstOrDefault(t => t.ClientId == Str(item["id"]));
            var entries = (item["thread"] as JsonArray)?.OfType<JsonObject>().ToList() ?? []; var known = thread?.Messages.Count ?? 0;
            if (entries.Count <= known) continue;
            if (thread is null) throw Bad("conflict", "No company conversation is available yet. Wait for a company message or invitation.", 409);
            var t = await db.CompanyThreads.FirstAsync(x => x.ThreadId == thread.ThreadId, ct);
            foreach (var m in entries.Skip(known)) { var text = Str(m["text"]); if (Str(m["sender"]) != "student" || text.Trim().Length == 0 || text.Length > 3000) throw Bad("invalid_record", "Enter a message of up to 3000 characters."); t.Messages.Add(new CompanyMessage { Sender = "student", Text = text.Trim(), TimeUtc = now }); t.LastUpdatedUtc = now; }
        }
        await Task.CompletedTask;
    }
}
