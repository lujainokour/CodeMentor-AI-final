using System.Net;
using System.Net.Mail;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Auth;

/// <summary>Single-use reset token. Only the SHA-256 of the emailed token is stored.</summary>
public class PasswordResetToken
{
    public long TokenId { get; set; }
    public int UserId { get; set; }
    public string TokenHash { get; set; } = null!;
    public DateTime CreatedAtUtc { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? UsedAtUtc { get; set; }
}

public sealed class EmailOptions
{
    /// <summary>SMTP host. Empty = no mail server: nothing is sent (the link is only logged in Development).</summary>
    public string Host { get; set; } = "";
    public int Port { get; set; } = 587;
    public string User { get; set; } = "";
    public string Password { get; set; } = "";
    public string From { get; set; } = "";
    public bool EnableSsl { get; set; } = true;
}

public interface IEmailSender
{
    Task SendAsync(string to, string subject, string textBody, CancellationToken ct = default);
    /// <summary>False when no mail server is set up: nothing can be delivered.</summary>
    bool Configured => true;
}

public sealed class SmtpEmailSender(IOptionsMonitor<EmailOptions> options, ILogger<SmtpEmailSender> log) : IEmailSender
{
    public bool Configured => !string.IsNullOrWhiteSpace(options.CurrentValue.Host) && !string.IsNullOrWhiteSpace(options.CurrentValue.From);
    public async Task SendAsync(string to, string subject, string textBody, CancellationToken ct = default)
    {
        var o = options.CurrentValue;
        if (string.IsNullOrWhiteSpace(o.Host) || string.IsNullOrWhiteSpace(o.From))
        {
            // The body is never logged here: it holds a live reset link.
            log.LogWarning("Email is not configured (Email:Host / Email:From). A message to {To} was not sent.", to);
            return;
        }
        using var client = new SmtpClient(o.Host, o.Port) { EnableSsl = o.EnableSsl, Credentials = string.IsNullOrEmpty(o.User) ? null : new NetworkCredential(o.User, o.Password) };
        using var msg = new MailMessage(o.From, to, subject, textBody);
        await client.SendMailAsync(msg, ct);
    }
}

/// <summary>Forgot / reset password. The answer to "forgot" never reveals whether the email has an account.</summary>
public sealed class PasswordResetService(ApplicationDbContext db, AuthService auth, IOptions<AuthOptions> options, RateLimiter limiter, IEmailSender mail, IWebHostEnvironment env, ILogger<PasswordResetService> log)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(30);

    public async Task RequestAsync(HttpContext http, string? emailRaw)
    {
        var email = (emailRaw ?? "").Trim().ToLowerInvariant();
        limiter.Hit("forgot-ip:" + http.Connection.RemoteIpAddress, 10, TimeSpan.FromHours(1));
        limiter.Hit("forgot-email:" + email, 3, TimeSpan.FromHours(1));
        if (email.Length is 0 or > 254) throw new ApiException(400, "invalid_email", "Enter a valid email address.");
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email && u.AccountStatus == "Enabled");
        if (user is null) { await auth.AuditAsync(http, "password.forgot", "ignored", reason: "unknown_email"); return; }

        var now = DateTime.UtcNow; var token = Tokens.Random(32);
        await db.PasswordResetTokens.Where(t => t.UserId == user.UserId && t.UsedAtUtc == null).ExecuteDeleteAsync();
        db.PasswordResetTokens.Add(new PasswordResetToken { UserId = user.UserId, TokenHash = Tokens.Sha256(token), CreatedAtUtc = now, ExpiresAtUtc = now + Lifetime });
        await db.SaveChangesAsync();
        await auth.AuditAsync(http, "password.forgot", "success", user.UserId);

        var link = BaseUrl(http) + "/pages/auth/reset-password#token=" + token;
        var body = $"Hello {user.FullName},\n\nUse this link to choose a new CodeMentor AI password. It works once and expires in {(int)Lifetime.TotalMinutes} minutes:\n\n{link}\n\nIf you did not ask for this, ignore this email: your password stays the same.";
        if (env.IsDevelopment()) log.LogInformation("DEV password reset link for {Email}: {Link}", email, link);
        var to = user.Email;
        // Sent in the background so response time does not reveal whether the account exists.
        _ = Task.Run(async () => { try { await mail.SendAsync(to, "Reset your CodeMentor AI password", body); } catch (Exception e) { log.LogError(e, "Reset email failed"); } });
    }

    public async Task ResetAsync(HttpContext http, string? token, string? newPassword)
    {
        limiter.Hit("reset-ip:" + http.Connection.RemoteIpAddress, 20, TimeSpan.FromHours(1));
        if (!PasswordRules.Valid(newPassword)) throw new ApiException(400, "weak_password", $"Use a password between {PasswordRules.Min} and {PasswordRules.Max} characters.");
        var invalid = new ApiException(400, "invalid_token", "This reset link is invalid or has expired. Request a new one.");
        if (string.IsNullOrWhiteSpace(token) || token.Length > 128) throw invalid;
        var hash = Tokens.Sha256(token); var now = DateTime.UtcNow;
        var row = await db.PasswordResetTokens.AsNoTracking().FirstOrDefaultAsync(t => t.TokenHash == hash && t.UsedAtUtc == null && t.ExpiresAtUtc > now);
        if (row is null) { await auth.AuditAsync(http, "password.reset", "failure", reason: "bad_token"); throw invalid; }
        // Claim the token atomically so two simultaneous requests cannot both use it.
        if (await db.PasswordResetTokens.Where(t => t.TokenId == row.TokenId && t.UsedAtUtc == null).ExecuteUpdateAsync(u => u.SetProperty(t => t.UsedAtUtc, now)) != 1) throw invalid;
        var cred = await db.UserCredentials.Include(c => c.User).FirstOrDefaultAsync(c => c.UserId == row.UserId);
        if (cred is null || cred.User.AccountStatus != "Enabled") throw invalid;
        cred.PasswordHash = PasswordHasher.Hash(newPassword!); cred.UpdatedAtUtc = now; cred.EmailVerifiedAtUtc ??= now;   // opening the emailed link proves the address
        await db.SaveChangesAsync();
        await db.UserSessions.Where(s => s.UserId == row.UserId).ExecuteDeleteAsync();   // sign out every device
        await db.PasswordResetTokens.Where(t => t.UserId == row.UserId && t.UsedAtUtc == null).ExecuteDeleteAsync();
        await auth.AuditAsync(http, "password.reset", "success", row.UserId);
    }

    private string BaseUrl(HttpContext http)
    {
        return AuthLinks.BaseUrl(options.Value, env, http);
    }
}

public sealed record ForgotPasswordRequest(string? Email);
public sealed record ResetPasswordRequest(string? Token, string? NewPassword);
public sealed record VerifyEmailRequest(string? Token);
