using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Payments;

/// <summary>Settings of the "JoPacc" section in appsettings. No secrets live here; if the gateway later needs a client id,
/// secret or certificate, put them in user-secrets (dotnet user-secrets set "JoPacc:ClientSecret" ...) — never in the repository.</summary>
public sealed class JoPaccOptions
{
    public bool Enabled { get; set; }
    public string Environment { get; set; } = "Sandbox";
    public string BaseUrl { get; set; } = "";
    public string InitiationPath { get; set; } = "";
    public string ConfirmationPath { get; set; } = "";
    public int TimeoutSeconds { get; set; } = 15;
    /// <summary>After a failed call, new calls fail at once for this long instead of making students wait again.</summary>
    public int PauseAfterFailureSeconds { get; set; } = 120;
    public decimal PremiumMonthlyPrice { get; set; } = 3.000m;   // JOD, the price shown on the Plans page
    public int PremiumDays { get; set; } = 30;
    /// <summary>Optional extra headers the gateway may require (for example an API key). Values belong in user-secrets.</summary>
    public Dictionary<string, string> ExtraHeaders { get; set; } = [];
}

/// <summary>What the gateway answered, already read into the fields the site needs.</summary>
public sealed record GatewayResult(string? MessageId, string? InstructionId, string? Status, string Raw);

/// <summary>The bank-side calls. The real one talks to JoPACC; tests replace it.</summary>
public interface IPaymentGateway
{
    Task<GatewayResult> InitiateAsync(decimal amount, string endToEndId, string description, Guid idempotencyKey, CancellationToken ct);
    Task<GatewayResult> StatusAsync(string messageId, CancellationToken ct);
}

/// <summary>Thrown for anything that went wrong on the gateway side (network, timeout, HTTP error, unreadable answer).
/// The message is technical and is only logged / shown to administrators.</summary>
public sealed class GatewayException(string message, Exception? inner = null) : Exception(message, inner);

/// <summary>JoPACC Open Banking — Payment Initiation Services (PIS v0.4.3), CliQ domestic payment.</summary>
public sealed class JoPaccGateway(HttpClient http, IOptions<JoPaccOptions> options) : IPaymentGateway
{
    private readonly JoPaccOptions _o = options.Value;
    private static long _pausedUntilTicks;   // shared: the typed client is created per request

    /// <summary>Clears the failure pause (tests).</summary>
    public static void ResetPause() => Interlocked.Exchange(ref _pausedUntilTicks, 0);

    public async Task<GatewayResult> InitiateAsync(decimal amount, string endToEndId, string description, Guid idempotencyKey, CancellationToken ct)
    {
        var body = new
        {
            groupHeader = new
            {
                batchBooking = "true",
                numberOfTrx = "1",
                paymentMethod = "DOMESTIC.CLIQ",
                totalTrxAmount = new { amount, currency = "JOD" },
                batchPurpose = "PIS.IPS.Initiation.ecom"
            },
            instructionsInfo = new[]
            {
                new
                {
                    trxAmount = new { amount, currency = "JOD" },
                    identifications = new { endToEnd = endToEndId },
                    remittanceInformation = new { unstructured = new[] { description } }
                }
            }
        };
        using var request = new HttpRequestMessage(HttpMethod.Post, Path(_o.InitiationPath)) { Content = JsonContent.Create(body) };
        Headers(request, idempotencyKey);
        return await SendAsync(request, ct);
    }

    public async Task<GatewayResult> StatusAsync(string messageId, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, Path(_o.InitiationPath).TrimEnd('/') + "/" + Uri.EscapeDataString(messageId));
        Headers(request, null);
        return await SendAsync(request, ct);
    }

    private static string Path(string path) => string.IsNullOrWhiteSpace(path) ? throw new GatewayException("JoPacc paths are not configured.") : path;

    private void Headers(HttpRequestMessage request, Guid? idempotencyKey)
    {
        request.Headers.Add("x-interactions-id", Guid.NewGuid().ToString());
        if (idempotencyKey is { } key) request.Headers.Add("x-idempotency-key", key.ToString());   // the same key for the same payment, so a retry is never charged twice
        request.Headers.Accept.ParseAdd("application/json");
        foreach (var (name, value) in _o.ExtraHeaders) if (!string.IsNullOrEmpty(value)) request.Headers.TryAddWithoutValidation(name, value);
    }

    private async Task<GatewayResult> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        if (DateTime.UtcNow.Ticks < Interlocked.Read(ref _pausedUntilTicks))
            throw new GatewayException("JoPACC failed a moment ago; not calling it again yet (fail fast).");
        string text; int status;
        try
        {
            using var response = await http.SendAsync(request, ct);
            status = (int)response.StatusCode;
            text = await response.Content.ReadAsStringAsync(ct);
        }
        catch (TaskCanceledException e) when (!ct.IsCancellationRequested) { Pause(); throw new GatewayException($"JoPACC did not answer within {_o.TimeoutSeconds} s.", e); }
        catch (HttpRequestException e) { Pause(); throw new GatewayException("JoPACC could not be reached: " + e.Message, e); }
        if (status >= 500) Pause();
        if (status is < 200 or > 299) throw new GatewayException($"JoPACC HTTP {status}: {Trim(text, 200)}");
        try { return Read(text); }
        catch (JsonException e) { throw new GatewayException("JoPACC answer was not JSON: " + Trim(text, 120), e); }
    }

    private void Pause() => Interlocked.Exchange(ref _pausedUntilTicks, DateTime.UtcNow.AddSeconds(Math.Max(0, _o.PauseAfterFailureSeconds)).Ticks);

    /// <summary>Reads messageId, totalResult and instructionsInfo[0].instructionId (the fields the sandbox sample uses).</summary>
    public static GatewayResult Read(string json)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        string? Str(JsonElement e, string name) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        string? instruction = null;
        if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("instructionsInfo", out var list) && list.ValueKind == JsonValueKind.Array && list.GetArrayLength() > 0)
            instruction = Str(list[0], "instructionId");
        return new GatewayResult(Str(root, "messageId"), instruction, Str(root, "totalResult") ?? Str(root, "status"), Trim(json, 2000));
    }

    public static string Trim(string? s, int max) => s is null ? "" : s.Length <= max ? s : s[..max];
}
