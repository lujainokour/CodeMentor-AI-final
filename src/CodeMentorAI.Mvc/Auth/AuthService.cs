using CodeMentorAI.Mvc.Data.Entities;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Auth;

public sealed record SessionInfo(long SessionId, int UserId, string Csrf, DateTime ReauthAtUtc);
public sealed record PublicUser(Guid Id, string Email, string Name, string Role, int? Age);

/// <summary>Per-request authentication state, filled by <see cref="SessionMiddleware"/>.</summary>
public sealed class CurrentSession { public SessionInfo? Session { get; set; } public User? User { get; set; } public Guid? PublicId { get; set; } }

public sealed partial class AuthService(ApplicationDbContext db, IOptions<AuthOptions> options, RateLimiter limiter, CurrentSession current, IEmailSender mail, IWebHostEnvironment env, ILogger<AuthService> log, IOptions<FeatureOptions> features)
{
    private readonly AuthOptions _o = options.Value;
    [GeneratedRegex(@"^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$")] private static partial Regex EmailRegex();
    private static readonly string[] Reserved = ["student@example.com", "admin@example.com", "company@example.com"];

    public static string ApiRole(string roleCode) => roleCode.ToLowerInvariant();
    public static PublicUser ToPublic(User u, Guid publicId) => new(publicId, u.Email, u.FullName, ApiRole(u.RoleCode), u.ReportedAge);

    public async Task AuditAsync(HttpContext http, string evt, string outcome, int? userId = null, string? reason = null)
    {
        try
        {
            var ip = http.Connection.RemoteIpAddress?.ToString() ?? "";
            db.AuthAudit.Add(new AuthAuditEntry
            {
                UserId = userId, Event = evt, Outcome = outcome, Reason = reason, CreatedAtUtc = DateTime.UtcNow,
                IpHash = ip.Length > 0 ? Tokens.Sha256("cm-audit" + ip)[..22] : null,
                UserAgent = http.Request.Headers.UserAgent.ToString() is { Length: > 0 } ua ? ua[..Math.Min(160, ua.Length)] : null
            });
            await db.SaveChangesAsync();
        }
        catch { /* the audit log never breaks sign-in */ }
    }

    private static string CleanName(string? v, int max) => v is null ? "" : Regex.Replace(Regex.Replace(v, @"[\u0000-\u001f\u007f]", ""), @"\s+", " ").Trim() is var s && s.Length > max ? s[..max] : Regex.Replace(Regex.Replace(v, @"[\u0000-\u001f\u007f]", ""), @"\s+", " ").Trim();

    /// <summary>Always issues a brand-new session (fixation defence) and removes the one the browser held.</summary>
    public async Task<string> StartSessionAsync(HttpContext http, User user, string method)
    {
        var now = DateTime.UtcNow; var token = Tokens.Random(32);
        if (current.Session is { } old) await db.UserSessions.Where(s => s.SessionId == old.SessionId).ExecuteDeleteAsync();
        await db.UserSessions.Where(s => s.ExpiresAtUtc <= now || s.LastSeenAtUtc <= now.AddMinutes(-_o.SessionIdleMinutes)).ExecuteDeleteAsync();
        var row = new UserSession
        {
            TokenHash = Tokens.Sha256(token), UserId = user.UserId, CsrfToken = Tokens.Random(24), AuthMethod = method,
            CreatedAtUtc = now, LastSeenAtUtc = now, ExpiresAtUtc = now.AddMinutes(_o.SessionAbsoluteMinutes), ReauthAtUtc = now
        };
        db.UserSessions.Add(row); await db.SaveChangesAsync();
        http.Response.Cookies.Append(_o.SessionCookie, token, CookieOptions(TimeSpan.FromMinutes(_o.SessionAbsoluteMinutes)));
        current.Session = new SessionInfo(row.SessionId, user.UserId, row.CsrfToken, row.ReauthAtUtc);
        return row.CsrfToken;
    }

    public CookieOptions CookieOptions(TimeSpan maxAge) => new() { Path = "/", HttpOnly = true, SameSite = SameSiteMode.Strict, Secure = _o.SecureCookies, MaxAge = maxAge };
    public void ClearCookie(HttpContext http) => http.Response.Cookies.Append(_o.SessionCookie, "", CookieOptions(TimeSpan.Zero));

    public async Task<(PublicUser User, string? Csrf)> SignupAsync(HttpContext http, SignupRequest r)
    {
        limiter.Hit("signup:" + http.Connection.RemoteIpAddress, 10, TimeSpan.FromMinutes(60));
        var email = (r.Email ?? "").Trim().ToLowerInvariant(); var name = CleanName(r.Name, 160);
        var role = r.Role is "student" || (r.Role is "company" && features.Value.Preview) ? r.Role : throw new ApiException(400, "invalid_role", "This account type cannot be created here.");
        if (!EmailRegex().IsMatch(email) || email.Length > 254) throw new ApiException(400, "invalid_email", "Enter a valid email address.");
        if (name.Length < 2) throw new ApiException(400, "invalid_name", "Enter your name.");
        if (role == "student" && r.Age is not (>= 1 and <= 120)) throw new ApiException(400, "invalid_age", "Enter a valid age.");
        if (!PasswordRules.Valid(r.Password)) throw new ApiException(400, "weak_password", $"Use a password between {PasswordRules.Min} and {PasswordRules.Max} characters.");
        if (Reserved.Contains(email)) throw new ApiException(400, "reserved_email", "Use your own email address. Sample account addresses are reserved.");
        var hash = PasswordHasher.Hash(r.Password!);
        if (await db.Users.AnyAsync(u => u.Email == email))
        {
            await AuditAsync(http, "signup", "failure", reason: "exists");
            throw new ApiException(409, "account_exists", "An account with this email already exists. Sign in instead.");
        }
        var now = DateTime.UtcNow;
        var user = new User { Email = email, FullName = name, RoleCode = role == "student" ? "Student" : "Company", AccountStatus = "Enabled", CreatedAtUtc = now };
        if (role == "student") { user.ReportedAge = (byte)r.Age!.Value; user.AgeRecordedAtUtc = now; }
        var cred = new UserCredential { User = user, PublicId = Guid.NewGuid(), PasswordHash = hash, WebAuthnUserId = Tokens.Random(32), UpdatedAtUtc = now };
        db.UserCredentials.Add(cred);
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException) { throw new ApiException(409, "account_exists", "An account with this email already exists. Sign in instead."); }
        if (VerificationRequired)
        {
            await SendVerificationAsync(http, user);
            await AuditAsync(http, "signup", "success", user.UserId, "verification_sent");
            return (ToPublic(user, cred.PublicId), null);   // no session until the email is confirmed
        }
        var csrf = await StartSessionAsync(http, user, "signup");
        await AuditAsync(http, "signup", "success", user.UserId);
        return (ToPublic(user, cred.PublicId), csrf);
    }

    public async Task<(PublicUser User, string Csrf)> LoginAsync(HttpContext http, LoginRequest r)
    {
        var email = (r.Email ?? "").Trim().ToLowerInvariant();
        limiter.Hit("login-ip:" + http.Connection.RemoteIpAddress, 30, TimeSpan.FromMinutes(15));
        limiter.Hit("login-email:" + email, 10, TimeSpan.FromMinutes(15));
        var cred = EmailRegex().IsMatch(email) ? await db.UserCredentials.Include(c => c.User).FirstOrDefaultAsync(c => c.User.Email == email) : null;
        var valid = cred is not null ? PasswordHasher.Verify(r.Password ?? "", cred.PasswordHash) : PasswordHasher.DummyVerify(r.Password);
        if (!valid)
        {
            await AuditAsync(http, "login.password", "failure", cred?.UserId, "bad_credentials");
            throw new ApiException(401, "invalid_credentials", "Email or password is incorrect.");
        }
        // Right password on the wrong sign-in page (e.g. the admin account on the student page): say which page to use.
        // Only someone who already knows the password learns the account type, so roles still cannot be probed.
        var role = ApiRole(cred!.User.RoleCode);
        if (r.Role is not null && r.Role != role)
        {
            await AuditAsync(http, "login.password", "failure", cred.UserId, "role_mismatch");
            var page = role switch { "admin" => "admin sign-in page", "company" => "company sign-in page", _ => "student sign-in page" };
            throw new ApiException(409, "use_" + role + "_login", $"This is a{(role == "admin" ? "n" : "")} {role} account. Use the {page}.");
        }
        if (cred!.User.AccountStatus != "Enabled")
        {
            await AuditAsync(http, "login.password", "blocked", cred.UserId, "suspended");
            throw new ApiException(403, "account_suspended", "This account is suspended. Contact the CodeMentor AI administrator.");
        }
        if (VerificationRequired && cred.EmailVerifiedAtUtc is null)
        {
            // The password was right, so it is safe to send a fresh link (at most 3 per hour per address).
            try { limiter.Hit("verify-resend:" + email, 3, TimeSpan.FromHours(1)); await SendVerificationAsync(http, cred.User); } catch (ApiException) { }
            await AuditAsync(http, "login.password", "blocked", cred.UserId, "unverified");
            throw new ApiException(403, "email_not_verified", "Confirm your email first. We sent a new confirmation link to your inbox.");
        }
        var csrf = await StartSessionAsync(http, cred.User, "password");
        await AuditAsync(http, "login.password", "success", cred.UserId);
        return (ToPublic(cred.User, cred.PublicId), csrf);
    }

    public async Task LogoutAsync(HttpContext http)
    {
        if (current.Session is { } s)
        {
            await db.UserSessions.Where(x => x.SessionId == s.SessionId).ExecuteDeleteAsync();
            await AuditAsync(http, "logout", "success", s.UserId);
        }
        ClearCookie(http);
    }

    public async Task<DateTime> ReauthAsync(HttpContext http, string? password)
    {
        var s = current.Session!; limiter.Hit("reauth:" + s.SessionId, 8, TimeSpan.FromMinutes(15));
        var cred = await db.UserCredentials.FirstAsync(c => c.UserId == s.UserId);
        if (!PasswordHasher.Verify(password ?? "", cred.PasswordHash))
        {
            await AuditAsync(http, "reauth", "failure", s.UserId, "bad_password");
            throw new ApiException(401, "invalid_password", "That password is incorrect.");
        }
        var now = DateTime.UtcNow;
        await db.UserSessions.Where(x => x.SessionId == s.SessionId).ExecuteUpdateAsync(u => u.SetProperty(x => x.ReauthAtUtc, now));
        await AuditAsync(http, "reauth", "success", s.UserId);
        return now.AddMinutes(_o.ReauthWindowMinutes);
    }

    public async Task<string> ChangePasswordAsync(HttpContext http, ChangePasswordRequest r)
    {
        var s = current.Session!; limiter.Hit("change-password:" + s.SessionId, 8, TimeSpan.FromMinutes(15));
        if (!PasswordRules.Valid(r.NewPassword)) throw new ApiException(400, "weak_password", $"Use a new password between {PasswordRules.Min} and {PasswordRules.Max} characters.");
        if (r.NewPassword == r.CurrentPassword) throw new ApiException(400, "same_password", "Choose a password different from your current one.");
        var cred = await db.UserCredentials.Include(c => c.User).FirstAsync(c => c.UserId == s.UserId);
        if (!PasswordHasher.Verify(r.CurrentPassword ?? "", cred.PasswordHash))
        {
            await AuditAsync(http, "password.change", "failure", s.UserId, "bad_password");
            throw new ApiException(401, "invalid_password", "Your current password is incorrect. Nothing was changed.");
        }
        cred.PasswordHash = PasswordHasher.Hash(r.NewPassword!); cred.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync();
        var csrf = await StartSessionAsync(http, cred.User, "password");
        var keep = current.Session!.SessionId;
        await db.UserSessions.Where(x => x.UserId == s.UserId && x.SessionId != keep).ExecuteDeleteAsync();  // sign out every other device
        await AuditAsync(http, "password.change", "success", s.UserId);
        return csrf;
    }

    /// <summary>The signed-in account changes its own display name (Users.FullName). Same cleaning as signup.</summary>
    public async Task<PublicUser> UpdateNameAsync(HttpContext http, string? requested)
    {
        var s = current.Session ?? throw new ApiException(401, "unauthenticated", "Sign in first.");
        var name = CleanName(requested, 160);
        if (name.Length < 2 || name.Length > 80) throw new ApiException(400, "invalid_name", "Enter a name between 2 and 80 characters.");
        var user = await db.Users.FirstAsync(u => u.UserId == s.UserId);
        if (user.FullName != name) { user.FullName = name; await db.SaveChangesAsync(); await AuditAsync(http, "profile.name", "success", s.UserId); }
        return ToPublic(user, current.PublicId ?? Guid.Empty);
    }

    public async Task<object> StatusAsync()
    {
        PublicUser? user = null; string? csrf = null; DateTime? reauthUntil = null;
        if (current.Session is { } s && current.User is { } u)
        {
            user = ToPublic(u, current.PublicId ?? Guid.Empty); csrf = s.Csrf;
            reauthUntil = s.ReauthAtUtc.AddMinutes(_o.ReauthWindowMinutes);
        }
        await Task.CompletedTask;
        return new
        {
            server = true, passkeys = false, user, csrfToken = csrf, passkeyCount = 0,
            reauthValidUntil = reauthUntil is null ? (long?)null : new DateTimeOffset(DateTime.SpecifyKind(reauthUntil.Value, DateTimeKind.Utc)).ToUnixTimeMilliseconds(),
            passwordRules = new { min = PasswordRules.Min, max = PasswordRules.Max }
        };
    }

    public long ReauthUntilMs(DateTime utc) => new DateTimeOffset(DateTime.SpecifyKind(utc, DateTimeKind.Utc)).ToUnixTimeMilliseconds();
}

public sealed record SignupRequest(string? Role, string? Email, string? Name, int? Age, string? Password);
public sealed record LoginRequest(string? Email, string? Password, string? Role);
public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);
public sealed record ReauthRequest(string? Password);
public sealed record UpdateProfileRequest(string? Name);
