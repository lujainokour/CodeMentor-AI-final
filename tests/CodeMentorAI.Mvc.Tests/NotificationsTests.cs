using System.Net;
using CodeMentorAI.Mvc.Teaching;
using Microsoft.AspNetCore.Mvc.Testing;

namespace CodeMentorAI.Mvc.Tests;

[Collection("app")]
public sealed class NotificationsTests(AppFactory app)
{
    private Client NewClient() => new(app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("http://localhost") }));

    private async Task<(Client Client, string Email)> StudentAsync()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = NewClient(); Assert.Equal(HttpStatusCode.OK, (await c.LoginAsync(email)).Status); return (c, email);
    }

    private Task<string> BookingAsync(string email, string status) => app.WithDb(async db =>
    {
        var user = db.Users.Single(u => u.Email == email); var now = DateTime.UtcNow;
        var session = new PlatformSession { ClientId = "ntf-" + Guid.NewGuid().ToString("N")[..10], Title = "Loops clinic", Subject = "Python", Level = "Beginner", DurationMinutes = 60, SessionType = "1-on-1", Price = 0m, Description = "Test", Status = "Active", CreatedAtUtc = now };
        db.PlatformSessions.Add(session); await db.SaveChangesAsync();
        var booking = new PlatformBooking { ClientId = "ntfb-" + Guid.NewGuid().ToString("N")[..10], SessionId = session.SessionId, StudentUserId = user.UserId, StudentName = user.FullName, SessionTitle = session.Title, RequestedDate = "2026-12-20", RequestedTime = "10:00 - 11:00", StartsAtUtc = now.AddDays(10), DurationMinutes = 60, Price = 0m, Notes = "", Status = status, CreatedAtUtc = now, UpdatedAtUtc = now };
        db.PlatformBookings.Add(booking); await db.SaveChangesAsync();
        return booking.ClientId;
    });

    [Fact]
    public async Task A_confirmed_booking_reaches_only_its_student_and_a_pending_one_reaches_the_admin()
    {
        var (owner, ownerEmail) = await StudentAsync();
        await BookingAsync(ownerEmail, "Confirmed");
        await BookingAsync(ownerEmail, "Pending");

        var mine = (await owner.GetAsync("/api/notifications")).Body!["items"]!.AsArray();
        Assert.Contains(mine, i => i!["title"]!.GetValue<string>() == "Session confirmed");
        Assert.DoesNotContain(mine, i => i!["title"]!.GetValue<string>() == "New booking request");   // admin-only item

        var (other, _) = await StudentAsync();
        Assert.DoesNotContain((await other.GetAsync("/api/notifications")).Body!["items"]!.AsArray(), i => i!["text"]!.GetValue<string>().StartsWith("Loops clinic"));

        var adminEmail = AppFactory.NewEmail("admin"); await app.CreateAccountAsync(adminEmail, "Admin");
        var admin = NewClient(); Assert.Equal(HttpStatusCode.OK, (await admin.LoginAsync(adminEmail, role: "admin")).Status);
        var adminItems = (await admin.GetAsync("/api/notifications")).Body!["items"]!.AsArray();
        Assert.Contains(adminItems, i => i!["title"]!.GetValue<string>() == "New booking request" && i["url"]!.GetValue<string>() == "pages/admin/admin-bookings.html");
    }

    [Fact]
    public async Task Signed_out_visitors_get_no_notifications()
        => Assert.Equal(HttpStatusCode.Unauthorized, (await NewClient().GetAsync("/api/notifications")).Status);
}
