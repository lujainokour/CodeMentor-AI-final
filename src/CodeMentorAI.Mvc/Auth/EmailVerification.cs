using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Auth;

/// <summary>Single-use email confirmation token. Only the SHA-256 of the emailed token is stored.</summary>
public class EmailVerificationToken
{
    public long TokenId { get; set; }
    public int UserId { get; set; }
    public string TokenHash { get; set; } = null!;
    public DateTime CreatedAtUtc { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? UsedAtUtc { get; set; }
}

/// <summary>Builds absolute links for emails from configuration, never from the request Host header (except in Development).</summary>
public static class AuthLinks
{
    public static string BaseUrl(AuthOptions options, IWebHostEnvironment env, HttpContext http)
    {
        var configured = options.PublicBaseUrl.TrimEnd('/');
        if (configured.Length > 0) return configured;
        if (env.IsDevelopment()) return $"{http.Request.Scheme}://{http.Request.Host}";
        throw new InvalidOperationException("Auth:PublicBaseUrl must be set to the public site address (https://your-domain) to send email links.");
    }
}

public sealed partial class AuthService
{
    private static readonly TimeSpan VerifyLifetime = TimeSpan.FromHours(24);

    public bool VerificationRequired => _o.RequireEmailVerification;

    /// <summary>Creates a fresh confirmation link (older unused ones stop working) and emails it in the background.</summary>
    public async Task SendVerificationAsync(HttpContext http, User user)
    {
        var now = DateTime.UtcNow; var token = Tokens.Random(32);
        await db.EmailVerificationTokens.Where(t => t.UserId == user.UserId && t.UsedAtUtc == null).ExecuteDeleteAsync();
        db.EmailVerificationTokens.Add(new EmailVerificationToken { UserId = user.UserId, TokenHash = Tokens.Sha256(token), CreatedAtUtc = now, ExpiresAtUtc = now + VerifyLifetime });
        await db.SaveChangesAsync();
        var link = AuthLinks.BaseUrl(_o, env, http) + "/pages/auth/verify-email.html#token=" + token;
        var body = $"Hello {user.FullName},\n\nConfirm your email to finish creating your CodeMentor AI account. The link works once and expires in {(int)VerifyLifetime.TotalHours} hours:\n\n{link}\n\nIf you did not create this account, ignore this email.";
        if (env.IsDevelopment()) log.LogInformation("DEV email confirmation link for {Email}: {Link}", user.Email, link);
        // Local development without a mail server: the email cannot arrive, so the same one-time link is shown on the sign-up screen instead.
        if (env.IsDevelopment() && !mail.Configured) http.Items["dev-confirmation-link"] = link;
        var to = user.Email;
        _ = Task.Run(async () => { try { await mail.SendAsync(to, "Confirm your CodeMentor AI email", body); } catch (Exception e) { log.LogError(e, "Confirmation email failed"); } });
    }

    public async Task VerifyEmailAsync(HttpContext http, string? token)
    {
        limiter.Hit("verify-ip:" + http.Connection.RemoteIpAddress, 30, TimeSpan.FromHours(1));
        var invalid = new ApiException(400, "invalid_token", "This confirmation link is invalid or has expired. Sign in to receive a new one.");
        if (string.IsNullOrWhiteSpace(token) || token.Length > 128) throw invalid;
        var hash = Tokens.Sha256(token); var now = DateTime.UtcNow;
        var row = await db.EmailVerificationTokens.AsNoTracking().FirstOrDefaultAsync(t => t.TokenHash == hash && t.UsedAtUtc == null && t.ExpiresAtUtc > now);
        if (row is null) { await AuditAsync(http, "email.verify", "failure", reason: "bad_token"); throw invalid; }
        if (await db.EmailVerificationTokens.Where(t => t.TokenId == row.TokenId && t.UsedAtUtc == null).ExecuteUpdateAsync(u => u.SetProperty(t => t.UsedAtUtc, now)) != 1) throw invalid;
        await db.UserCredentials.Where(c => c.UserId == row.UserId && c.EmailVerifiedAtUtc == null).ExecuteUpdateAsync(u => u.SetProperty(c => c.EmailVerifiedAtUtc, now));
        await AuditAsync(http, "email.verify", "success", row.UserId);
    }
}
