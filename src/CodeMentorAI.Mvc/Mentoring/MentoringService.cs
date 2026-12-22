using System.Globalization;
using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Mentoring;

/// <summary>
/// Student Tutor workflow on the server (the browser store is js/peer-mentoring-store.js; the JSON shape is unchanged).
/// The server is the authority: every actor receives a VIEW of the shared store limited to what they may see, and a changed record
/// is accepted only when it is a transition that actor may perform. Ownership always comes from the authenticated account.
///   Student: own application; public approved mentors (redacted) and their published sessions; own bookings (as learner or mentor).
///   Admin:   everything (applications, sessions, bookings, reviews) and may review applications, pause/release sessions, cancel bookings.
/// Records marked sample:true are demo data that lives only in the browser; the server refuses them and never counts them.
/// </summary>
public sealed class MentoringService(ApplicationDbContext db)
{
    private static ApiException Bad(string code, string message, int status = 400) => new(status, code, message);
    private static string Iso(DateTime d) => DateTime.SpecifyKind(d, DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    private static DateTime Now() { var n = DateTime.UtcNow; return new DateTime(n.Ticks - n.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc); }
    private static bool Text(string? s, int min, int max) => s is not null && s.Trim().Length >= min && s.Length <= max;
    private static string Str(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) ? s : "";
    private static int Int(JsonNode? n, int fallback = -1) => n is JsonValue v && v.TryGetValue<int>(out var i) ? i : fallback;
    private static string Url(string? value)
    {
        if (!Text(value, 8, 700) || !Uri.TryCreate(value!.Trim(), UriKind.Absolute, out var u) || u.Scheme != Uri.UriSchemeHttps || !string.IsNullOrEmpty(u.UserInfo) || !u.Host.Contains('.')) throw Bad("invalid_record", "Use a complete HTTPS link without embedded credentials.");
        return u.AbsoluteUri;
    }
    private static bool Active(string status) => status is "Requested" or "Confirmed";
    private static bool Overlaps(DateTime a, int ad, DateTime b, int bd) => a < b.AddMinutes(bd) && b < a.AddMinutes(ad);

    public sealed record Actor(int UserId, string Email, string Name, string Role)
    {
        public bool IsAdmin => Role == "admin";
        public static Actor From(User u) => new(u.UserId, u.Email.ToLowerInvariant(), u.FullName, AuthService.ApiRole(u.RoleCode));
    }

    // ---------------------------------------------------------------- the view each actor receives
    private sealed record Snapshot(List<MentorApplication> Apps, List<MentorSession> Sessions, List<MentorBooking> Bookings, List<MentorReview> Reviews, Dictionary<int, string> Emails);

    private async Task<Snapshot> LoadAsync(CancellationToken ct)
    {
        var apps = await db.MentorApplications.AsNoTracking().ToListAsync(ct);
        var sessions = await db.MentorSessions.AsNoTracking().Include(s => s.Slots).ToListAsync(ct);
        var bookings = await db.MentorBookings.AsNoTracking().ToListAsync(ct);
        var reviews = await db.MentorReviews.AsNoTracking().ToListAsync(ct);
        var ids = apps.Select(a => a.OwnerUserId).Concat(bookings.SelectMany(b => new[] { b.StudentUserId, b.MentorUserId })).Concat(sessions.Select(s => s.OwnerUserId)).Concat(reviews.Select(r => r.OwnerUserId)).Distinct().ToList();
        var emails = await db.Users.AsNoTracking().Where(u => ids.Contains(u.UserId)).ToDictionaryAsync(u => u.UserId, u => u.Email.ToLowerInvariant(), ct);
        return new Snapshot(apps, sessions, bookings, reviews, emails);
    }

    private static JsonObject AppJson(MentorApplication a, Snapshot s, bool redacted) => new()
    {
        ["id"] = a.ClientId, ["owner"] = s.Emails[a.OwnerUserId], ["name"] = a.Name, ["language"] = a.LanguageName,
        ["bio"] = redacted ? "Approved student tutor." + new string(' ', 20) + "(details are private)" : a.Bio, ["experience"] = redacted ? "(details are private)" + new string(' ', 20) : a.Experience, ["topics"] = redacted ? "(private)" : a.Topics,
        ["outline"] = redacted ? "(details are private)" + new string(' ', 20) : a.Outline, ["portfolio"] = redacted ? "https://hidden.invalid/" : a.PortfolioUrl, ["status"] = a.Status, ["feedback"] = redacted ? "" : a.Feedback,
        ["revision"] = a.Revision, ["createdAt"] = Iso(a.CreatedAtUtc), ["updatedAt"] = Iso(a.UpdatedAtUtc)
    };
    private static JsonObject SessionJson(MentorSession x, Snapshot s)
    {
        var o = new JsonObject
        {
            ["id"] = x.ClientId, ["owner"] = s.Emails[x.OwnerUserId], ["mentorName"] = x.MentorName, ["title"] = x.Title, ["language"] = x.LanguageName, ["description"] = x.Description, ["outcome"] = x.Outcome, ["requirements"] = x.Requirements,
            ["level"] = x.Level, ["duration"] = x.DurationMinutes, ["price"] = (double)x.Price, ["currency"] = "JOD",
            ["slots"] = new JsonArray(x.Slots.OrderBy(sl => sl.StartAtUtc).Select(sl => (JsonNode)new JsonObject { ["id"] = sl.ClientId, ["startAt"] = Iso(sl.StartAtUtc) }).ToArray()),
            ["status"] = x.Status, ["revision"] = x.Revision, ["createdAt"] = Iso(x.CreatedAtUtc), ["updatedAt"] = Iso(x.UpdatedAtUtc)
        };
        if (!string.IsNullOrEmpty(x.AdminHold)) o["adminHold"] = x.AdminHold;
        return o;
    }
    private static string Pseudonym(MentorBooking b) => "learner-" + Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes("mentoring:" + b.ClientId)))[..10] + "@hidden.invalid";
    private static JsonObject BookingJson(MentorBooking b, MentorSession session, Snapshot s, bool redacted) => new()
    {
        ["id"] = b.ClientId, ["revision"] = b.Revision, ["sessionId"] = session.ClientId, ["slotId"] = b.SlotClientId,
        ["student"] = redacted ? Pseudonym(b) : s.Emails[b.StudentUserId], ["studentName"] = redacted ? "Another learner" : b.StudentName, ["mentor"] = s.Emails[b.MentorUserId], ["mentorName"] = b.MentorName,
        ["title"] = b.Title, ["startAt"] = Iso(b.StartAtUtc), ["duration"] = b.DurationMinutes, ["price"] = (double)b.Price, ["currency"] = "JOD",
        ["notes"] = redacted ? "(private booking notes)" : b.Notes, ["status"] = b.Status, ["meetingUrl"] = redacted ? (b.Status is "Confirmed" or "Completed" ? "https://hidden.invalid/" : "") : b.MeetingUrl, ["reason"] = redacted ? "" : b.Reason,
        ["createdAt"] = Iso(b.CreatedAtUtc), ["updatedAt"] = Iso(b.UpdatedAtUtc)
    };
    private static JsonObject ReviewJson(MentorReview r, MentorBooking b, Snapshot s, bool redacted) => new()
    { ["id"] = r.ClientId, ["revision"] = r.Revision, ["bookingId"] = b.ClientId, ["owner"] = redacted ? Pseudonym(b) : s.Emails[r.OwnerUserId], ["rating"] = r.Rating, ["comment"] = r.Comment, ["createdAt"] = Iso(r.CreatedAtUtc) };

    public async Task<JsonObject> ViewAsync(Actor actor, CancellationToken ct) => BuildView(actor, await LoadAsync(ct));

    private static JsonObject BuildView(Actor actor, Snapshot s)
    {
        var approvedOwners = s.Apps.Where(a => a.Status == "Approved").Select(a => a.OwnerUserId).ToHashSet();
        var sessionById = s.Sessions.ToDictionary(x => x.SessionId);
        bool Public(MentorSession x) => x.Status == "Published" && approvedOwners.Contains(x.OwnerUserId);

        IEnumerable<MentorApplication> apps; IEnumerable<MentorSession> sessions; IEnumerable<MentorBooking> bookings;
        if (actor.IsAdmin) { apps = s.Apps; sessions = s.Sessions; bookings = s.Bookings; }
        else
        {
            var bookedSessionIds = s.Bookings.Where(b => b.StudentUserId == actor.UserId || b.MentorUserId == actor.UserId).Select(b => b.SessionId).ToHashSet();
            sessions = s.Sessions.Where(x => x.OwnerUserId == actor.UserId || Public(x) || bookedSessionIds.Contains(x.SessionId));
            var visibleSessionIds = sessions.Select(x => x.SessionId).ToHashSet();
            // other people's bookings are included only in redacted form, so the browser can still see which appointments are taken
            bookings = s.Bookings.Where(b => b.StudentUserId == actor.UserId || b.MentorUserId == actor.UserId || (visibleSessionIds.Contains(b.SessionId) && Public(sessionById[b.SessionId]) && (Active(b.Status) || b.Status == "Completed")));
            var needed = sessions.Select(x => x.OwnerUserId).Concat(new[] { actor.UserId }).ToHashSet();
            apps = s.Apps.Where(a => needed.Contains(a.OwnerUserId));
        }
        var bookingList = bookings.Where(b => sessionById.ContainsKey(b.SessionId)).ToList();
        var ownBookingIds = bookingList.Where(b => actor.IsAdmin || b.StudentUserId == actor.UserId || b.MentorUserId == actor.UserId).Select(b => b.BookingId).ToHashSet();
        var reviews = s.Reviews.Where(r => bookingList.Any(b => b.BookingId == r.BookingId)).ToList();
        var bookingById = s.Bookings.ToDictionary(b => b.BookingId);
        return new JsonObject
        {
            ["version"] = 1,
            ["applications"] = new JsonArray(apps.Select(a => (JsonNode)AppJson(a, s, !actor.IsAdmin && a.OwnerUserId != actor.UserId)).ToArray()),
            ["sessions"] = new JsonArray(sessions.Select(x => (JsonNode)SessionJson(x, s)).ToArray()),
            ["bookings"] = new JsonArray(bookingList.Select(b => (JsonNode)BookingJson(b, sessionById[b.SessionId], s, !ownBookingIds.Contains(b.BookingId))).ToArray()),
            ["reviews"] = new JsonArray(reviews.Select(r => (JsonNode)ReviewJson(r, bookingById[r.BookingId], s, !ownBookingIds.Contains(r.BookingId))).ToArray())
        };
    }

    // ---------------------------------------------------------------- applying a change
    /// <summary>Compares the browser's store with the actor's current view and applies only the allowed changes, in one transaction.</summary>
    public async Task ApplyAsync(Actor actor, JsonObject incoming, CancellationToken ct)
    {
        if (incoming["version"] is not JsonValue v || !v.TryGetValue<int>(out var ver) || ver != 1) throw Bad("invalid_record", "The mentoring store has an invalid shape.");
        JsonArray Arr(string n) => incoming[n] as JsonArray ?? throw Bad("invalid_record", "The mentoring store has an invalid shape.");
        var inApps = Arr("applications"); var inSessions = Arr("sessions"); var inBookings = Arr("bookings"); var inReviews = Arr("reviews");
        foreach (var item in inApps.Concat(inSessions).Concat(inBookings).Concat(inReviews)) if (item is JsonObject o && o["sample"] is not null) throw Bad("sample_not_stored", "Sample records stay in the browser and are never stored on the server.");

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        try
        {
            var snap = await LoadAsync(ct); var before = BuildView(actor, snap);
            JsonObject? Prev(string table, string id) => (before[table] as JsonArray)!.OfType<JsonObject>().FirstOrDefault(x => Str(x["id"]) == id);
            var now = Now();

            // 1. applications
            foreach (var item in inApps.OfType<JsonObject>())
            {
                var id = Str(item["id"]); var prev = Prev("applications", id);
                if (prev is not null && JsonNode.DeepEquals(prev, item)) continue;
                var db1 = snap.Apps.FirstOrDefault(a => a.ClientId == id);
                if (db1 is null) await CreateApplication(actor, item, snap, now, ct); else await ChangeApplication(actor, db1, item, now, ct);
            }
            await db.SaveChangesAsync(ct); db.ChangeTracker.Clear(); snap = await LoadAsync(ct);

            // 2. sessions (details, slots, visibility, admin hold)
            foreach (var item in inSessions.OfType<JsonObject>())
            {
                var id = Str(item["id"]); var prev = Prev("sessions", id);
                if (prev is not null && JsonNode.DeepEquals(prev, item)) continue;
                var s1 = snap.Sessions.FirstOrDefault(x => x.ClientId == id);
                if (s1 is null) await CreateSession(actor, item, snap, now, ct); else await ChangeSession(actor, s1, item, snap, now, ct);
            }
            await db.SaveChangesAsync(ct); db.ChangeTracker.Clear(); snap = await LoadAsync(ct);

            // 3. bookings
            foreach (var item in inBookings.OfType<JsonObject>())
            {
                var id = Str(item["id"]); var prev = Prev("bookings", id);
                if (prev is not null && JsonNode.DeepEquals(prev, item)) continue;
                var b1 = snap.Bookings.FirstOrDefault(x => x.ClientId == id);
                if (b1 is null) await CreateBooking(actor, item, snap, now, ct); else await ChangeBooking(actor, b1, item, snap, now, ct);
            }
            await db.SaveChangesAsync(ct); db.ChangeTracker.Clear(); snap = await LoadAsync(ct);

            // 4. reviews
            foreach (var item in inReviews.OfType<JsonObject>())
            {
                var id = Str(item["id"]); var prev = Prev("reviews", id);
                if (prev is not null && JsonNode.DeepEquals(prev, item)) continue;
                if (prev is not null) throw Bad("forbidden", "A review cannot be changed.", 403);
                await CreateReview(actor, item, snap, now, ct);
            }
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        }
        catch { await tx.RollbackAsync(CancellationToken.None); db.ChangeTracker.Clear(); throw; }
        finally { db.ChangeTracker.Clear(); }
    }

    private async Task<HashSet<string>> LanguageNamesAsync(CancellationToken ct) => (await db.Languages.AsNoTracking().Select(l => l.Name).ToListAsync(ct)).ToHashSet();

    // ---- applications: Pending -> Approved / Changes requested / Rejected (admin); Approved -> Changes requested (admin); owner resubmits after Changes requested / Rejected
    private async Task CreateApplication(Actor actor, JsonObject i, Snapshot snap, DateTime now, CancellationToken ct)
    {
        if (actor.IsAdmin) throw Bad("forbidden", "Administrators review applications; they do not create them.", 403);
        if (Str(i["owner"]).ToLowerInvariant() != actor.Email) throw Bad("forbidden", "An application belongs to the signed-in account.", 403);
        if (snap.Apps.Any(a => a.OwnerUserId == actor.UserId)) throw Bad("conflict", "You already have an application.", 409);
        if (Str(i["status"]) != "Pending" || Int(i["revision"]) != 1) throw Bad("invalid_record", "A new application starts as Pending.");
        var f = ValidateApplicationFields(i, await LanguageNamesAsync(ct));
        db.MentorApplications.Add(new MentorApplication { ClientId = Str(i["id"]), OwnerUserId = actor.UserId, Name = actor.Name.Trim(), LanguageName = f.Language, Bio = f.Bio, Experience = f.Experience, Topics = f.Topics, Outline = f.Outline, PortfolioUrl = f.Portfolio, Status = "Pending", Feedback = "", Revision = 1, CreatedAtUtc = now, UpdatedAtUtc = now });
    }
    private static (string Language, string Bio, string Experience, string Topics, string Outline, string Portfolio) ValidateApplicationFields(JsonObject i, HashSet<string> languages)
    {
        if (!Text(Str(i["bio"]), 40, 1000) || !Text(Str(i["experience"]), 40, 1500) || !Text(Str(i["topics"]), 5, 300) || !Text(Str(i["outline"]), 40, 1500) || !languages.Contains(Str(i["language"]))) throw Bad("invalid_record", "Complete your experience, teaching topics and sample lesson plan.");
        return (Str(i["language"]), Str(i["bio"]).Trim(), Str(i["experience"]).Trim(), Str(i["topics"]).Trim(), Str(i["outline"]).Trim(), Url(Str(i["portfolio"])));
    }
    private async Task ChangeApplication(Actor actor, MentorApplication a, JsonObject i, DateTime now, CancellationToken ct)
    {
        if (Int(i["revision"]) != a.Revision + 1) throw Bad("conflict", "This record changed. Refresh before trying again.", 409);
        var status = Str(i["status"]);
        if (a.OwnerUserId == actor.UserId && !actor.IsAdmin)
        {
            if (a.Status is not ("Changes requested" or "Rejected") || status != "Pending") throw Bad("forbidden", "Your application is already pending or approved.", 403);
            var f = ValidateApplicationFields(i, await LanguageNamesAsync(ct));
            a.LanguageName = f.Language; a.Bio = f.Bio; a.Experience = f.Experience; a.Topics = f.Topics; a.Outline = f.Outline; a.PortfolioUrl = f.Portfolio; a.Status = "Pending"; a.Feedback = ""; a.Revision++; a.UpdatedAtUtc = now;
        }
        else if (actor.IsAdmin)
        {
            var allowed = a.Status switch { "Pending" => new[] { "Approved", "Changes requested", "Rejected" }, "Approved" => ["Changes requested"], _ => Array.Empty<string>() };
            if (!allowed.Contains(status)) throw Bad("invalid_transition", "That review action is not available.", 409);
            if (!Text(Str(i["feedback"]), 10, 1000)) throw Bad("invalid_record", "Add a review note explaining the decision (10-1000 characters).");
            a.Status = status; a.Feedback = Str(i["feedback"]).Trim(); a.Revision++; a.UpdatedAtUtc = now;
        }
        else throw Bad("forbidden", "Only the owner or an administrator can change this application.", 403);
        db.MentorApplications.Update(a);
    }

    // ---- sessions
    private static bool IsApproved(Snapshot s, int userId) => s.Apps.Any(a => a.OwnerUserId == userId && a.Status == "Approved");
    private async Task CreateSession(Actor actor, JsonObject i, Snapshot snap, DateTime now, CancellationToken ct)
    {
        if (actor.IsAdmin) throw Bad("forbidden", "Only an approved Student Tutor creates sessions.", 403);
        if (Str(i["owner"]).ToLowerInvariant() != actor.Email) throw Bad("forbidden", "A session belongs to the signed-in account.", 403);
        var approval = snap.Apps.FirstOrDefault(a => a.OwnerUserId == actor.UserId && a.Status == "Approved") ?? throw Bad("forbidden", "Your teaching application must be approved before creating sessions.", 403);
        if (Str(i["language"]) != approval.LanguageName) throw Bad("invalid_record", "Sessions must use the language covered by your reviewed application.");
        if (Str(i["status"]) != "Draft" || Int(i["revision"]) != 1 || (i["slots"] as JsonArray)?.Count != 0) throw Bad("invalid_record", "A new session starts as an empty Draft.");
        var d = SessionFields(i, await LanguageNamesAsync(ct));
        db.MentorSessions.Add(new MentorSession { ClientId = Str(i["id"]), OwnerUserId = actor.UserId, MentorName = actor.Name.Trim(), Title = d.Title, LanguageName = d.Language, Description = d.Description, Outcome = d.Outcome, Requirements = d.Requirements, Level = d.Level, DurationMinutes = d.Duration, Price = d.Price, Status = "Draft", Revision = 1, CreatedAtUtc = now, UpdatedAtUtc = now });
    }
    private static (string Title, string Language, string Description, string Outcome, string Requirements, string Level, int Duration, decimal Price) SessionFields(JsonObject i, HashSet<string> languages)
    {
        var duration = Int(i["duration"]); var price = i["price"] is JsonValue pv && pv.TryGetValue<double>(out var p) ? p : -1;
        if (!Text(Str(i["title"]), 5, 100) || !Text(Str(i["description"]), 30, 1500) || !Text(Str(i["outcome"]), 15, 500) || !Text(Str(i["requirements"]), 5, 500) || Str(i["level"]) is not ("Beginner" or "Intermediate") || duration is not (30 or 45 or 60) || price < 0 || price > 250 || !languages.Contains(Str(i["language"])))
            throw Bad("invalid_record", "Check the session details, duration and price (0-250 JOD).");
        return (Str(i["title"]).Trim(), Str(i["language"]), Str(i["description"]).Trim(), Str(i["outcome"]).Trim(), Str(i["requirements"]).Trim(), Str(i["level"]), duration, (decimal)price);
    }
    private async Task ChangeSession(Actor actor, MentorSession s, JsonObject i, Snapshot snap, DateTime now, CancellationToken ct)
    {
        if (Int(i["revision"]) != s.Revision + 1) throw Bad("conflict", "This record changed. Refresh before trying again.", 409);
        var slotsIn = (i["slots"] as JsonArray)?.OfType<JsonObject>().Select(x => (Id: Str(x["id"]), StartAt: Str(x["startAt"]))).ToList() ?? throw Bad("invalid_record", "A session needs its appointment list.");
        var slotsDb = s.Slots.Select(x => (Id: x.ClientId, StartAt: Iso(x.StartAtUtc))).ToList();
        bool slotsChanged = !slotsIn.OrderBy(x => x.Id).SequenceEqual(slotsDb.OrderBy(x => x.Id));
        var newStatus = Str(i["status"]); var newHold = Str(i["adminHold"]);
        if (actor.IsAdmin)
        {
            // pause (Published -> Draft with a reason) or release a hold; nothing else
            if (slotsChanged || DetailsChanged(s, i)) throw Bad("forbidden", "Administrators can pause or release a session, not edit it.", 403);
            if (newStatus == "Draft" && s.Status == "Published" && Text(newHold, 5, 500)) { s.Status = "Draft"; s.AdminHold = newHold.Trim(); }
            else if (!string.IsNullOrEmpty(s.AdminHold) && newStatus == s.Status && string.IsNullOrEmpty(newHold)) s.AdminHold = null;
            else throw Bad("invalid_transition", "Choose a published session and explain why it is paused (5-500 characters), or release an existing hold.", 409);
        }
        else
        {
            if (s.OwnerUserId != actor.UserId) throw Bad("forbidden", "Only the session owner can change it.", 403);
            if (!string.Equals(newHold, s.AdminHold ?? "", StringComparison.Ordinal)) throw Bad("forbidden", "An administrator hold can only be changed by an administrator.", 403);
            var approved = IsApproved(snap, actor.UserId); var bookings = snap.Bookings.Where(b => b.SessionId == s.SessionId).ToList();
            if (slotsChanged)
            {
                if (!approved) throw Bad("forbidden", "Only an approved owner can change appointments.", 403);
                var added = slotsIn.Where(x => slotsDb.All(y => y.Id != x.Id)).ToList(); var removed = slotsDb.Where(y => slotsIn.All(x => x.Id != y.Id)).ToList();
                if (slotsIn.Count != slotsIn.Select(x => x.Id).Distinct().Count()) throw Bad("invalid_record", "Appointment ids must be unique.");
                if (slotsIn.Where(x => slotsDb.Any(y => y.Id == x.Id && y.StartAt != x.StartAt)).Any()) throw Bad("invalid_record", "An existing appointment cannot be moved.");
                foreach (var r in removed) if (bookings.Any(b => b.SlotClientId == r.Id && Active(b.Status))) throw Bad("conflict", "Cancel the active booking before removing its appointment.", 409);
                foreach (var add in added)
                {
                    if (!DateTime.TryParse(add.StartAt, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var at) || at < now.AddMinutes(15)) throw Bad("invalid_record", "Choose an appointment at least 15 minutes in the future.");
                    var mine = snap.Sessions.Where(x => x.OwnerUserId == actor.UserId).SelectMany(x => x.Slots.Select(sl => (Start: sl.StartAtUtc, Dur: x.DurationMinutes))).Concat(added.Where(o => o != add).Select(o => (Start: DateTime.Parse(o.StartAt, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal), Dur: s.DurationMinutes)));
                    if (mine.Any(m => Overlaps(at, s.DurationMinutes, m.Start, m.Dur))) throw Bad("conflict", "This appointment overlaps another appointment you offer.", 409);
                    if (snap.Bookings.Any(b => Active(b.Status) && (b.StudentUserId == actor.UserId || b.MentorUserId == actor.UserId) && Overlaps(at, s.DurationMinutes, b.StartAtUtc, b.DurationMinutes))) throw Bad("conflict", "This time conflicts with one of your bookings.", 409);
                    db.MentorSlots.Add(new MentorSlot { ClientId = add.Id, SessionId = s.SessionId, StartAtUtc = DateTime.SpecifyKind(at, DateTimeKind.Utc) });
                }
                foreach (var r in removed) db.MentorSlots.RemoveRange(s.Slots.Where(x => x.ClientId == r.Id));
            }
            else if (newStatus != s.Status)
            {
                if (newStatus == "Published")
                {
                    if (!string.IsNullOrEmpty(s.AdminHold)) throw Bad("forbidden", "An administrator paused this session: " + s.AdminHold, 403);
                    if (!approved || !s.Slots.Any(x => x.StartAtUtc > now)) throw Bad("invalid_transition", "Approval and at least one future appointment are required before publishing.", 409);
                    s.Status = "Published";
                }
                else if (newStatus == "Draft") s.Status = "Draft";
                else throw Bad("invalid_record", "Unknown session status.");
            }
            else
            {
                if (!approved) throw Bad("forbidden", "Only an approved owner can edit sessions.", 403);
                if (s.Status != "Draft") throw Bad("invalid_transition", "Pause the session before editing its details.", 409);
                var d = SessionFields(i, await LanguageNamesAsync(ct));
                if (Str(i["language"]) != snap.Apps.First(a => a.OwnerUserId == actor.UserId && a.Status == "Approved").LanguageName) throw Bad("invalid_record", "Sessions must use the language covered by your reviewed application.");
                if (d.Duration != s.DurationMinutes && (bookings.Any(b => Active(b.Status)) || s.Slots.Count > 0)) throw Bad("conflict", "Duration cannot change while the session has active bookings or appointments.", 409);
                s.Title = d.Title; s.LanguageName = d.Language; s.Description = d.Description; s.Outcome = d.Outcome; s.Requirements = d.Requirements; s.Level = d.Level; s.DurationMinutes = d.Duration; s.Price = d.Price;
            }
        }
        s.Revision++; s.UpdatedAtUtc = now; db.Entry(s).State = EntityState.Modified; db.Entry(s).Collection(x => x.Slots).IsModified = false;
        await Task.CompletedTask;
    }
    private static bool DetailsChanged(MentorSession s, JsonObject i) =>
        Str(i["title"]) != s.Title || Str(i["description"]) != s.Description || Str(i["outcome"]) != s.Outcome || Str(i["requirements"]) != s.Requirements || Str(i["level"]) != s.Level || Str(i["language"]) != s.LanguageName || Int(i["duration"]) != s.DurationMinutes || (i["price"] is JsonValue pv && pv.TryGetValue<double>(out var p) ? p : -1) != (double)s.Price;

    // ---- bookings: Requested -> Confirmed / Declined (mentor); Confirmed -> Completed after the end; Requested/Confirmed(future) -> Cancelled (either party, or an admin)
    private async Task CreateBooking(Actor actor, JsonObject i, Snapshot snap, DateTime now, CancellationToken ct)
    {
        if (actor.IsAdmin) throw Bad("forbidden", "Administrators do not book sessions.", 403);
        if (Str(i["student"]).ToLowerInvariant() != actor.Email) throw Bad("forbidden", "A booking belongs to the signed-in learner.", 403);
        var session = snap.Sessions.FirstOrDefault(x => x.ClientId == Str(i["sessionId"])) ?? throw Bad("not_found", "Session was not found. Refresh this page.", 404);
        if (session.OwnerUserId == actor.UserId) throw Bad("invalid_record", "You cannot book your own session.");
        if (session.Status != "Published" || !IsApproved(snap, session.OwnerUserId)) throw Bad("conflict", "This session is no longer available for booking.", 409);
        var slot = session.Slots.FirstOrDefault(x => x.ClientId == Str(i["slotId"])) ?? throw Bad("not_found", "Appointment was not found. Refresh this page.", 404);
        if (slot.StartAtUtc <= now) throw Bad("conflict", "This appointment has passed. Choose a future time.", 409);
        if (!Text(Str(i["notes"]), 15, 1000)) throw Bad("invalid_record", "Describe what you need help with (15-1000 characters).");
        if (Str(i["status"]) != "Requested" || Int(i["revision"]) != 1) throw Bad("invalid_record", "A new booking starts as Requested.");
        if (snap.Bookings.Any(b => Active(b.Status) && (b.SlotClientId == slot.ClientId || ((b.StudentUserId == actor.UserId || b.MentorUserId == actor.UserId) && Overlaps(slot.StartAtUtc, session.DurationMinutes, b.StartAtUtc, b.DurationMinutes)))))
            throw Bad("conflict", "The appointment is reserved or conflicts with another booking. Choose another time.", 409);
        // the time, duration and price are the session's own, whatever the browser sent
        if (Str(i["startAt"]) != Iso(slot.StartAtUtc) || Int(i["duration"]) != session.DurationMinutes || !(i["price"] is JsonValue pv && pv.TryGetValue<double>(out var price) && (decimal)price == session.Price)) throw Bad("invalid_record", "The booking does not match the session's time, duration and price.");
        db.MentorBookings.Add(new MentorBooking { ClientId = Str(i["id"]), SessionId = session.SessionId, SlotClientId = slot.ClientId, StudentUserId = actor.UserId, MentorUserId = session.OwnerUserId, StudentName = actor.Name.Trim(), MentorName = session.MentorName, Title = session.Title, StartAtUtc = slot.StartAtUtc, DurationMinutes = session.DurationMinutes, Price = session.Price, Notes = Str(i["notes"]).Trim(), Status = "Requested", MeetingUrl = "", Reason = "", Revision = 1, CreatedAtUtc = now, UpdatedAtUtc = now });
        await Task.CompletedTask;
    }
    private async Task ChangeBooking(Actor actor, MentorBooking b, JsonObject i, Snapshot snap, DateTime now, CancellationToken ct)
    {
        if (Int(i["revision"]) != b.Revision + 1) throw Bad("conflict", "This record changed. Refresh before trying again.", 409);
        var status = Str(i["status"]); bool mentor = b.MentorUserId == actor.UserId, learner = b.StudentUserId == actor.UserId;
        if (!actor.IsAdmin && !mentor && !learner) throw Bad("forbidden", "This booking belongs to another account.", 403);
        var duration = b.DurationMinutes;
        switch (status)
        {
            case "Confirmed":
                if (!mentor || b.Status != "Requested" || !IsApproved(snap, actor.UserId) || b.StartAtUtc <= now) throw Bad("forbidden", "Only the approved mentor can confirm a future requested booking.", 403);
                b.MeetingUrl = Url(Str(i["meetingUrl"])); break;
            case "Declined":
                if (!mentor || b.Status != "Requested") throw Bad("forbidden", "Only the mentor can decline a requested booking.", 403);
                if (!Text(Str(i["reason"]), 5, 500)) throw Bad("invalid_record", "Add a short explanation for declining."); b.Reason = Str(i["reason"]).Trim(); break;
            case "Cancelled":
                if (!Active(b.Status) || (b.Status == "Confirmed" && b.StartAtUtc <= now)) throw Bad("invalid_transition", "Only requested appointments or future confirmed bookings can be cancelled.", 409);
                if (actor.IsAdmin) { if (!Text(Str(i["reason"]).StartsWith("Administrator: ") ? Str(i["reason"])["Administrator: ".Length..] : "", 5, 500)) throw Bad("invalid_record", "Explain the cancellation (5-500 characters)."); b.Reason = Str(i["reason"]).Trim(); }
                else { if (!Text(Str(i["reason"]), 5, 500)) throw Bad("invalid_record", "Add a short cancellation reason."); b.Reason = Str(i["reason"]).Trim(); }
                b.MeetingUrl = ""; break;
            case "Completed":
                if (actor.IsAdmin || b.Status != "Confirmed" || now < b.StartAtUtc.AddMinutes(duration)) throw Bad("invalid_transition", "A confirmed session can be completed only after its scheduled end.", 409); break;
            default: throw Bad("invalid_transition", "That booking action is not available.", 409);
        }
        b.Status = status; b.UpdatedAtUtc = now; b.Revision++; db.MentorBookings.Update(b);
        await Task.CompletedTask;
    }

    // ---- reviews: only the learner of a completed booking, once
    private async Task CreateReview(Actor actor, JsonObject i, Snapshot snap, DateTime now, CancellationToken ct)
    {
        var booking = snap.Bookings.FirstOrDefault(b => b.ClientId == Str(i["bookingId"])) ?? throw Bad("not_found", "Booking was not found. Refresh this page.", 404);
        if (booking.StudentUserId != actor.UserId || booking.Status != "Completed") throw Bad("forbidden", "Only the learner can review their completed session.", 403);
        if (snap.Reviews.Any(r => r.BookingId == booking.BookingId)) throw Bad("conflict", "This session has already been reviewed.", 409);
        var rating = Int(i["rating"]); var comment = Str(i["comment"]);
        if (rating is < 1 or > 5 || comment.Length > 1000 || Str(i["owner"]).ToLowerInvariant() != actor.Email) throw Bad("invalid_record", "Choose a rating from 1 to 5 and keep feedback under 1000 characters.");
        db.MentorReviews.Add(new MentorReview { ClientId = Str(i["id"]), BookingId = booking.BookingId, OwnerUserId = actor.UserId, Rating = rating, Comment = comment.Trim(), Revision = 1, CreatedAtUtc = now });
        await Task.CompletedTask;
    }
}
