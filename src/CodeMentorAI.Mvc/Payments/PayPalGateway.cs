using System.Globalization;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Payments;

/// <summary>PayPal Sandbox keys. They are typed into setup-paypal.cmd and saved outside the project; empty = PayPal is off.</summary>
public sealed class PayPalOptions
{
    public string ClientId { get; set; } = "";
    public string Secret { get; set; } = "";
    public bool IsConfigured => !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(Secret);
}

/// <summary>What PayPal says about one order. CaptureStatus is null until the money was taken.</summary>
public sealed record PayPalOrder(string Id, string Status, string? Reference, string? CaptureId, string? CaptureStatus, string? Currency, string? Amount);

/// <summary>PayPal said no to the card or account: nothing was taken and the student can choose another one.</summary>
public sealed class PayPalDeclinedException() : Exception("INSTRUMENT_DECLINED");

public interface IPayPalGateway
{
    bool Configured { get; }
    string ClientId { get; }
    Task<string> CreateOrderAsync(string reference, string description, string usd, Guid idempotencyKey, CancellationToken ct);
    Task<PayPalOrder> CaptureAsync(string orderId, CancellationToken ct);
    Task<PayPalOrder> GetOrderAsync(string orderId, CancellationToken ct);
}

/// <summary>PayPal Orders v2 in the Sandbox (test money only). The secret stays on the server and no card data reaches this site.</summary>
public sealed class PayPalGateway(HttpClient http, IOptionsMonitor<PayPalOptions> options) : IPayPalGateway
{
    public const string SandboxUrl = "https://api-m.sandbox.paypal.com/";
    public const string Currency = "USD";
    private const decimal JodPerUsd = 0.709m;   // the dinar has a fixed rate to the dollar

    public bool Configured => options.CurrentValue.IsConfigured;
    public string ClientId => options.CurrentValue.ClientId;

    /// <summary>PayPal does not support JOD, so the price is charged in US dollars.</summary>
    public static string ToUsd(decimal jod) =>
        Math.Max(0.01m, decimal.Round(jod / JodPerUsd, 2, MidpointRounding.AwayFromZero)).ToString("0.00", CultureInfo.InvariantCulture);

    public async Task<string> CreateOrderAsync(string reference, string description, string usd, Guid idempotencyKey, CancellationToken ct)
    {
        var body = new
        {
            intent = "CAPTURE",
            purchase_units = new[] { new { reference_id = reference, custom_id = reference, description = JoPaccGateway.Trim(description, 127), amount = new { currency_code = Currency, value = usd } } },
            application_context = new { brand_name = "CodeMentor AI", shipping_preference = "NO_SHIPPING", user_action = "PAY_NOW" }
        };
        return Read(await SendAsync(HttpMethod.Post, "v2/checkout/orders", body, idempotencyKey, ct)).Id;
    }

    // A new request id each time: after a declined card the student may capture the same order again. PayPal itself never captures an order twice.
    public async Task<PayPalOrder> CaptureAsync(string orderId, CancellationToken ct) =>
        Read(await SendAsync(HttpMethod.Post, $"v2/checkout/orders/{Uri.EscapeDataString(orderId)}/capture", new { }, Guid.NewGuid(), ct));

    public async Task<PayPalOrder> GetOrderAsync(string orderId, CancellationToken ct) =>
        Read(await SendAsync(HttpMethod.Get, $"v2/checkout/orders/{Uri.EscapeDataString(orderId)}", null, null, ct));

    private async Task<string> SendAsync(HttpMethod method, string path, object? body, Guid? requestId, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(method, path);
        if (body is not null) request.Content = JsonContent.Create(body);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", await TokenAsync(ct));
        request.Headers.TryAddWithoutValidation("Prefer", "return=representation");
        if (requestId is { } id) request.Headers.TryAddWithoutValidation("PayPal-Request-Id", id.ToString("N"));
        return await ReadAnswerAsync(request, ct);
    }

    private async Task<string> TokenAsync(CancellationToken ct)
    {
        var o = options.CurrentValue;
        using var request = new HttpRequestMessage(HttpMethod.Post, "v1/oauth2/token") { Content = new FormUrlEncodedContent([new("grant_type", "client_credentials")]) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{o.ClientId}:{o.Secret}")));
        try
        {
            using var json = JsonDocument.Parse(await ReadAnswerAsync(request, ct));
            return json.RootElement.GetProperty("access_token").GetString() ?? throw new GatewayException("PayPal gave no access token.");
        }
        catch (Exception e) when (e is JsonException or KeyNotFoundException) { throw new GatewayException("PayPal gave no access token.", e); }
    }

    private async Task<string> ReadAnswerAsync(HttpRequestMessage request, CancellationToken ct)
    {
        try
        {
            using var response = await http.SendAsync(request, ct);
            var text = await response.Content.ReadAsStringAsync(ct);
            if (response.IsSuccessStatusCode) return text;
            if (text.Contains("INSTRUMENT_DECLINED")) throw new PayPalDeclinedException();
            throw new GatewayException($"PayPal HTTP {(int)response.StatusCode}: {JoPaccGateway.Trim(text, 220)}");
        }
        catch (HttpRequestException e) { throw new GatewayException("PayPal could not be reached.", e); }
        catch (OperationCanceledException e) when (!ct.IsCancellationRequested) { throw new GatewayException("PayPal did not answer in time.", e); }
    }

    /// <summary>Picks the needed fields. The payer's name and email in PayPal's answer are not kept.</summary>
    public static PayPalOrder Read(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            JsonElement? unit = root.TryGetProperty("purchase_units", out var units) && units.GetArrayLength() > 0 ? units[0] : null;
            JsonElement? capture = unit is { } u && u.TryGetProperty("payments", out var pay) && pay.TryGetProperty("captures", out var caps) && caps.GetArrayLength() > 0 ? caps[0] : null;
            JsonElement? amount = capture is { } c && c.TryGetProperty("amount", out var a) ? a : null;
            return new PayPalOrder(Text(root, "id") ?? throw new GatewayException("PayPal answered without an order id."), Text(root, "status") ?? "",
                Text(unit, "reference_id"), Text(capture, "id"), Text(capture, "status"), Text(amount, "currency_code"), Text(amount, "value"));
        }
        catch (JsonException e) { throw new GatewayException("PayPal's answer could not be read.", e); }
    }

    private static string? Text(JsonElement? e, string name) => e is { } x && x.TryGetProperty(name, out var v) ? v.GetString() : null;
}
