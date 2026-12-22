using System.Net;
using CodeMentorAI.Mvc.Payments;
using CodeMentorAI.Mvc.Teaching;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>Stands in for JoPACC: records what the site sent and answers what the test asks for.</summary>
public sealed class FakeGateway : IPaymentGateway
{
    public List<decimal> Amounts { get; } = [];
    public string InitiateStatus { get; set; } = "PDNG";
    public string NextStatus { get; set; } = "ACSC";
    public bool Down { get; set; }

    public Task<GatewayResult> InitiateAsync(decimal amount, string endToEndId, string description, Guid idempotencyKey, CancellationToken ct)
    {
        if (Down) throw new GatewayException("JoPACC HTTP 500: {\"code\":\"internal.server.error\"}");
        lock (Amounts) Amounts.Add(amount);
        var id = "MSG-" + Guid.NewGuid().ToString("N")[..12];
        return Task.FromResult(new GatewayResult(id, "INS-1", InitiateStatus, $"{{\"messageId\":\"{id}\",\"totalResult\":\"{InitiateStatus}\"}}"));
    }

    public Task<GatewayResult> StatusAsync(string messageId, CancellationToken ct)
        => Down ? throw new GatewayException("timeout") : Task.FromResult(new GatewayResult(messageId, "INS-1", NextStatus, $"{{\"totalResult\":\"{NextStatus}\"}}"));
}

public sealed class PaymentRulesTests
{
    [Theory]
    [InlineData("ACSC", "Accepted")] [InlineData("ACCC", "Accepted")] [InlineData("accepted", "Accepted")]
    [InlineData("RJCT", "Rejected")] [InlineData("Cancelled", "Rejected")]
    [InlineData("PDNG", "Pending")] [InlineData("ACTC", "Pending")] [InlineData("RCVD", "Pending")] [InlineData(null, "Pending")] [InlineData("something new", "Pending")]
    public void Gateway_words_map_to_site_statuses(string? word, string expected) => Assert.Equal(expected, PaymentService.MapStatus(word));

    [Theory]
    [InlineData("Pending", "Accepted", true)] [InlineData("Pending", "Failed", true)] [InlineData("Accepted", "Confirmed", true)]
    [InlineData("Accepted", "Pending", false)] [InlineData("Rejected", "Accepted", false)] [InlineData("Failed", "Accepted", false)] [InlineData("Confirmed", "Rejected", false)]
    public void Only_forward_moves_are_allowed(string from, string to, bool ok) => Assert.Equal(ok, PaymentService.CanMove(from, to));

    [Fact]
    public void Reads_the_fields_of_a_pis_answer()
    {
        var r = JoPaccGateway.Read("{\"messageId\":\"M1\",\"totalResult\":\"PDNG\",\"instructionsInfo\":[{\"instructionId\":\"I1\"}]}");
        Assert.Equal(("M1", "I1", "PDNG"), (r.MessageId, r.InstructionId, r.Status));
    }
}

public sealed class GatewayFailFastTests
{
    private sealed class Counting(HttpStatusCode code) : HttpMessageHandler
    {
        public int Calls;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken ct)
        { Interlocked.Increment(ref Calls); return Task.FromResult(new HttpResponseMessage(code) { Content = new StringContent("{\"code\":\"internal.server.error\"}") }); }
    }

    [Fact]
    public async Task After_a_5xx_the_next_payment_fails_at_once_without_calling_the_bank()
    {
        JoPaccGateway.ResetPause();
        try
        {
            var bank = new Counting(HttpStatusCode.InternalServerError);
            var gw = new JoPaccGateway(new HttpClient(bank) { BaseAddress = new Uri("https://example.test") },
                Microsoft.Extensions.Options.Options.Create(new JoPaccOptions { InitiationPath = "/pis", ConfirmationPath = "/c", PauseAfterFailureSeconds = 60 }));
            await Assert.ThrowsAsync<GatewayException>(() => gw.InitiateAsync(3m, "CMA1", "t", Guid.NewGuid(), default));
            var sw = System.Diagnostics.Stopwatch.StartNew();
            var e = await Assert.ThrowsAsync<GatewayException>(() => gw.InitiateAsync(3m, "CMA2", "t", Guid.NewGuid(), default));
            Assert.Contains("fail fast", e.Message);
            Assert.Equal(1, bank.Calls);
            Assert.True(sw.ElapsedMilliseconds < 500);
        }
        finally { JoPaccGateway.ResetPause(); }
    }
}

[Collection("app")]
public sealed class PaymentApiTests(AppFactory app)
{
    private (WebApplicationFactory<Program> Host, FakeGateway Bank) Host(bool enabled = true)
    {
        var bank = new FakeGateway();
        var host = app.WithWebHostBuilder(b =>
        {
            b.UseSetting("JoPacc:Enabled", enabled ? "true" : "false");
            b.UseSetting("JoPacc:PremiumMonthlyPrice", "3.000");
            b.ConfigureTestServices(s => { s.RemoveAll<IPaymentGateway>(); s.AddSingleton<IPaymentGateway>(bank); });
        });
        return (host, bank);
    }

    private static Client ClientOf(WebApplicationFactory<Program> host) => new(host.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("http://localhost") }));

    private async Task<Client> StudentAsync(WebApplicationFactory<Program> host)
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = ClientOf(host); Assert.Equal(HttpStatusCode.OK, (await c.LoginAsync(email)).Status); return c;
    }

    [Fact]
    public async Task Amount_comes_from_the_server_not_the_browser()
    {
        var (host, bank) = Host(); var c = await StudentAsync(host);
        var r = await c.PostAsync("/api/payments/initiate", new { purpose = "plan", reference = "premium", amount = 0.001 }, withCsrf: true);
        Assert.Equal(HttpStatusCode.OK, r.Status);
        Assert.Equal(3.000m, r.Body!["amount"]!.GetValue<decimal>());
        Assert.Equal(3.000m, Assert.Single(bank.Amounts));
        Assert.Equal("Pending", r.Body["status"]!.GetValue<string>());
    }

    [Fact]
    public async Task Premium_opens_only_after_the_bank_accepts_and_cannot_be_bought_twice()
    {
        var (host, bank) = Host(); var c = await StudentAsync(host);
        var start = await c.PostAsync("/api/payments/initiate", new { purpose = "plan", reference = "premium" }, withCsrf: true);
        var id = start.Body!["id"]!.GetValue<string>();
        Assert.False((await c.GetAsync("/api/payments")).Body!["premium"]!["active"]!.GetValue<bool>());

        var again = await c.PostAsync("/api/payments/initiate", new { purpose = "plan", reference = "premium" }, withCsrf: true);
        Assert.Equal(id, again.Body!["id"]!.GetValue<string>());   // the open payment is reused, not charged twice
        Assert.Single(bank.Amounts);

        var done = await c.GetAsync($"/api/payments/{id}?refresh=true");
        Assert.Equal("Accepted", done.Body!["status"]!.GetValue<string>());
        Assert.True((await c.GetAsync("/api/payments")).Body!["premium"]!["active"]!.GetValue<bool>());
        Assert.Equal("already_active", (await c.PostAsync("/api/payments/initiate", new { purpose = "plan", reference = "premium" }, withCsrf: true)).ErrorCode);
    }

    [Fact]
    public async Task Only_the_owner_or_an_admin_can_see_a_payment()
    {
        var (host, _) = Host(); var owner = await StudentAsync(host);
        var id = (await owner.PostAsync("/api/payments/initiate", new { purpose = "plan", reference = "premium" }, withCsrf: true)).Body!["id"]!.GetValue<string>();

        var other = await StudentAsync(host);
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/payments/{id}")).Status);
        Assert.Equal(HttpStatusCode.Unauthorized, (await ClientOf(host).GetAsync($"/api/payments/{id}")).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await other.GetAsync("/api/admin/payments")).Status);

        var adminEmail = AppFactory.NewEmail("admin"); await app.CreateAccountAsync(adminEmail, "Admin");
        var admin = ClientOf(host); Assert.Equal(HttpStatusCode.OK, (await admin.LoginAsync(adminEmail, role: "admin")).Status);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/admin/payments/{id}")).Status);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/admin/payments?status=Pending")).Status);
    }

    [Fact]
    public async Task A_booking_is_paid_at_its_own_price_and_only_by_its_student()
    {
        var (host, bank) = Host(); var c = await StudentAsync(host);
        var email = await c.SignedInEmailAsync();
        var bookingId = await app.WithDb(async db =>
        {
            var user = db.Users.Single(u => u.Email == email);
            var now = DateTime.UtcNow;
            var session = new PlatformSession { ClientId = "pay-test-" + Guid.NewGuid().ToString("N")[..10], Title = "Recursion clinic", Subject = "Python", Level = "Beginner", DurationMinutes = 60, SessionType = "1-on-1", Price = 20m, Description = "Test", Status = "Active", CreatedAtUtc = now };
            db.PlatformSessions.Add(session); await db.SaveChangesAsync();
            var booking = new PlatformBooking { ClientId = "pay-book-" + Guid.NewGuid().ToString("N")[..10], SessionId = session.SessionId, StudentUserId = user.UserId, StudentName = user.FullName, SessionTitle = session.Title, RequestedDate = "2026-12-20", RequestedTime = "10:00 - 11:00", StartsAtUtc = now.AddDays(10), DurationMinutes = 60, Price = 20m, Notes = "", Status = "Pending", CreatedAtUtc = now, UpdatedAtUtc = now };
            db.PlatformBookings.Add(booking); await db.SaveChangesAsync();
            return booking.ClientId;
        });
        var r = await c.PostAsync("/api/payments/initiate", new { purpose = "booking", reference = bookingId, amount = 1 }, withCsrf: true);
        Assert.Equal(HttpStatusCode.OK, r.Status);
        Assert.Equal(20m, Assert.Single(bank.Amounts));

        var stranger = await StudentAsync(host);
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.PostAsync("/api/payments/initiate", new { purpose = "booking", reference = bookingId }, withCsrf: true)).Status);
    }

    [Fact]
    public async Task Gateway_errors_fail_softly_and_stay_hidden_from_students()
    {
        var (host, bank) = Host(); bank.Down = true; var c = await StudentAsync(host);
        var r = await c.PostAsync("/api/payments/initiate", new { purpose = "plan", reference = "premium" }, withCsrf: true);
        Assert.Equal(HttpStatusCode.OK, r.Status);
        Assert.Equal("Failed", r.Body!["status"]!.GetValue<string>());
        Assert.Null(r.Body["lastError"]?.GetValue<string>());
        Assert.DoesNotContain("internal.server.error", r.Raw.Content.ReadAsStringAsync().Result);
    }

    [Fact]
    public async Task Switched_off_or_without_csrf_nothing_is_sent()
    {
        var (off, offBank) = Host(enabled: false); var c = await StudentAsync(off);
        Assert.Equal("payments_disabled", (await c.PostAsync("/api/payments/initiate", new { purpose = "plan", reference = "premium" }, withCsrf: true)).ErrorCode);
        Assert.Empty(offBank.Amounts);

        var (on, bank) = Host(); var d = await StudentAsync(on);
        Assert.Equal(HttpStatusCode.Forbidden, (await d.PostAsync("/api/payments/initiate", new { purpose = "plan", reference = "premium" })).Status);
        Assert.Empty(bank.Amounts);
    }
}
