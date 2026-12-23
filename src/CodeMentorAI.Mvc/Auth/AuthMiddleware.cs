using CodeMentorAI.Mvc.Data.Entities;
using CodeMentorAI.Mvc.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Auth;

/// <summary>Security headers, same-origin/JSON checks for state-changing API calls, JSON errors for /api.</summary>
public sealed class ApiSecurityMiddleware(RequestDelegate next, IOptions<AuthOptions> options, ILogger<ApiSecurityMiddleware> log, IWebHostEnvironment env)
{
    // unsafe-eval / wasm-unsafe-eval: the in-browser code runners (JavaScript worker, Pyodide) need them. Everything else is same-origin only.
    private readonly string _csp = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; "
        + (env.IsDevelopment() ? "connect-src 'self' wss://generativelanguage.googleapis.com ws://localhost:* wss://localhost:*; " : "connect-src 'self' wss://generativelanguage.googleapis.com; ")
        + "worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";

    // The checkout page alone may load PayPal's buttons and open PayPal's window.
    private const string PayPalHosts = "https://*.paypal.com https://*.paypalobjects.com";
    private static bool IsCheckout(PathString path) => path.StartsWithSegments("/pages/student/checkout") || path.StartsWithSegments("/pages/student/checkout.html");
    private static string WithPayPal(string csp) => csp.Replace("script-src 'self'", "script-src 'self' " + PayPalHosts).Replace("connect-src 'self'", "connect-src 'self' " + PayPalHosts)
        .Replace("img-src 'self'", "img-src 'self' " + PayPalHosts) + "; frame-src 'self' " + PayPalHosts;

    // Expected API errors (wrong password, validation, 403/404/409...) are thrown as ApiException and turned into JSON here.
    // This attribute tells the Visual Studio debugger (F5) that they are handled, so it no longer pauses the whole site on them.
    // Real bugs still break in the debugger: the catch-all below calls Debugger.BreakForUserUnhandledException.
    [System.Diagnostics.DebuggerDisableUserUnhandledExceptions]
    public async Task InvokeAsync(HttpContext http)
    {
        var h = http.Response.Headers;
        var checkout = IsCheckout(http.Request.Path);
        h["Content-Security-Policy"] = checkout ? WithPayPal(_csp) : _csp;
        h["X-Content-Type-Options"] = "nosniff";
        h["Referrer-Policy"] = "same-origin";
        h["X-Frame-Options"] = "SAMEORIGIN";   // the voice agent shows the site in a same-origin frame under the call screen
        h["Cross-Origin-Opener-Policy"] = checkout ? "same-origin-allow-popups" : "same-origin";
        // Only public runtime assets are readable by the opaque-origin Python sandbox; APIs retain origin and CSRF protection.
        if (http.Request.Path.StartsWithSegments("/vendor/pyodide"))
        {
            h["Access-Control-Allow-Origin"] = "*";
            h["Cross-Origin-Resource-Policy"] = "cross-origin";
        }
        // The shared voice assistant also runs on onboarding and public pages.
        // Same-origin permission allows the browser to ask; it never grants user consent.
        h["Permissions-Policy"] = "publickey-credentials-create=(self), publickey-credentials-get=(self), camera=(self), microphone=(self), geolocation=()";
        if (!http.Request.Path.StartsWithSegments("/api")) { await next(http); return; }
        h["Cache-Control"] = "no-store";
        try
        {
            var m = http.Request.Method;
            if (m is not ("GET" or "HEAD" or "OPTIONS"))
            {
                var origin = http.Request.Headers.Origin.ToString();
                if (origin.Length == 0 || !options.Value.Origins.Contains(origin, StringComparer.Ordinal)) throw new ApiException(403, "bad_origin", "This request was blocked. Reload the page and try again.");
                var hasBody = http.Request.ContentLength is > 0 || http.Request.Headers.ContainsKey("Transfer-Encoding");
                if ((hasBody || m != "DELETE") && !(http.Request.ContentType ?? "").StartsWith("application/json", StringComparison.OrdinalIgnoreCase))
                    throw new ApiException(415, "json_required", "Unsupported request format.");
            }
            await next(http);
        }
        catch (ApiException e) when (!http.Response.HasStarted)
        {
            http.Response.Clear(); http.Response.StatusCode = e.Status;
            if (e.RetryAfter is { } r) http.Response.Headers.RetryAfter = r.ToString();
            await http.Response.WriteAsJsonAsync(new { error = new { code = e.Code, message = e.Message, retryAfter = e.RetryAfter, devConfirmationLink = http.Items["dev-confirmation-link"] as string } });
        }
        catch (Exception e) when (!http.Response.HasStarted && DatabaseHealth.IsUnreachable(e))
        {
            // The database (LocalDB in development) is stopped or could not start: say so clearly instead of a generic 500.
            log.LogError(e, "Database unreachable while handling {Method} {Path}. In development run restart-localdb.cmd.", http.Request.Method, http.Request.Path);
            http.Response.Clear(); http.Response.StatusCode = 503; http.Response.Headers.RetryAfter = "5";
            await http.Response.WriteAsJsonAsync(new { error = new { code = "database_unavailable", message = DatabaseHealth.UserMessage, retryAfter = 5 } });
        }
        catch (Exception e) when (!http.Response.HasStarted)
        {
            System.Diagnostics.Debugger.BreakForUserUnhandledException(e);   // a real bug: still stop here when debugging
            log.LogError(e, "Unhandled API error on {Method} {Path}", http.Request.Method, http.Request.Path);
            http.Response.Clear(); http.Response.StatusCode = 500;
            await http.Response.WriteAsJsonAsync(new { error = new { code = "server_error", message = "Something went wrong on the server." } });
        }
    }
}

/// <summary>Resolves the session cookie into <see cref="CurrentSession"/> (idle and absolute expiry, suspended users rejected).</summary>
public sealed class SessionMiddleware(RequestDelegate next, IOptions<AuthOptions> options, ILogger<SessionMiddleware> log)
{
    public async Task InvokeAsync(HttpContext http, ApplicationDbContext db, CurrentSession current)
    {
        var o = options.Value;
        if (http.Request.Cookies.TryGetValue(o.SessionCookie, out var token) && token.Length > 0)
        {
            var hash = Tokens.Sha256(token); var now = DateTime.UtcNow;
            var row = await db.UserSessions.Include(s => s.User).FirstOrDefaultAsync(s => s.TokenHash == hash);
            if (row is not null && row.ExpiresAtUtc > now && row.LastSeenAtUtc.AddMinutes(o.SessionIdleMinutes) > now && row.User.AccountStatus == "Enabled")
            {
                if (now - row.LastSeenAtUtc > TimeSpan.FromMinutes(1)) { row.LastSeenAtUtc = now; await db.SaveChangesAsync(); }
                current.Session = new SessionInfo(row.SessionId, row.UserId, row.CsrfToken, row.ReauthAtUtc);
                current.User = row.User;
                current.PublicId = await db.UserCredentials.Where(c => c.UserId == row.UserId).Select(c => (Guid?)c.PublicId).FirstOrDefaultAsync();
            }
            else
            {
                // Diagnostics: why a browser was signed out (no secrets are logged).
                log.LogWarning("Session cookie rejected on {Path}: {Reason}", http.Request.Path, row is null ? "no such session (signed out elsewhere or replaced by a newer sign-in)" : row.ExpiresAtUtc <= now ? "expired" : row.User.AccountStatus != "Enabled" ? "account suspended" : "idle too long");
                if (row is not null) { db.UserSessions.Remove(row); await db.SaveChangesAsync(); }
                http.Response.Cookies.Append(o.SessionCookie, "", new CookieOptions { Path = "/", HttpOnly = true, SameSite = SameSiteMode.Strict, Secure = o.SecureCookies, MaxAge = TimeSpan.Zero });
            }
        }
        else if (http.Request.Path.StartsWithSegments("/api/auth/status"))
            log.LogInformation("auth/status without a session cookie (host {Host}): the browser is not signed in on this address", http.Request.Host.Value);
        await next(http);
    }
}

/// <summary>401 when there is no valid session; optionally restricts to roles (lower-case: student, company, admin, teacher).</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class RequireSessionAttribute(params string[] roles) : Attribute, IAsyncActionFilter
{
    public Task OnActionExecutionAsync(ActionExecutingContext ctx, ActionExecutionDelegate next)
    {
        var cur = ctx.HttpContext.RequestServices.GetRequiredService<CurrentSession>();
        if (cur.Session is null || cur.User is null) throw new ApiException(401, "not_signed_in", "Your session has ended. Sign in again.");
        if (roles.Length > 0 && !roles.Contains(AuthService.ApiRole(cur.User.RoleCode))) throw new ApiException(403, "forbidden", "Your account type cannot use this feature.");
        return next();
    }
}

/// <summary>Requires the X-CSRF-Token header to match the session's token.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class RequireCsrfAttribute : Attribute, IAsyncActionFilter
{
    public Task OnActionExecutionAsync(ActionExecutingContext ctx, ActionExecutionDelegate next)
    {
        var cur = ctx.HttpContext.RequestServices.GetRequiredService<CurrentSession>();
        if (!Tokens.SafeEqual(ctx.HttpContext.Request.Headers["X-CSRF-Token"].ToString(), cur.Session?.Csrf))
            throw new ApiException(403, "bad_csrf", "This request was blocked. Reload the page and try again.");
        return next();
    }
}

/// <summary>Malformed or missing JSON bodies on /api answer 400 instead of reaching the action with a null body.</summary>
public sealed class ApiModelStateFilter : IActionFilter, IOrderedFilter
{
    public int Order => 100; // after RequireSession/RequireCsrf so anonymous callers still get 401/403 first
    public void OnActionExecuting(ActionExecutingContext ctx)
    {
        if (ctx.HttpContext.Request.Path.StartsWithSegments("/api") && !ctx.ModelState.IsValid)
            throw new ApiException(400, "invalid_request", "The request body is missing or not valid JSON.");
    }
    public void OnActionExecuted(ActionExecutedContext ctx) { }
}

/// <summary>Server-side guard for role-specific HTML pages: redirects to the matching login page when the session is missing or has another role.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class RequirePageRoleAttribute(string role, string loginPage) : Attribute, IActionFilter
{
    public void OnActionExecuting(ActionExecutingContext ctx)
    {
        var cur = ctx.HttpContext.RequestServices.GetRequiredService<CurrentSession>();
        if (cur.Session is not null && cur.User is not null && AuthService.ApiRole(cur.User.RoleCode) == role) return;
        var req = ctx.HttpContext.Request;
        ctx.HttpContext.Response.Headers.CacheControl = "no-store";
        ctx.Result = new RedirectResult($"/pages/auth/{loginPage}?next={Uri.EscapeDataString(req.Path.Value!.TrimStart('/') + req.QueryString)}");
    }
    public void OnActionExecuted(ActionExecutedContext ctx) { }
}
