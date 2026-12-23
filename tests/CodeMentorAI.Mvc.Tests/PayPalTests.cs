using System.Net;
using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Payments;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>Answers like PayPal's Orders v2 API, so the site's real PayPal code runs in the tests.</summary>
public sealed class FakePayPal : HttpMessageHandler
{
    private sealed class Order { public string Reference = "", Value = "", Status = "CREATED"; public string? Capture; }
    private readonly Dictionary<string, Order> _orders = [];
    public List<string> Created { get; } = [];
    public int Captures;
    public bool Down, Decline, LoseCaptureAnswer;
    public string CaptureStatus = "COMPLETED";
    public string? WrongAmount;

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken ct)
    {
        await Task.Yield();
        var path = r.RequestUri!.AbsolutePath;
        Assert.Equal("api-m.sandbox.paypal.com", r.RequestUri.Host);
        if (Down) return Answer(500, "{\"name\":\"INTERNAL_SERVER_ERROR\"}");
        if (path == "/v1/oauth2/token") { Assert.Equal("Basic", r.Headers.Authorization!.Scheme); return Answer(200, "{\"access_token\":\"T\"}"); }
        Assert.Equal("Bearer T", r.Headers.Authorization!.ToString());
        if (path == "/v2/checkout/orders")
        {
            var unit = JsonNode.Parse(await r.Content!.ReadAsStringAsync(ct))!["purchase_units"]![0]!;
            Assert.Equal("USD", unit["amount"]!["currency_code"]!.GetValue<string>());
            var id = "PP" + Guid.NewGuid().ToString("N")[..15].ToUpperInvariant();
            _orders[id] = new Order { Reference = unit["reference_id"]!.GetValue<string>(), Value = unit["amount"]!["value"]!.GetValue<string>() };
            Created.Add(_orders[id].Value);
            return Answer(201, Json(id));
        }
        var orderId = path.Split('/')[4]; var order = _orders[orderId];
        if (r.Method == HttpMethod.Get) return Answer(200, Json(orderId));
        if (Decline) return Answer(422, "{\"details\":[{\"issue\":\"INSTRUMENT_DECLINED\"}]}");
        if (order.Capture is not null) return Answer(422, "{\"details\":[{\"issue\":\"ORDER_ALREADY_CAPTURED\"}]}");
        Captures++; order.Capture = CaptureStatus; order.Status = "COMPLETED";
        return LoseCaptureAnswer ? throw new HttpRequestException("connection lost") : Answer(201, Json(orderId));
    }

    private string Json(string id)
    {
        var o = _orders[id];
        var captures = o.Capture is null ? "" : $",\"payments\":{{\"captures\":[{{\"id\":\"CAP1\",\"status\":\"{o.Capture}\",\"amount\":{{\"currency_code\":\"USD\",\"value\":\"{WrongAmount ?? o.Value}\"}}}}]}}";
        return $"{{\"id\":\"{id}\",\"status\":\"{o.Status}\",\"purchase_units\":[{{\"reference_id\":\"{o.Reference}\"{captures}}}]}}";
    }
    private static HttpResponseMessage Answer(int code, string json) => new((HttpStatusCode)code) { Content = new StringContent(json) };
}

public sealed class PayPalTests(AppFactory app) : IClassFixture<AppFactory>
{
    private sealed class Keys(bool set) : IOptionsMonitor<PayPalOptions>
    {
        public PayPalOptions CurrentValue { get; } = set ? new() { ClientId = "public-id", Secret = "very-secret" } : new();
        public PayPalOptions Get(string? name) => CurrentValue;
        public IDisposable? OnChange(Action<PayPalOptions, string?> listener) => null;
    }

    private async Task<(Client Student, FakePayPal PayPal, FakeGateway Bank)> StartAsync(bool keys = true)
    {
        var paypal = new FakePayPal(); var bank = new FakeGateway();
        var host = app.WithWebHostBuilder(b =>
        {
            b.UseSetting("JoPacc:Enabled", "true"); b.UseSetting("JoPacc:PremiumMonthlyPrice", "3.000");
            b.ConfigureTestServices(s =>
            {
                s.RemoveAll<IPaymentGateway>(); s.AddSingleton<IPaymentGateway>(bank);
                s.RemoveAll<IPayPalGateway>(); s.AddSingleton<IPayPalGateway>(new PayPalGateway(new HttpClient(paypal) { BaseAddress = new Uri(PayPalGateway.SandboxUrl) }, new Keys(keys)));
            });
        });
        return (await StudentAsync(host), paypal, bank);
    }

    private async Task<Client> StudentAsync(WebApplicationFactory<Program> host)
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = new Client(host.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("http://localhost") }));
        Assert.Equal(HttpStatusCode.OK, (await c.LoginAsync(email)).Status); return c;
    }

    private static readonly object Plan = new { purpose = "plan", reference = "premium", amount = 0.01 };
    private static async Task<string> CreateAsync(Client c)
    {
        var r = await c.PostAsync("/api/payments/paypal/create", Plan, withCsrf: true);
        Assert.Equal(HttpStatusCode.OK, r.Status); return r.Body!["id"]!.GetValue<string>();
    }
    private static async Task<bool> PremiumAsync(Client c) => (await c.GetAsync("/api/payments")).Body!["premium"]!["active"]!.GetValue<bool>();

    [Theory]
    [InlineData(3, "4.23")] [InlineData(20, "28.21")] [InlineData(0.001, "0.01")]
    public void Dinars_are_charged_as_dollars(decimal jod, string usd) => Assert.Equal(usd, PayPalGateway.ToUsd(jod));

    [Fact]
    public async Task Premium_opens_only_after_paypal_takes_the_payment_and_only_once()
    {
        var (c, paypal, _) = await StartAsync();
        var id = await CreateAsync(c);
        Assert.Equal(id, await CreateAsync(c));            // a second click uses the same order
        Assert.Equal("4.23", Assert.Single(paypal.Created));   // the server's price, not the browser's
        Assert.False(await PremiumAsync(c));

        var paid = await c.PostAsync($"/api/payments/paypal/{id}/capture", new { }, withCsrf: true);
        Assert.Equal("Accepted", paid.Body!["status"]!.GetValue<string>());
        Assert.True(await PremiumAsync(c));
        await c.PostAsync($"/api/payments/paypal/{id}/capture", new { }, withCsrf: true);
        Assert.Equal(1, paypal.Captures);
        Assert.Equal("already_active", (await c.PostAsync("/api/payments/paypal/create", Plan, withCsrf: true)).ErrorCode);
        Assert.Equal("already_active", (await c.PostAsync("/api/payments/initiate", Plan, withCsrf: true)).ErrorCode);
    }

    [Fact]
    public async Task A_wrong_amount_or_a_payment_under_review_opens_nothing()
    {
        var (c, paypal, _) = await StartAsync(); paypal.WrongAmount = "0.01";
        await c.PostAsync($"/api/payments/paypal/{await CreateAsync(c)}/capture", new { }, withCsrf: true);
        Assert.False(await PremiumAsync(c));

        (c, paypal, _) = await StartAsync(); paypal.CaptureStatus = "PENDING";
        var r = await c.PostAsync($"/api/payments/paypal/{await CreateAsync(c)}/capture", new { }, withCsrf: true);
        Assert.Equal("Pending", r.Body!["status"]!.GetValue<string>());
        Assert.False(await PremiumAsync(c));
    }

    [Fact]
    public async Task A_lost_answer_is_checked_again_and_a_declined_card_can_be_changed()
    {
        var (c, paypal, _) = await StartAsync(); paypal.LoseCaptureAnswer = true;
        var r = await c.PostAsync($"/api/payments/paypal/{await CreateAsync(c)}/capture", new { }, withCsrf: true);
        Assert.Equal("Accepted", r.Body!["status"]!.GetValue<string>());

        (c, paypal, _) = await StartAsync(); paypal.Decline = true; var id = await CreateAsync(c);
        Assert.Equal("declined", (await c.PostAsync($"/api/payments/paypal/{id}/capture", new { }, withCsrf: true)).ErrorCode);
        paypal.Decline = false;
        Assert.Equal("Accepted", (await c.PostAsync($"/api/payments/paypal/{id}/capture", new { }, withCsrf: true)).Body!["status"]!.GetValue<string>());
    }

    [Fact]
    public async Task Cliq_and_paypal_cannot_both_take_the_money()
    {
        var (c, paypal, bank) = await StartAsync();
        var id = await CreateAsync(c);
        Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/payments/initiate", Plan, withCsrf: true)).Status);
        Assert.Single(bank.Amounts);   // CliQ made its own payment, it did not reuse the PayPal one
        Assert.Equal("payment_waiting", (await c.PostAsync($"/api/payments/paypal/{id}/capture", new { }, withCsrf: true)).ErrorCode);
        Assert.Equal(0, paypal.Captures);
    }

    [Fact]
    public async Task Only_the_owner_with_csrf_can_capture_and_errors_are_soft()
    {
        var (c, paypal, _) = await StartAsync(); var id = await CreateAsync(c);
        Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsync($"/api/payments/paypal/{id}/capture", new { })).Status);
        var stranger = await StudentAsync(app);
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.PostAsync($"/api/payments/paypal/{id}/capture", new { }, withCsrf: true)).Status);
        Assert.Equal(0, paypal.Captures);

        (c, paypal, _) = await StartAsync(); paypal.Down = true;
        Assert.Equal("paypal_unavailable", (await c.PostAsync("/api/payments/paypal/create", Plan, withCsrf: true)).ErrorCode);
    }

    [Fact]
    public async Task Without_keys_paypal_is_off_and_the_secret_never_reaches_the_browser()
    {
        var (off, _, _) = await StartAsync(keys: false);
        Assert.False((await off.GetAsync("/api/payments/paypal?jod=3")).Body!["enabled"]!.GetValue<bool>());
        Assert.Equal("paypal_disabled", (await off.PostAsync("/api/payments/paypal/create", Plan, withCsrf: true)).ErrorCode);

        var (on, _, _) = await StartAsync();
        var text = (await on.GetAsync("/api/payments/paypal?jod=3")).Body!.ToJsonString();
        Assert.Contains("public-id", text); Assert.Contains("4.23", text); Assert.DoesNotContain("very-secret", text);
    }

    [Fact]
    public async Task Only_the_checkout_page_may_load_paypal()
    {
        var http = app.CreateClient();
        var checkout = await http.GetAsync("/pages/student/checkout"); var other = await http.GetAsync("/pages/auth/login");
        Assert.Contains("paypal.com", checkout.Headers.GetValues("Content-Security-Policy").Single());
        Assert.Equal("same-origin-allow-popups", checkout.Headers.GetValues("Cross-Origin-Opener-Policy").Single());
        Assert.DoesNotContain("paypal.com", other.Headers.GetValues("Content-Security-Policy").Single());
        Assert.Equal("same-origin", other.Headers.GetValues("Cross-Origin-Opener-Policy").Single());
    }
}
