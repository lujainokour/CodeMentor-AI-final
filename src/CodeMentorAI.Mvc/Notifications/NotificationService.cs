using CodeMentorAI.Mvc.Admin;
using CodeMentorAI.Mvc.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Notifications;

/// <summary>One item in the notifications bell. <see cref="Id"/> is stable per event (it changes when the status changes),
/// so the browser can remember which items were read.</summary>
public sealed record NotificationItem(string Id, string Kind, string Title, string Text, string Url, DateTime At);

/// <summary>
/// Builds the notifications bell from records the platform already keeps: no extra table and no background job.
/// Student: booking decisions, application decisions, company messages, payment results.
/// Company: new applications, submitted training projects, student messages.
/// Admin: new booking requests, payments, students flagged by the risk model.
/// Every query is limited to the signed-in account's own rows (or, for admins, platform-wide rows).
/// </summary>
public sealed class NotificationService(ApplicationDbContext db, ILogger<NotificationService> log)
{
    public const int Max = 30;
    private static readonly TimeSpan Window = TimeSpan.FromDays(60);

    public async Task<IReadOnlyList<NotificationItem>> ForAsync(int userId, string role, CancellationToken ct)
    {
        var since = DateTime.UtcNow - Window;
        var items = new List<NotificationItem>();
        var sources = role switch
        {
            "Student" => new Func<Task>[] { () => StudentBookings(userId, since, items, ct), () => StudentApplications(userId, since, items, ct), () => StudentMessages(userId, since, items, ct), () => PaymentsOf(userId, since, items, ct) },
            "Company" => [() => CompanyApplications(userId, since, items, ct), () => CompanyMessages(userId, since, items, ct)],
            "Admin" => [() => AdminBookings(since, items, ct), () => AdminPayments(since, items, ct), () => AdminRisk(since, items, ct)],
            _ => []
        };
        foreach (var source in sources)
        {
            // One missing table (for example Payments before its migration) must not hide the other notifications.
            try { await source(); }
            catch (SqlException e) when (e.Number == 208) { log.LogWarning("Notifications: a table is missing ({Message}); that source was skipped.", e.Message); }
        }
        return items.OrderByDescending(i => i.At).Take(Max).ToList();
    }

    // ---------- student ----------
    private async Task StudentBookings(int userId, DateTime since, List<NotificationItem> items, CancellationToken ct)
    {
        var rows = await db.PlatformBookings.AsNoTracking()
            .Where(b => b.StudentUserId == userId && b.UpdatedAtUtc >= since && b.Status != "Pending")
            .OrderByDescending(b => b.UpdatedAtUtc).Take(Max)
            .Select(b => new { b.BookingId, b.Status, b.SessionTitle, b.RequestedDate, b.RequestedTime, b.UpdatedAtUtc }).ToListAsync(ct);
        foreach (var b in rows)
            items.Add(new($"pb:{b.BookingId}:{b.Status}", "booking", b.Status switch
            {
                "Confirmed" => "Session confirmed",
                "Declined" => "Session request declined",
                "Completed" => "Session completed",
                "Cancelled" => "Session cancelled",
                _ => "Session update"
            }, $"{b.SessionTitle} · {b.RequestedDate} {b.RequestedTime}", "pages/student/requests.html#platform-bookings", b.UpdatedAtUtc));
    }

    private async Task StudentApplications(int userId, DateTime since, List<NotificationItem> items, CancellationToken ct)
    {
        var rows = await db.CompanyApplications.AsNoTracking()
            .Where(a => a.StudentUserId == userId && (a.UpdatedAtUtc ?? a.AppliedAtUtc) >= since && a.Status != "Under Review" && a.Status != "Applied")
            .OrderByDescending(a => a.UpdatedAtUtc ?? a.AppliedAtUtc).Take(Max)
            .Select(a => new { a.ApplicationId, a.Status, a.OpportunityTitle, UpdatedAtUtc = a.UpdatedAtUtc ?? a.AppliedAtUtc }).ToListAsync(ct);
        foreach (var a in rows)
            items.Add(new($"ca:{a.ApplicationId}:{a.Status}", "application", a.Status switch
            {
                "Accepted" => "Application accepted 🎉",
                "Interview Scheduled" => "Interview scheduled",
                "Rejected" or "Declined" => "Application not selected",
                _ => "Application update"
            }, $"{a.OpportunityTitle} · {a.Status}", "pages/student/career.html", a.UpdatedAtUtc));
    }

    private async Task StudentMessages(int userId, DateTime since, List<NotificationItem> items, CancellationToken ct)
    {
        var rows = await (from m in db.CompanyMessages.AsNoTracking()
                          join t in db.CompanyThreads.AsNoTracking() on m.ThreadId equals t.ThreadId
                          where t.StudentUserId == userId && m.Sender == "company" && m.TimeUtc >= since
                          orderby m.TimeUtc descending
                          select new { m.MessageId, m.Text, m.TimeUtc, t.CompanyUserId }).Take(Max).ToListAsync(ct);
        var ids = rows.Select(r => r.CompanyUserId).Distinct().ToList();
        var names = await db.CompanyProfiles.AsNoTracking().Where(p => ids.Contains(p.UserId)).ToDictionaryAsync(p => p.UserId, p => p.Name, ct);
        foreach (var m in rows)
            items.Add(new($"cm:{m.MessageId}", "message", "New message from " + (names.GetValueOrDefault(m.CompanyUserId) ?? "a company"), Clip(m.Text), "pages/student/messages.html", m.TimeUtc));
    }

    private async Task PaymentsOf(int userId, DateTime since, List<NotificationItem> items, CancellationToken ct)
    {
        var rows = await db.Payments.AsNoTracking()
            .Where(p => p.UserId == userId && p.UpdatedAtUtc >= since && p.Status != "Pending")
            .OrderByDescending(p => p.UpdatedAtUtc).Take(Max)
            .Select(p => new { p.PaymentId, p.Status, p.Purpose, p.Description, p.Amount, p.UpdatedAtUtc }).ToListAsync(ct);
        foreach (var p in rows)
        {
            var paid = p.Status is "Accepted" or "Confirmed";
            items.Add(new($"pay:{p.PaymentId}:{p.Status}", "payment", paid ? "Payment successful" : "Payment not completed",
                $"{p.Description} · {p.Amount:0.000} JOD" + (paid ? "" : " · no money was taken"),
                p.Purpose == "Plan" ? "pages/student/subscription.html" : "pages/student/requests.html#platform-bookings", p.UpdatedAtUtc));
        }
    }

    // ---------- company ----------
    private async Task CompanyApplications(int userId, DateTime since, List<NotificationItem> items, CancellationToken ct)
    {
        var rows = await db.CompanyApplications.AsNoTracking()
            .Where(a => a.CompanyUserId == userId && (a.AppliedAtUtc >= since || (a.SubmittedAtUtc != null && a.SubmittedAtUtc >= since)))
            .OrderByDescending(a => a.AppliedAtUtc).Take(Max)
            .Select(a => new { a.ApplicationId, a.StudentName, a.OpportunityTitle, a.AppliedAtUtc, a.SubmittedAtUtc }).ToListAsync(ct);
        foreach (var a in rows)
        {
            if (a.AppliedAtUtc >= since)
                items.Add(new($"na:{a.ApplicationId}", "application", "New application", $"{a.StudentName} applied for {a.OpportunityTitle}", "pages/company/company-applications.html", a.AppliedAtUtc));
            if (a.SubmittedAtUtc is { } at && at >= since)
                items.Add(new($"sub:{a.ApplicationId}:{at:yyyyMMddHHmm}", "project", "Project submitted for review", $"{a.StudentName} · {a.OpportunityTitle}", "pages/company/company-applications.html", at));
        }
    }

    private async Task CompanyMessages(int userId, DateTime since, List<NotificationItem> items, CancellationToken ct)
    {
        var rows = await (from m in db.CompanyMessages.AsNoTracking()
                          join t in db.CompanyThreads.AsNoTracking() on m.ThreadId equals t.ThreadId
                          where t.CompanyUserId == userId && m.Sender == "student" && m.TimeUtc >= since
                          orderby m.TimeUtc descending
                          select new { m.MessageId, m.Text, m.TimeUtc, t.StudentName }).Take(Max).ToListAsync(ct);
        foreach (var m in rows)
            items.Add(new($"cm:{m.MessageId}", "message", "New message from " + m.StudentName, Clip(m.Text), "pages/company/company-messages.html", m.TimeUtc));
    }

    // ---------- admin ----------
    private async Task AdminBookings(DateTime since, List<NotificationItem> items, CancellationToken ct)
    {
        var rows = await db.PlatformBookings.AsNoTracking()
            .Where(b => b.Status == "Pending" && b.CreatedAtUtc >= since)
            .OrderByDescending(b => b.CreatedAtUtc).Take(Max)
            .Select(b => new { b.BookingId, b.StudentName, b.SessionTitle, b.RequestedDate, b.RequestedTime, b.CreatedAtUtc }).ToListAsync(ct);
        foreach (var b in rows)
            items.Add(new($"pbreq:{b.BookingId}", "booking", "New booking request", $"{b.StudentName} · {b.SessionTitle} · {b.RequestedDate} {b.RequestedTime}", "pages/admin/admin-bookings.html", b.CreatedAtUtc));
    }

    private async Task AdminPayments(DateTime since, List<NotificationItem> items, CancellationToken ct)
    {
        var rows = await (from p in db.Payments.AsNoTracking()
                          join u in db.Users.AsNoTracking() on p.UserId equals u.UserId
                          where p.UpdatedAtUtc >= since && p.Status != "Pending"
                          orderby p.UpdatedAtUtc descending
                          select new { p.PaymentId, p.Status, p.Description, p.Amount, p.UpdatedAtUtc, u.FullName }).Take(Max).ToListAsync(ct);
        foreach (var p in rows)
        {
            var paid = p.Status is "Accepted" or "Confirmed";
            items.Add(new($"pay:{p.PaymentId}:{p.Status}", "payment", paid ? "Payment received" : "Payment failed",
                $"{p.FullName} · {p.Description} · {p.Amount:0.000} JOD", "pages/admin/admin-payments.html", p.UpdatedAtUtc));
        }
    }

    private async Task AdminRisk(DateTime since, List<NotificationItem> items, CancellationToken ct)
    {
        var rows = await (from i in db.StudentInsights.AsNoTracking()
                          join u in db.Users.AsNoTracking() on i.UserId equals u.UserId
                          where i.AtRisk && i.ComputedAtUtc >= since && !u.Email.EndsWith(AdminService.TestDomain)
                          orderby i.RiskProbability descending
                          select new { i.UserId, i.RiskProbability, i.ComputedAtUtc, u.FullName }).Take(10).ToListAsync(ct);
        foreach (var r in rows)
            items.Add(new($"risk:{r.UserId}", "insight", "Student may need help (AI)", $"{r.FullName} · risk {r.RiskProbability:P0}", "pages/admin/admin-insights.html", r.ComputedAtUtc));
    }

    private static string Clip(string text) { var t = text.Replace('\n', ' ').Trim(); return t.Length > 120 ? t[..117] + "…" : t; }
}
