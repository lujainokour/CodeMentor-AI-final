using System.Globalization;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Teaching;

/// <summary>
/// Administrator-managed platform sessions on the server (store: js/admin-sessions-store.js, JSON shape unchanged).
/// Admin: creates/pauses/removes sessions, edits the weekly schedule, handles booking requests (Pending -> Confirmed / Declined, Confirmed -> Completed / Declined)
///        and keeps progress notes on students. Student: requests a booking for an Active session slot and may cancel their own Pending/Confirmed booking.
/// Every other change is refused. Sample records never reach this store. The student list is derived from real bookings.
/// </summary>
public sealed class PlatformService(ApplicationDbContext db)
{
    private static ApiException Bad(string code, string message, int status = 400) => new(status, code, message);
    private static string Iso(DateTime d) => DateTime.SpecifyKind(d, DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    private static DateTime Now() { var n = DateTime.UtcNow; return new DateTime(n.Ticks - n.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc); }
    private static string Str(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) ? s : "";
    private static double Num(JsonNode? n, double fb = double.NaN) => n is JsonValue v && v.TryGetValue<double>(out var d) ? d : fb;
    private static readonly string[] Days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    private const string DefaultAvailability = """{"Sunday":{"active":true,"slots":["10:00 AM - 11:30 AM","02:00 PM - 03:30 PM","05:00 PM - 06:30 PM"]},"Monday":{"active":true,"slots":["11:00 AM - 12:30 PM","04:00 PM - 05:30 PM"]},"Tuesday":{"active":true,"slots":["10:00 AM - 11:30 AM","02:00 PM - 03:30 PM","06:00 PM - 07:30 PM"]},"Wednesday":{"active":true,"slots":["01:00 PM - 02:30 PM","04:00 PM - 05:30 PM"]},"Thursday":{"active":true,"slots":["10:00 AM - 11:30 AM","03:00 PM - 04:30 PM"]},"Friday":{"active":false,"slots":[]},"Saturday":{"active":false,"slots":[]}}""";
    public sealed record Actor(int UserId, string Email, string Name, string Role) { public bool IsAdmin => Role == "admin"; public static Actor From(User u) => new(u.UserId, u.Email.ToLowerInvariant(), u.FullName, AuthService.ApiRole(u.RoleCode)); }

    private static int? Minutes(string text)
    {
        var m = Regex.Match(text.Trim(), @"^(\d{1,2}):(\d{2})\s*(AM|PM)$", RegexOptions.IgnoreCase);
        if (!m.Success || int.Parse(m.Groups[1].Value) is < 1 or > 12 || int.Parse(m.Groups[2].Value) > 59) return null;
        return (int.Parse(m.Groups[1].Value) % 12 + (m.Groups[3].Value.ToUpperInvariant() == "PM" ? 12 : 0)) * 60 + int.Parse(m.Groups[2].Value);
    }
    private static (int Start, int End)? Range(string text) { var p = Regex.Split(text.Trim(), @"\s*[-–]\s*"); if (p.Length != 2 || Minutes(p[0]) is not { } s || Minutes(p[1]) is not { } e) return null; return (s, e); }

    private sealed record Snap(List<PlatformSession> Sessions, PlatformSchedule? Schedule, List<PlatformBooking> Bookings, List<PlatformStudentNote> Notes, Dictionary<int, string> Emails);
    private async Task<Snap> LoadAsync(CancellationToken ct)
    {
        var bookings = await db.PlatformBookings.AsNoTracking().ToListAsync(ct); var notes = await db.PlatformStudentNotes.AsNoTracking().OrderByDescending(n => n.NoteId).ToListAsync(ct);
        var ids = bookings.Select(b => b.StudentUserId).Concat(notes.Select(n => n.StudentUserId)).Distinct().ToList();
        return new Snap(await db.PlatformSessions.AsNoTracking().OrderByDescending(s => s.SessionId).ToListAsync(ct), await db.PlatformSchedules.AsNoTracking().FirstOrDefaultAsync(ct), bookings, notes, await db.Users.AsNoTracking().Where(u => ids.Contains(u.UserId)).ToDictionaryAsync(u => u.UserId, u => u.Email.ToLowerInvariant(), ct));
    }
    private static JsonObject ScheduleJson(PlatformSchedule? s) => new() { ["defaultRate"] = (double)(s?.DefaultRate ?? 25m), ["instantBooking"] = false, ["meetingPlatform"] = s?.MeetingPlatform ?? "Google Meet", ["availability"] = JsonNode.Parse(s?.AvailabilityJson ?? DefaultAvailability) };
    private static string Initials(string name) => string.Concat(name.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries).Take(2).Select(p => char.ToUpperInvariant(p[0])));

    public async Task<JsonObject> ViewAsync(Actor actor, CancellationToken ct) => Build(actor, await LoadAsync(ct));
    private static JsonObject Build(Actor actor, Snap s)
    {
        var enrolled = new Dictionary<int, int>();
        foreach (var g in s.Bookings.Where(b => b.Status is "Completed")) enrolled[g.StudentUserId] = enrolled.GetValueOrDefault(g.StudentUserId) + 1;
        var sessions = s.Sessions.Select(x => (JsonNode)new JsonObject { ["id"] = x.ClientId, ["title"] = x.Title, ["subject"] = x.Subject, ["level"] = x.Level, ["duration"] = x.DurationMinutes, ["type"] = x.SessionType, ["price"] = (double)x.Price, ["description"] = x.Description, ["status"] = x.Status, ["enrolledCount"] = s.Bookings.Where(b => b.SessionId == x.SessionId && b.Status is "Confirmed" or "Completed").Select(b => b.StudentUserId).Distinct().Count(), ["createdAt"] = Iso(x.CreatedAtUtc) });
        if (!actor.IsAdmin) sessions = s.Sessions.Where(x => x.Status == "Active").Select(x => (JsonNode)new JsonObject { ["id"] = x.ClientId, ["title"] = x.Title, ["subject"] = x.Subject, ["level"] = x.Level, ["duration"] = x.DurationMinutes, ["type"] = x.SessionType, ["price"] = (double)x.Price, ["description"] = x.Description, ["status"] = x.Status, ["enrolledCount"] = 0, ["createdAt"] = Iso(x.CreatedAtUtc) });
        var sessionClient = s.Sessions.ToDictionary(x => x.SessionId, x => x.ClientId);
        JsonObject Booking(PlatformBooking b, bool full) => new()
        {
            ["id"] = b.ClientId, ["sessionId"] = sessionClient.GetValueOrDefault(b.SessionId, ""), ["studentName"] = full ? b.StudentName : "Another learner", ["studentEmail"] = full ? s.Emails[b.StudentUserId] : "learner-" + b.BookingId + "@hidden.invalid",
            ["studentInitials"] = full ? Initials(b.StudentName) : "AL", ["sessionTitle"] = b.SessionTitle, ["requestedDate"] = b.RequestedDate, ["requestedTime"] = b.RequestedTime, ["startsAt"] = Iso(b.StartsAtUtc), ["duration"] = b.DurationMinutes,
            ["price"] = (double)b.Price, ["currency"] = "JOD", ["notes"] = full ? b.Notes : "", ["status"] = b.Status, ["linkedStudent"] = true, ["meetingUrl"] = full ? b.MeetingUrl : "", ["reason"] = full ? b.Reason : "", ["createdAt"] = Iso(b.CreatedAtUtc), ["updatedAt"] = Iso(b.UpdatedAtUtc)
        };
        var bookings = actor.IsAdmin ? s.Bookings.Select(b => (JsonNode)Booking(b, true)) : s.Bookings.Where(b => b.Status is "Pending" or "Confirmed" or "Completed" || b.StudentUserId == actor.UserId).Select(b => (JsonNode)Booking(b, b.StudentUserId == actor.UserId));
        var students = new JsonArray();
        if (actor.IsAdmin)
            foreach (var g in s.Bookings.Where(b => b.Status is "Confirmed" or "Completed").GroupBy(b => b.StudentUserId))
            {
                var last = g.OrderByDescending(b => b.BookingId).First(); var done = g.Where(b => b.Status == "Completed").OrderByDescending(b => b.StartsAtUtc).FirstOrDefault();
                var o = new JsonObject { ["id"] = "student-" + g.Key, ["name"] = last.StudentName, ["email"] = s.Emails[g.Key], ["initials"] = Initials(last.StudentName), ["enrolledCourse"] = last.SessionTitle, ["status"] = "Active", ["sessionsCompleted"] = enrolled.GetValueOrDefault(g.Key), ["progressNotes"] = new JsonArray(s.Notes.Where(n => n.StudentUserId == g.Key).Select(n => (JsonNode)new JsonObject { ["date"] = n.NoteDate, ["text"] = n.Text }).ToArray()), ["linkedStudent"] = true };
                if (done is not null) o["lastSessionDate"] = Iso(done.UpdatedAtUtc)[..10];
                students.Add(o);
            }
        return new JsonObject
        {
            ["profile"] = new JsonObject { ["name"] = "CodeMentor Learning Team", ["email"] = "team@codementor.invalid", ["hourlyRate"] = (double)(s.Schedule?.DefaultRate ?? 25m), ["currency"] = "JOD" },
            ["sessions"] = new JsonArray(sessions.ToArray()), ["schedule"] = ScheduleJson(s.Schedule), ["bookings"] = new JsonArray(bookings.ToArray()), ["students"] = students
        };
    }

    // ------------------------------------------------------------------ apply
    public async Task ApplyAsync(Actor actor, JsonObject incoming, CancellationToken ct)
    {
        if (incoming["sessions"] is not JsonArray inSessions || incoming["bookings"] is not JsonArray inBookings || incoming["students"] is not JsonArray inStudents || incoming["schedule"] is not JsonObject inSchedule) throw Bad("invalid_record", "The platform store has an invalid shape.");
        foreach (var n in inSessions.Concat(inBookings)) if (n is JsonObject o && o["sample"] is not null) throw Bad("sample_not_stored", "Sample records stay in the browser and are never stored on the server.");
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        try
        {
            var snap = await LoadAsync(ct); var before = Build(actor, snap); var now = Now();
            JsonObject? Prev(string t, string id) => (before[t] as JsonArray)!.OfType<JsonObject>().FirstOrDefault(x => Str(x["id"]) == id);

            // schedule (admin only)
            if (!JsonNode.DeepEquals(before["schedule"], inSchedule))
            {
                if (!actor.IsAdmin) throw Bad("forbidden", "Only an administrator edits the schedule.", 403);
                var rate = Num(inSchedule["defaultRate"]); if (!double.IsFinite(rate) || rate < 0) throw Bad("invalid_record", "Enter a non-negative hourly rate.");
                var platform = Str(inSchedule["meetingPlatform"]); if (platform is not ("Google Meet" or "Zoom" or "Microsoft Teams") || inSchedule["availability"] is not JsonObject av) throw Bad("invalid_record", "Choose a meeting platform and weekly availability.");
                foreach (var (_, day) in av)
                {
                    if (day is not JsonObject d || d["active"] is not JsonValue || d["slots"] is not JsonArray slots) throw Bad("invalid_record", "Check the weekly availability.");
                    var ranges = slots.Select(x => Range(Str(x)) ?? throw Bad("invalid_record", "Use time ranges such as 03:00 PM - 04:30 PM.")).OrderBy(r => r.Start).ToList();
                    if (ranges.Any(r => r.End <= r.Start)) throw Bad("invalid_record", "An appointment must end after its start.");
                    for (var i = 1; i < ranges.Count; i++) if (ranges[i].Start < ranges[i - 1].End) throw Bad("invalid_record", "Weekly time windows cannot overlap.");
                }
                var row = await db.PlatformSchedules.FirstOrDefaultAsync(ct) ?? db.PlatformSchedules.Add(new PlatformSchedule { DefaultRate = 25, MeetingPlatform = "Google Meet", AvailabilityJson = DefaultAvailability, UpdatedAtUtc = now }).Entity;
                row.DefaultRate = (decimal)rate; row.MeetingPlatform = platform; row.AvailabilityJson = av.ToJsonString(); row.UpdatedAtUtc = now;
            }

            // sessions
            foreach (var item in inSessions.OfType<JsonObject>())
            {
                var id = Str(item["id"]); var prev = Prev("sessions", id);
                if (prev is not null && JsonNode.DeepEquals(prev, item)) continue;
                if (!actor.IsAdmin) throw Bad("forbidden", "Only an administrator manages platform sessions.", 403);
                var existing = snap.Sessions.FirstOrDefault(x => x.ClientId == id);
                if (existing is null)
                {
                    var price = Num(item["price"]); var duration = Num(item["duration"]);
                    if (!Regex.IsMatch(id, "^sess-[A-Za-z0-9-]{8,60}$") || Str(item["title"]).Trim().Length == 0 || Str(item["description"]).Trim().Length == 0 || !double.IsFinite(price) || price < 0 || !double.IsInteger(duration) || duration < 1 || Str(item["status"]) != "Active") throw Bad("invalid_record", "Enter a title, description, non-negative price and valid duration.");
                    db.PlatformSessions.Add(new PlatformSession { ClientId = id, Title = Str(item["title"]).Trim(), Subject = Str(item["subject"]), Level = Str(item["level"]) is { Length: > 0 } l ? l : "Intermediate", DurationMinutes = (int)duration, SessionType = Str(item["type"]) is { Length: > 0 } t ? t : "1-on-1 Mentoring", Price = (decimal)price, Description = Str(item["description"]).Trim(), Status = "Active", CreatedAtUtc = now });
                }
                else
                {
                    var st = Str(item["status"]); if (st is not ("Active" or "Paused")) throw Bad("invalid_record", "Only session visibility can be changed here.");
                    var tracked = await db.PlatformSessions.FirstAsync(x => x.SessionId == existing.SessionId, ct);
                    if (Str(item["title"]) != existing.Title || Num(item["price"]) != (double)existing.Price || Str(item["description"]) != existing.Description) throw Bad("invalid_record", "Only session visibility can be changed here.");
                    tracked.Status = st;
                }
            }
            if (actor.IsAdmin)   // removal: allowed only when no Pending/Confirmed booking depends on the session
                foreach (var gone in snap.Sessions.Where(x => inSessions.OfType<JsonObject>().All(i => Str(i["id"]) != x.ClientId)))
                {
                    if (snap.Bookings.Any(b => b.SessionId == gone.SessionId && b.Status is "Pending" or "Confirmed")) throw Bad("conflict", "Resolve this session's active bookings before removing it.", 409);
                    if (snap.Bookings.Any(b => b.SessionId == gone.SessionId)) { var t = await db.PlatformSessions.FirstAsync(x => x.SessionId == gone.SessionId, ct); t.Status = "Paused"; }   // history is kept: a session with bookings is paused, not erased
                    else db.PlatformSessions.Remove(await db.PlatformSessions.FirstAsync(x => x.SessionId == gone.SessionId, ct));
                }
            await db.SaveChangesAsync(ct); db.ChangeTracker.Clear(); snap = await LoadAsync(ct);

            // bookings
            foreach (var item in inBookings.OfType<JsonObject>())
            {
                var id = Str(item["id"]); var prev = Prev("bookings", id);
                if (prev is not null && JsonNode.DeepEquals(prev, item)) continue;
                var b = snap.Bookings.FirstOrDefault(x => x.ClientId == id);
                if (b is null) await CreateBooking(actor, item, snap, now, ct); else await ChangeBooking(actor, b, item, now, ct);
            }

            // admin progress notes (a new note is a progressNotes entry the database does not hold)
            foreach (var st in inStudents.OfType<JsonObject>())
            {
                var sid = Str(st["id"]); if (!sid.StartsWith("student-") || !int.TryParse(sid["student-".Length..], out var studentId)) continue;
                var notes = (st["progressNotes"] as JsonArray)?.OfType<JsonObject>().ToList() ?? [];
                var known = snap.Notes.Where(n => n.StudentUserId == studentId).Select(n => (n.NoteDate, n.Text)).ToList();
                foreach (var n in notes.Where(n => !known.Contains((Str(n["date"]), Str(n["text"])))))
                {
                    if (!actor.IsAdmin) throw Bad("forbidden", "Only an administrator adds student notes.", 403);
                    if (!snap.Bookings.Any(b => b.StudentUserId == studentId && b.Status is "Confirmed" or "Completed")) throw Bad("not_found", "This student has no confirmed booking.", 404);
                    var text = Str(n["text"]); if (text.Trim().Length == 0 || text.Length > 3000) throw Bad("invalid_record", "Enter a progress note of 1-3000 characters.");
                    db.PlatformStudentNotes.Add(new PlatformStudentNote { StudentUserId = studentId, NoteDate = now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), Text = text.Trim(), AuthorUserId = actor.UserId });
                }
            }
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        }
        catch { await tx.RollbackAsync(CancellationToken.None); throw; }
        finally { db.ChangeTracker.Clear(); }
    }

    private async Task CreateBooking(Actor actor, JsonObject i, Snap snap, DateTime now, CancellationToken ct)
    {
        if (actor.IsAdmin) throw Bad("forbidden", "Administrators do not request bookings.", 403);
        if (Str(i["studentEmail"]).ToLowerInvariant() != actor.Email) throw Bad("forbidden", "A booking belongs to the signed-in learner.", 403);
        var session = snap.Sessions.FirstOrDefault(x => x.ClientId == Str(i["sessionId"]) && x.Status == "Active") ?? throw Bad("conflict", "This appointment is no longer available. Reload and choose another time.", 409);
        var notes = Str(i["notes"]); if (notes.Trim().Length == 0 || notes.Length > 1000) throw Bad("invalid_record", "Describe your learning goal using up to 1000 characters.");
        var date = Str(i["requestedDate"]); var time = Str(i["requestedTime"]);
        if (!DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var day)) throw Bad("invalid_record", "Invalid appointment date.");
        var startsAt = DateTime.TryParse(Str(i["startsAt"]), CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var at) ? at : throw Bad("invalid_record", "The booking needs its start time.");
        at = DateTime.SpecifyKind(at, DateTimeKind.Utc);
        var today = DateOnly.FromDateTime(now); if (at <= now || day < today.AddDays(-1) || day > today.AddDays(15) || Math.Abs(day.DayNumber - DateOnly.FromDateTime(at).DayNumber) > 1) throw Bad("conflict", "This appointment is no longer available. Reload and choose another time.", 409);
        var av = (ScheduleJson(snap.Schedule)["availability"] as JsonObject)!; var window = av[Days[(int)day.DayOfWeek]] as JsonObject;
        if (window?["active"]?.GetValue<bool>() != true || !(window["slots"] as JsonArray)!.Any(x => Str(x) == time) || Range(time) is not { } r || r.End - r.Start < session.DurationMinutes) throw Bad("conflict", "This appointment is not in the weekly schedule.", 409);
        if (snap.Bookings.Any(b => b.RequestedDate == date && b.Status is "Pending" or "Confirmed" or "Completed" && Range(b.RequestedTime) is { } o && r.Start < o.End && r.Start + session.DurationMinutes > o.Start)) throw Bad("conflict", "This appointment is no longer available. Reload and choose another time.", 409);
        if (Str(i["status"]) != "Pending") throw Bad("invalid_record", "A new booking starts as Pending.");
        db.PlatformBookings.Add(new PlatformBooking { ClientId = Str(i["id"]), SessionId = session.SessionId, StudentUserId = actor.UserId, StudentName = actor.Name.Trim(), SessionTitle = session.Title, RequestedDate = date, RequestedTime = time, StartsAtUtc = at, DurationMinutes = session.DurationMinutes, Price = session.Price, Notes = notes.Trim(), Status = "Pending", CreatedAtUtc = now, UpdatedAtUtc = now });
        await Task.CompletedTask;
    }

    private async Task ChangeBooking(Actor actor, PlatformBooking b, JsonObject i, DateTime now, CancellationToken ct)
    {
        var status = Str(i["status"]); var tracked = await db.PlatformBookings.FirstAsync(x => x.BookingId == b.BookingId, ct);
        if (status == "Cancelled")
        {
            if (b.StudentUserId != actor.UserId || b.Status is not ("Pending" or "Confirmed")) throw Bad("forbidden", "This booking can no longer be cancelled.", 403);
            if (b.StartsAtUtc <= now) throw Bad("conflict", "This appointment has started. Contact platform support about any issue.", 409);
            tracked.Status = "Cancelled"; tracked.UpdatedAtUtc = now; return;
        }
        if (!actor.IsAdmin) throw Bad("forbidden", "Only an administrator decides on booking requests.", 403);
        var allowed = b.Status switch { "Pending" => new[] { "Confirmed", "Declined" }, "Confirmed" => ["Completed", "Declined"], _ => Array.Empty<string>() };
        if (!allowed.Contains(status)) throw Bad("invalid_transition", "This booking changed. Reload before changing its status.", 409);
        if (status == "Confirmed")
        {
            if (b.StartsAtUtc <= now) throw Bad("conflict", "This appointment has passed. Decline it and ask the student to book another time.", 409);
            var url = Str(i["meetingUrl"]); if (!Uri.TryCreate(url, UriKind.Absolute, out var u) || u.Scheme != Uri.UriSchemeHttps || !string.IsNullOrEmpty(u.UserInfo) || !u.Host.Contains('.')) throw Bad("invalid_record", "Add the scheduled meeting HTTPS link before confirming.");
            tracked.MeetingUrl = u.AbsoluteUri;
        }
        if (status == "Declined") { var reason = Str(i["reason"]); if (reason.Trim().Length < 5 || reason.Length > 1000) throw Bad("invalid_record", "Explain the decision using 5-1000 characters."); tracked.Reason = reason.Trim(); tracked.MeetingUrl = ""; }
        if (status == "Completed" && now < b.StartsAtUtc.AddMinutes(b.DurationMinutes)) throw Bad("invalid_transition", "A session can be completed only after its scheduled end.", 409);
        tracked.Status = status; tracked.UpdatedAtUtc = now;
    }

    /// <summary>Real counts from SQL Server (demo records are never stored, so they are never counted).</summary>
    public async Task<object> AnalyticsAsync(CancellationToken ct)
    {
        var users = await db.Users.AsNoTracking().Where(u => u.Email != CurriculumSeeder.OwnerEmail).GroupBy(u => u.RoleCode).Select(g => new { role = g.Key, count = g.Count() }).ToListAsync(ct);
        object Group<T>(IEnumerable<IGrouping<string, T>> g) => g.ToDictionary(x => x.Key, x => x.Count());
        return new
        {
            source = "sql-server", includesSampleData = false, users,
            platformSessions = (await db.PlatformSessions.AsNoTracking().GroupBy(s => s.Status).Select(g => new { status = g.Key, count = g.Count() }).ToListAsync(ct)),
            platformBookings = (await db.PlatformBookings.AsNoTracking().GroupBy(s => s.Status).Select(g => new { status = g.Key, count = g.Count() }).ToListAsync(ct)),
            mentorApplications = (await db.MentorApplications.AsNoTracking().GroupBy(s => s.Status).Select(g => new { status = g.Key, count = g.Count() }).ToListAsync(ct)),
            mentorBookings = (await db.MentorBookings.AsNoTracking().GroupBy(s => s.Status).Select(g => new { status = g.Key, count = g.Count() }).ToListAsync(ct)),
            learning = new { enrollments = await db.Enrollments.CountAsync(ct), lessonCompletions = await db.LessonCompletions.CountAsync(ct), quizAttempts = await db.AssessmentAttempts.CountAsync(a => a.Assessment.Kind == "LevelQuiz", ct), codeSubmissions = await db.CodeSubmissions.CountAsync(ct) }
        };
    }
}
