using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using CodeMentorAI.Mvc.Auth;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Coding;

public sealed class CSharpExecutionOptions
{
    public string BaseUrl { get; set; } = "";
    public string ApiKey { get; set; } = "";
    public int LanguageId { get; set; }
    public string RuntimeMarker { get; set; } = "";
    public bool RemoteIsolationConfirmed { get; set; }
}
public sealed record RemoteExecution(string Output, string? Error, string Runtime, bool TimedOut = false);

/// <summary>Judge0-compatible remote execution only. Register singleton and named code-execution HttpClient with redirects disabled.</summary>
public sealed class RemoteCodeRunner(IHttpClientFactory clients, IOptions<CSharpExecutionOptions> options)
{
    private readonly CSharpExecutionOptions config = options.Value;
    private readonly SemaphoreSlim capacity = new(4, 4);
    private readonly SemaphoreSlim verificationCapacity = new(4, 4);
    public bool IsConfigured => config.RemoteIsolationConfirmed && config.LanguageId > 0 && config.RuntimeMarker.Length is > 0 and <= 80 &&
        Uri.TryCreate(config.BaseUrl, UriKind.Absolute, out var uri) && uri.Scheme == "https" && !uri.IsLoopback && uri.UserInfo.Length == 0 && uri.Query.Length == 0 && uri.Fragment.Length == 0 &&
        uri.Host.Contains('.') && !uri.Host.EndsWith(".localhost", StringComparison.OrdinalIgnoreCase) && !IPAddress.TryParse(uri.Host, out _);
    public static ApiException Unavailable() => new(503, "execution_unavailable", "Remote C# execution is unavailable. Ask the operator to configure and verify the isolated runner.");
    public async Task<string> VerifyAsync(CancellationToken ct)
    {
        if (!IsConfigured) throw Unavailable();
        using var client = Client();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct); timeout.CancelAfter(TimeSpan.FromSeconds(10));
        if (!await verificationCapacity.WaitAsync(0, ct)) throw Unavailable();
        try
        {
            using var data = await SendAsync(client, new HttpRequestMessage(HttpMethod.Get, $"languages/{config.LanguageId}"), timeout.Token);
            var name = data.RootElement.GetProperty("name").GetString() ?? "";
            if (!name.Contains("C#", StringComparison.OrdinalIgnoreCase) || !name.Contains(config.RuntimeMarker, StringComparison.OrdinalIgnoreCase)) throw Unavailable();
            return name;
        }
        finally { verificationCapacity.Release(); }
    }
    private HttpClient Client()
    {
        var client = clients.CreateClient("code-execution");
        client.BaseAddress = new Uri(config.BaseUrl.TrimEnd('/') + "/");
        if (!string.IsNullOrWhiteSpace(config.ApiKey)) client.DefaultRequestHeaders.Add("X-Auth-Token", config.ApiKey);
        return client;
    }
    public async Task<RemoteExecution> ExecuteAsync(string code, string input, CancellationToken ct)
    {
        if (!IsConfigured) throw Unavailable();
        if (code.Length > 100_000 || input.Length > 20_000) throw new ApiException(400, "invalid_code", "Code or input is too large.");
        if (!await capacity.WaitAsync(0, ct)) throw new ApiException(429, "execution_busy", "The runner is busy. Try again shortly.");
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(20));
        try
        {
            var runtime = await VerifyAsync(deadline.Token); // Verify the pinned runtime before transmitting source.
            using var client = Client();
            var payload = new { source_code = Convert.ToBase64String(Encoding.UTF8.GetBytes(code)), stdin = Convert.ToBase64String(Encoding.UTF8.GetBytes(input)), language_id = config.LanguageId,
                enable_network = false, cpu_time_limit = 2, cpu_extra_time = 0.5, wall_time_limit = 5, memory_limit = 128000, stack_limit = 16000, max_file_size = 64, max_processes_and_or_threads = 32, number_of_runs = 1 };
            using var queued = await SendAsync(client, new HttpRequestMessage(HttpMethod.Post, "submissions?base64_encoded=true&wait=false") { Content = JsonContent.Create(payload) }, deadline.Token);
            var token = queued.RootElement.GetProperty("token").GetString();
            if (string.IsNullOrEmpty(token) || token.Length > 100 || token.Any(c => !char.IsAsciiLetterOrDigit(c) && c != '-')) throw Unavailable();
            for (var i = 0; i < 35; i++)
            {
                await Task.Delay(250, deadline.Token);
                using var result = await SendAsync(client, new HttpRequestMessage(HttpMethod.Get, $"submissions/{token}?base64_encoded=true&fields=status,stdout,stderr,compile_output"), deadline.Token);
                var root = result.RootElement;
                var status = root.GetProperty("status").GetProperty("id").GetInt32();
                if (status <= 2) continue;
                var output = Decode(root, "stdout");
                var error = Decode(root, "compile_output") + Decode(root, "stderr");
                return new(output, status == 3 ? null : (error.Length > 0 ? error[..Math.Min(2000, error.Length)] : "Remote execution failed."), runtime, status == 5);
            }
            return new("", "Remote execution timed out.", runtime, true);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw Unavailable(); }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or FormatException or KeyNotFoundException or InvalidOperationException) { throw Unavailable(); }
        finally { capacity.Release(); }
    }
    private static string Decode(JsonElement root, string key)
    {
        if (!root.TryGetProperty(key, out var value) || value.ValueKind == JsonValueKind.Null) return "";
        var encoded = value.GetString() ?? "";
        if (encoded.Length > 90000) throw Unavailable();
        var text = Encoding.UTF8.GetString(Convert.FromBase64String(encoded));
        return text.Length <= 64000 ? text : throw Unavailable();
    }
    private static async Task<JsonDocument> SendAsync(HttpClient client, HttpRequestMessage request, CancellationToken ct)
    {
        using (request)
        using (var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct))
        {
            if (!response.IsSuccessStatusCode) throw Unavailable();
            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            using var bytes = new MemoryStream();
            var buffer = new byte[8192]; int count;
            while ((count = await stream.ReadAsync(buffer, ct)) > 0) { if (bytes.Length + count > 256000) throw Unavailable(); await bytes.WriteAsync(buffer.AsMemory(0, count), ct); }
            return JsonDocument.Parse(bytes.ToArray());
        }
    }
}




