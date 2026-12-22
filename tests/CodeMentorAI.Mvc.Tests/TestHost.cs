using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>Records every email the app tries to send, so tests can read confirmation and reset links.</summary>
public sealed class CapturingMail : IEmailSender
{
    private readonly List<(string To, string Subject, string Body)> _sent = [];
    public Task SendAsync(string to, string subject, string textBody, CancellationToken ct = default) { lock (_sent) _sent.Add((to, subject, textBody)); return Task.CompletedTask; }

    /// <summary>Waits for the (background) send, then returns the newest token in a mail to this address.</summary>
    public async Task<string> TokenAsync(string to, string subjectContains)
    {
        for (var i = 0; i < 100; i++)
        {
            lock (_sent)
            {
                var m = _sent.LastOrDefault(x => x.To.Equals(to, StringComparison.OrdinalIgnoreCase) && x.Subject.Contains(subjectContains, StringComparison.OrdinalIgnoreCase));
                if (m.Body is not null && Regex.Match(m.Body, "#token=([A-Za-z0-9_-]+)") is { Success: true } hit) return hit.Groups[1].Value;
            }
            await Task.Delay(50);
        }
        throw new TimeoutException($"No '{subjectContains}' email reached {to}.");
    }

    public int Count(string to) { lock (_sent) return _sent.Count(x => x.To.Equals(to, StringComparison.OrdinalIgnoreCase)); }
}

/// <summary>Runs the real app against a throw-away LocalDB database built from the real migrations.</summary>
public sealed class AppFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly string _db = "CodeMentorAI_Mvc_Test_" + Guid.NewGuid().ToString("N");
    public CapturingMail Mail { get; } = new();
    public const string Password = "Correct-Horse-Battery-1";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");   // not Development: no curriculum seeding, production-style error handling
        builder.UseSetting("ConnectionStrings:DefaultConnection", $"Server=(localdb)\\MSSQLLocalDB;Database={_db};Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=true");
        builder.UseSetting("Auth:Origins:0", "http://localhost");
        builder.UseSetting("Auth:SecureCookies", "false");
        builder.UseSetting("Auth:PublicBaseUrl", "http://localhost");
        builder.UseSetting("Features:Preview", "true");   // the shared host keeps the prototype areas on; ReleaseModeTests switches them off
        builder.UseSetting("Auth:RateLimitScale", "1000");   // every test shares one fake IP; tests that check limits build their own host with scale 1
        builder.ConfigureTestServices(s => { s.RemoveAll<IEmailSender>(); s.AddSingleton<IEmailSender>(Mail); });
    }

    public async Task InitializeAsync()
    {
        using var scope = Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.MigrateAsync();
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        using (var scope = Services.CreateScope()) await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.EnsureDeletedAsync();
        await base.DisposeAsync();
    }

    public async Task<T> WithDb<T>(Func<ApplicationDbContext, Task<T>> work)
    {
        using var scope = Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }

    public static string NewEmail(string tag = "user") => $"{tag}-{Guid.NewGuid():N}@example.org";

    /// <summary>Creates an account that can sign in without the email step (admin, teacher...).</summary>
    public Task<int> CreateAccountAsync(string email, string role)
        => WithDb(async db =>
        {
            var now = DateTime.UtcNow;
            var user = new User { Email = email, FullName = role + " Test", RoleCode = role, AccountStatus = "Enabled", CreatedAtUtc = now };
            db.UserCredentials.Add(new UserCredential { User = user, PublicId = Guid.NewGuid(), PasswordHash = PasswordHasher.Hash(Password), WebAuthnUserId = Tokens.Random(32), UpdatedAtUtc = now, EmailVerifiedAtUtc = now });
            await db.SaveChangesAsync();
            return user.UserId;
        });

    public Client NewClient(bool follow = true) => new(CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = follow, BaseAddress = new Uri("http://localhost") }));

    /// <summary>Student that signed up, confirmed the email and is not yet signed in.</summary>
    public async Task<string> RegisterConfirmedStudentAsync()
    {
        var email = NewEmail("student");
        var c = NewClient();
        var signup = await c.PostAsync("/api/auth/signup", new { role = "student", email, name = "Test Student", age = 20, password = Password });
        Assert.Equal(HttpStatusCode.Accepted, signup.Status);
        var token = await Mail.TokenAsync(email, "Confirm");
        Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/auth/verify-email", new { token })).Status);
        return email;
    }
}

public sealed record Reply(HttpStatusCode Status, JsonNode? Body, HttpResponseMessage Raw)
{
    public string? ErrorCode => Body?["error"]?["code"]?.GetValue<string>();
}

/// <summary>Browser-like client: same-origin header, JSON bodies, cookie jar, optional CSRF header.</summary>
public sealed class Client(HttpClient http)
{
    public string? Csrf { get; set; }

    public async Task<Reply> PostAsync(string path, object? body = null, bool withCsrf = false, string origin = "http://localhost", string? rawJson = null, string contentType = "application/json")
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, path);
        if (origin.Length > 0) req.Headers.Add("Origin", origin);
        if (withCsrf && Csrf is not null) req.Headers.Add("X-CSRF-Token", Csrf);
        var json = rawJson ?? System.Text.Json.JsonSerializer.Serialize(body ?? new { });
        req.Content = new StringContent(json, System.Text.Encoding.UTF8, contentType);
        return await Send(req);
    }

    public async Task<Reply> GetAsync(string path, bool withCsrf = false)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (withCsrf && Csrf is not null) request.Headers.Add("X-CSRF-Token", Csrf);
        return await Send(request);
    }

    public async Task<Reply> PutAsync(string path, object body, bool withCsrf = true)
    {
        using var req = new HttpRequestMessage(HttpMethod.Put, path) { Content = JsonContent.Create(body) };
        req.Headers.Add("Origin", "http://localhost");
        if (withCsrf && Csrf is not null) req.Headers.Add("X-CSRF-Token", Csrf);
        return await Send(req);
    }

    private async Task<Reply> Send(HttpRequestMessage req)
    {
        var res = await http.SendAsync(req);
        var text = await res.Content.ReadAsStringAsync();
        JsonNode? node = null;
        try { node = text.Length > 0 && (text[0] is '{' or '[') ? JsonNode.Parse(text) : null; } catch { }
        return new Reply(res.StatusCode, node, res);
    }

    public async Task<Reply> LoginAsync(string email, string password = AppFactory.Password, string role = "student")
    {
        var r = await PostAsync("/api/auth/login", new { email, password, role });
        if (r.Status == HttpStatusCode.OK) Csrf = r.Body!["csrfToken"]!.GetValue<string>();
        return r;
    }

    public async Task<string?> SignedInEmailAsync() => (await GetAsync("/api/auth/status")).Body?["user"]?["email"]?.GetValue<string>();
}
