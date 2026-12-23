using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using CodeMentorAI.Mvc.Data;

namespace CodeMentorAI.Mvc.Tests;

[CollectionDefinition("app")]
public sealed class AppCollection : ICollectionFixture<AppFactory> { }

[Collection("app")]
public sealed class RequestGuardTests(AppFactory app)
{
    [Theory]
    [InlineData("/api/student/records")]
    [InlineData("/api/platform/state")]
    [InlineData("/api/admin/analytics")]
    [InlineData("/api/assistant/status")]
    [InlineData("/api/company/state")]
    public async Task Protected_api_needs_a_session(string path)
    {
        var r = await app.NewClient().GetAsync(path);
        Assert.Equal(HttpStatusCode.Unauthorized, r.Status);
        Assert.Equal("not_signed_in", r.ErrorCode);
    }

    [Fact]
    public async Task Post_without_origin_is_blocked()
    {
        var r = await app.NewClient().PostAsync("/api/auth/login", new { email = "a@b.co", password = "x" }, origin: "");
        Assert.Equal(HttpStatusCode.Forbidden, r.Status);
        Assert.Equal("bad_origin", r.ErrorCode);
    }

    [Fact]
    public async Task Post_from_another_origin_is_blocked()
    {
        var r = await app.NewClient().PostAsync("/api/auth/login", new { email = "a@b.co", password = "x" }, origin: "http://evil.example");
        Assert.Equal("bad_origin", r.ErrorCode);
    }

    [Fact]
    public async Task Post_must_be_json()
    {
        var r = await app.NewClient().PostAsync("/api/auth/login", rawJson: "email=a", contentType: "text/plain");
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, r.Status);
    }

    [Theory]
    [InlineData("{bad")]
    [InlineData("")]
    public async Task Broken_json_is_a_400_not_a_500(string raw)
    {
        var r = await app.NewClient().PostAsync("/api/auth/login", rawJson: raw);
        Assert.Equal(HttpStatusCode.BadRequest, r.Status);
        Assert.Equal("invalid_request", r.ErrorCode);
    }

    [Fact]
    public async Task Responses_carry_security_headers()
    {
        var r = await app.NewClient().GetAsync("/api/health");
        Assert.Contains("default-src 'self'", r.Raw.Headers.GetValues("Content-Security-Policy").Single());
        Assert.Equal("SAMEORIGIN", r.Raw.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("nosniff", r.Raw.Headers.GetValues("X-Content-Type-Options").Single());
    }
}

[Collection("app")]
public sealed class SignupAndLoginTests(AppFactory app)
{
    [Fact]
    public async Task Signup_waits_for_email_confirmation_and_opens_no_session()
    {
        var email = AppFactory.NewEmail();
        var c = app.NewClient();
        var r = await c.PostAsync("/api/auth/signup", new { role = "student", email, name = "New Student", age = 19, password = AppFactory.Password });
        Assert.Equal(HttpStatusCode.Accepted, r.Status);
        Assert.False(r.Raw.Headers.Contains("Set-Cookie"));
        Assert.Null(await c.SignedInEmailAsync());
    }

    [Fact]
    public async Task Login_is_refused_until_the_email_is_confirmed_then_works()
    {
        var email = AppFactory.NewEmail();
        var c = app.NewClient();
        await c.PostAsync("/api/auth/signup", new { role = "student", email, name = "New Student", age = 19, password = AppFactory.Password });

        var early = await c.LoginAsync(email);
        Assert.Equal(HttpStatusCode.Forbidden, early.Status);
        Assert.Equal("email_not_verified", early.ErrorCode);

        var token = await app.Mail.TokenAsync(email, "Confirm");   // the refused login mailed a fresh link
        Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/auth/verify-email", new { token })).Status);
        Assert.Equal(HttpStatusCode.OK, (await c.LoginAsync(email)).Status);
        Assert.Equal(email, await c.SignedInEmailAsync());
    }

    [Fact]
    public async Task Confirmation_link_works_once()
    {
        var email = AppFactory.NewEmail();
        var c = app.NewClient();
        await c.PostAsync("/api/auth/signup", new { role = "student", email, name = "New Student", age = 19, password = AppFactory.Password });
        var token = await app.Mail.TokenAsync(email, "Confirm");
        Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/auth/verify-email", new { token })).Status);
        var again = await c.PostAsync("/api/auth/verify-email", new { token });
        Assert.Equal("invalid_token", again.ErrorCode);
    }

    [Fact]
    public async Task Wrong_confirmation_token_is_rejected()
    {
        var r = await app.NewClient().PostAsync("/api/auth/verify-email", new { token = "not-a-real-token" });
        Assert.Equal("invalid_token", r.ErrorCode);
    }

    [Fact]
    public async Task Signup_validates_input()
    {
        var c = app.NewClient();
        var good = new { role = "student", email = AppFactory.NewEmail(), name = "Valid Name", age = 20, password = AppFactory.Password };
        Assert.Equal("weak_password", (await c.PostAsync("/api/auth/signup", new { good.role, good.email, good.name, good.age, password = "short" })).ErrorCode);
        Assert.Equal("invalid_email", (await c.PostAsync("/api/auth/signup", new { good.role, email = "not-an-email", good.name, good.age, good.password })).ErrorCode);
        Assert.Equal("invalid_age", (await c.PostAsync("/api/auth/signup", new { good.role, good.email, good.name, age = 0, good.password })).ErrorCode);
        Assert.Equal("invalid_name", (await c.PostAsync("/api/auth/signup", new { good.role, good.email, name = "x", good.age, good.password })).ErrorCode);
        Assert.Equal("reserved_email", (await c.PostAsync("/api/auth/signup", new { good.role, email = "student@example.com", good.name, good.age, good.password })).ErrorCode);
    }

    [Theory]
    [InlineData("admin")]
    [InlineData("teacher")]
    [InlineData("superuser")]
    public async Task Signup_cannot_create_privileged_roles(string role)
    {
        var r = await app.NewClient().PostAsync("/api/auth/signup", new { role, email = AppFactory.NewEmail(), name = "Sneaky User", age = 30, password = AppFactory.Password });
        Assert.Equal(HttpStatusCode.BadRequest, r.Status);
        Assert.Equal("invalid_role", r.ErrorCode);
    }

    [Fact]
    public async Task Duplicate_email_is_rejected()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var r = await app.NewClient().PostAsync("/api/auth/signup", new { role = "student", email = email.ToUpperInvariant(), name = "Second Try", age = 20, password = AppFactory.Password });
        Assert.Equal(HttpStatusCode.Conflict, r.Status);
    }

    [Fact]
    public async Task Wrong_password_and_unknown_email_look_identical()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var wrong = await app.NewClient().LoginAsync(email, "Wrong-Password-123");
        var unknown = await app.NewClient().LoginAsync(AppFactory.NewEmail("ghost"), "Wrong-Password-123");
        Assert.Equal(HttpStatusCode.Unauthorized, wrong.Status);
        Assert.Equal(wrong.Body!["error"]!["message"]!.ToString(), unknown.Body!["error"]!["message"]!.ToString());
    }

    [Fact]
    public async Task Wrong_page_with_the_right_password_names_the_right_page()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var r = await app.NewClient().LoginAsync(email, role: "admin");
        Assert.Equal(HttpStatusCode.Conflict, r.Status);
        Assert.Equal("use_student_login", r.ErrorCode);
        var wrong = await app.NewClient().LoginAsync(email, "Wrong-Password-123", role: "admin");   // a wrong password never reveals the account type
        Assert.Equal("invalid_credentials", wrong.ErrorCode);
    }

    [Fact]
    public async Task Repeated_failures_are_rate_limited()
    {
        using var strict = app.WithWebHostBuilder(b => b.UseSetting("Auth:RateLimitScale", "1"));   // own limiter, default limits
        var c = new Client(strict.CreateClient(new() { BaseAddress = new Uri("http://localhost") }));
        var email = AppFactory.NewEmail("brute");
        HttpStatusCode last = 0;
        for (var i = 0; i < 12; i++) last = (await c.LoginAsync(email, "Wrong-Password-123")).Status;
        Assert.Equal(HttpStatusCode.TooManyRequests, last);
    }
}

[Collection("app")]
public sealed class SessionTests(AppFactory app)
{
    private async Task<(Client Client, string Email)> SignedInStudent()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = app.NewClient();
        Assert.Equal(HttpStatusCode.OK, (await c.LoginAsync(email)).Status);
        return (c, email);
    }

    [Fact]
    public async Task Session_cookie_is_http_only_and_same_site_strict()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var r = await app.NewClient().LoginAsync(email);
        var cookie = r.Raw.Headers.GetValues("Set-Cookie").Single(x => x.StartsWith("cm_session="));
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Logout_ends_the_session_on_the_server()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = app.NewClient();
        var login = await c.LoginAsync(email);
        var cookie = login.Raw.Headers.GetValues("Set-Cookie").Single(x => x.StartsWith("cm_session=")).Split(';')[0];

        Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/auth/logout")).Status);

        // Replaying the old cookie must not work: the row is gone, not just the browser copy.
        using var replay = app.CreateClient(new() { BaseAddress = new Uri("http://localhost"), HandleCookies = false });
        replay.DefaultRequestHeaders.Add("Cookie", cookie);
        var status = await new Client(replay).GetAsync("/api/auth/status");
        Assert.Null(status.Body!["user"]);
    }

    [Fact]
    public async Task Every_login_gets_a_new_session_token()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var a = await app.NewClient().LoginAsync(email);
        var b = await app.NewClient().LoginAsync(email);
        string Token(Reply r) => r.Raw.Headers.GetValues("Set-Cookie").Single(x => x.StartsWith("cm_session=")).Split(';')[0];
        Assert.NotEqual(Token(a), Token(b));
    }

    [Fact]
    public async Task State_changing_calls_need_the_csrf_token()
    {
        var (c, _) = await SignedInStudent();
        var without = await c.PostAsync("/api/auth/change-password", new { currentPassword = AppFactory.Password, newPassword = "Another-Strong-Pass-9" });
        Assert.Equal(HttpStatusCode.Forbidden, without.Status);
        Assert.Equal("bad_csrf", without.ErrorCode);
        c.Csrf = "wrong-token";
        Assert.Equal("bad_csrf", (await c.PostAsync("/api/auth/change-password", new { currentPassword = AppFactory.Password, newPassword = "Another-Strong-Pass-9" }, withCsrf: true)).ErrorCode);
    }

    [Fact]
    public async Task Changing_the_password_signs_out_other_devices()
    {
        var (a, email) = await SignedInStudent();
        var b = app.NewClient();
        await b.LoginAsync(email);
        Assert.Equal(email, await b.SignedInEmailAsync());

        const string next = "Another-Strong-Pass-9";
        var change = await a.PostAsync("/api/auth/change-password", new { currentPassword = AppFactory.Password, newPassword = next }, withCsrf: true);
        Assert.Equal(HttpStatusCode.OK, change.Status);

        Assert.Equal(email, await a.SignedInEmailAsync());   // the device that changed it stays in
        Assert.Null(await b.SignedInEmailAsync());           // the other one is out
        Assert.Equal(HttpStatusCode.Unauthorized, (await app.NewClient().LoginAsync(email)).Status);   // old password is dead
        Assert.Equal(HttpStatusCode.OK, (await app.NewClient().LoginAsync(email, next)).Status);
    }

    [Fact]
    public async Task Change_password_needs_the_current_password()
    {
        var (c, _) = await SignedInStudent();
        var r = await c.PostAsync("/api/auth/change-password", new { currentPassword = "Not-My-Password-1", newPassword = "Another-Strong-Pass-9" }, withCsrf: true);
        Assert.Equal(HttpStatusCode.Unauthorized, r.Status);
    }

    [Fact]
    public async Task Idle_sessions_expire()
    {
        var (c, email) = await SignedInStudent();
        await app.WithDb(async db =>
        {
            await db.UserSessions.Where(s => s.User.Email == email).ExecuteUpdateAsync(u => u.SetProperty(s => s.LastSeenAtUtc, DateTime.UtcNow.AddHours(-3)));
            return 0;
        });
        Assert.Null(await c.SignedInEmailAsync());
    }

    [Fact]
    public async Task Sessions_expire_after_the_absolute_limit()
    {
        var (c, email) = await SignedInStudent();
        await app.WithDb(async db =>
        {
            await db.UserSessions.Where(s => s.User.Email == email).ExecuteUpdateAsync(u => u.SetProperty(s => s.ExpiresAtUtc, DateTime.UtcNow.AddMinutes(-1)));
            return 0;
        });
        Assert.Null(await c.SignedInEmailAsync());
    }

    [Fact]
    public async Task Suspending_an_account_stops_its_session_and_new_logins()
    {
        var (c, email) = await SignedInStudent();
        await app.WithDb(async db =>
        {
            await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(u => u.SetProperty(x => x.AccountStatus, "Suspended"));
            return 0;
        });
        Assert.Null(await c.SignedInEmailAsync());
        var again = await app.NewClient().LoginAsync(email);
        Assert.Equal(HttpStatusCode.Forbidden, again.Status);
        Assert.Equal("account_suspended", again.ErrorCode);
    }
}

[Collection("app")]
public sealed class PasswordResetTests(AppFactory app)
{
    private const string Next = "Brand-New-Password-42";

    [Fact]
    public async Task Forgot_password_answers_the_same_for_known_and_unknown_emails()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var known = await app.NewClient().PostAsync("/api/auth/forgot-password", new { email });
        var unknown = await app.NewClient().PostAsync("/api/auth/forgot-password", new { email = AppFactory.NewEmail("nobody") });
        Assert.Equal(HttpStatusCode.OK, known.Status);
        Assert.Equal(known.Body!.ToJsonString(), unknown.Body!.ToJsonString());
    }

    [Fact]
    public async Task Unknown_email_gets_no_mail()
    {
        var ghost = AppFactory.NewEmail("ghost");
        await app.NewClient().PostAsync("/api/auth/forgot-password", new { email = ghost });
        await Task.Delay(300);
        Assert.Equal(0, app.Mail.Count(ghost));
    }

    [Fact]
    public async Task Reset_link_changes_the_password_signs_everyone_out_and_works_once()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var device = app.NewClient();
        await device.LoginAsync(email);

        var c = app.NewClient();
        await c.PostAsync("/api/auth/forgot-password", new { email });
        var token = await app.Mail.TokenAsync(email, "Reset");

        var ok = await c.PostAsync("/api/auth/reset-password", new { token, newPassword = Next });
        Assert.Equal(HttpStatusCode.OK, ok.Status);

        Assert.Null(await device.SignedInEmailAsync());   // existing sessions are gone
        Assert.Equal(HttpStatusCode.Unauthorized, (await app.NewClient().LoginAsync(email)).Status);
        Assert.Equal(HttpStatusCode.OK, (await app.NewClient().LoginAsync(email, Next)).Status);

        var reuse = await c.PostAsync("/api/auth/reset-password", new { token, newPassword = "Yet-Another-Password-7" });
        Assert.Equal("invalid_token", reuse.ErrorCode);
    }

    [Fact]
    public async Task A_newer_link_replaces_the_older_one()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = app.NewClient();
        await c.PostAsync("/api/auth/forgot-password", new { email });
        var first = await app.Mail.TokenAsync(email, "Reset");
        await c.PostAsync("/api/auth/forgot-password", new { email });
        await Task.Delay(300);
        var second = await app.Mail.TokenAsync(email, "Reset");
        Assert.NotEqual(first, second);
        Assert.Equal("invalid_token", (await c.PostAsync("/api/auth/reset-password", new { token = first, newPassword = Next })).ErrorCode);
        Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/auth/reset-password", new { token = second, newPassword = Next })).Status);
    }

    [Fact]
    public async Task Expired_links_are_rejected()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = app.NewClient();
        await c.PostAsync("/api/auth/forgot-password", new { email });
        var token = await app.Mail.TokenAsync(email, "Reset");
        await app.WithDb(async db =>
        {
            await db.PasswordResetTokens.ExecuteUpdateAsync(u => u.SetProperty(t => t.ExpiresAtUtc, DateTime.UtcNow.AddMinutes(-1)));
            return 0;
        });
        Assert.Equal("invalid_token", (await c.PostAsync("/api/auth/reset-password", new { token, newPassword = Next })).ErrorCode);
    }

    [Fact]
    public async Task Reset_rejects_weak_passwords_and_junk_tokens()
    {
        var c = app.NewClient();
        Assert.Equal("weak_password", (await c.PostAsync("/api/auth/reset-password", new { token = "x", newPassword = "short" })).ErrorCode);
        Assert.Equal("invalid_token", (await c.PostAsync("/api/auth/reset-password", new { token = "junk", newPassword = Next })).ErrorCode);
        Assert.Equal("invalid_token", (await c.PostAsync("/api/auth/reset-password", new { token = new string('a', 500), newPassword = Next })).ErrorCode);
    }

    [Fact]
    public async Task Tokens_are_stored_hashed()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        await app.NewClient().PostAsync("/api/auth/forgot-password", new { email });
        var token = await app.Mail.TokenAsync(email, "Reset");
        var stored = await app.WithDb(db => db.PasswordResetTokens.Select(t => t.TokenHash).ToListAsync());
        Assert.DoesNotContain(token, stored);
    }
}

[Collection("app")]
public sealed class RoleAccessTests(AppFactory app)
{
    [Fact]
    public async Task Student_cannot_use_admin_api()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = app.NewClient();
        await c.LoginAsync(email);
        var r = await c.GetAsync("/api/admin/analytics");
        Assert.Equal(HttpStatusCode.Forbidden, r.Status);
        Assert.Equal("forbidden", r.ErrorCode);
    }

    [Fact]
    public async Task Admin_can_use_admin_api()
    {
        var email = AppFactory.NewEmail("admin");
        await app.CreateAccountAsync(email, "Admin");
        var c = app.NewClient();
        Assert.Equal(HttpStatusCode.OK, (await c.LoginAsync(email, role: "admin")).Status);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/api/admin/analytics")).Status);
    }

    [Fact]
    public async Task Student_cannot_use_assistant_admin_tool()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = app.NewClient();
        await c.LoginAsync(email);
        var r = await c.PostAsync("/api/assistant/tool", new { tool = "learning-insights" }, withCsrf: true);
        Assert.Equal(HttpStatusCode.Forbidden, r.Status);
    }

    [Theory]
    [InlineData("/pages/admin/admin-dashboard", "admin-login")]
    [InlineData("/pages/teacher/teacher-students", "teacher-login")]
    [InlineData("/pages/company/company-jobs", "company-login")]
    public async Task Role_pages_redirect_visitors_to_their_login(string page, string login)
    {
        var r = await app.NewClient(follow: false).GetAsync(page);
        Assert.Equal(HttpStatusCode.Redirect, r.Status);
        Assert.Contains("/pages/auth/" + login, r.Raw.Headers.Location!.ToString());
    }

    [Fact]
    public async Task A_student_session_does_not_open_the_admin_pages()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = app.NewClient(follow: false);
        await c.LoginAsync(email);
        var r = await c.GetAsync("/pages/admin/admin-dashboard");
        Assert.Equal(HttpStatusCode.Redirect, r.Status);
    }

    [Fact]
    public async Task Admin_session_opens_the_admin_pages()
    {
        var email = AppFactory.NewEmail("admin");
        await app.CreateAccountAsync(email, "Admin");
        var c = app.NewClient(follow: false);
        await c.LoginAsync(email, role: "admin");
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/pages/admin/admin-dashboard")).Status);
    }

    [Fact]
    public async Task Public_pages_stay_public()
    {
        foreach (var p in new[] { "/", "/pages/auth/login", "/pages/auth/forgot-password" })
            Assert.Equal(HttpStatusCode.OK, (await app.NewClient(follow: false).GetAsync(p)).Status);
    }

    [Theory]
    [InlineData("/pages/auth/login.html", "/pages/auth/login")]
    [InlineData("/pages/student/lesson.html?lesson=a-1&x=%26", "/pages/student/lesson?lesson=a-1&x=%26")]
    [InlineData("/index.html", "/")]
    public async Task Old_html_addresses_redirect_to_the_clean_page(string old, string clean)
    {
        var r = await app.NewClient(follow: false).GetAsync(old);
        Assert.Equal(HttpStatusCode.Redirect, r.Status);
        Assert.Equal(clean, r.Raw.Headers.Location!.OriginalString);
    }
}
