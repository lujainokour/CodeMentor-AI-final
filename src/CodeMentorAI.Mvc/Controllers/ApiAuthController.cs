using CodeMentorAI.Mvc.Auth;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>Same JSON contract as the original Node server (/api/auth/*), so js/server-auth.js works unchanged.</summary>
[Route("api")]
public class ApiAuthController(AuthService auth, PasswordResetService reset, Assistant.AssistantService assistant) : ControllerBase
{
    [HttpGet("health")] public IActionResult Health() => Ok(new { ok = true, assistant = assistant.Available });

    [HttpGet("auth/status")] public async Task<IActionResult> Status() => Ok(await auth.StatusAsync());

    [HttpPost("auth/signup")]
    public async Task<IActionResult> Signup([FromBody] SignupRequest body)
    {
        var (user, csrf) = await auth.SignupAsync(HttpContext, body);
        if (csrf is null) return StatusCode(202, new { verificationRequired = true, email = user.Email, devConfirmationLink = HttpContext.Items["dev-confirmation-link"] as string });   // account exists, no session yet
        return StatusCode(201, new { user, csrfToken = csrf });
    }

    [HttpPost("auth/login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest body)
    {
        var (user, csrf) = await auth.LoginAsync(HttpContext, body);
        return Ok(new { user, csrfToken = csrf });
    }

    [HttpPost("auth/logout")]
    public async Task<IActionResult> Logout() { await auth.LogoutAsync(HttpContext); return Ok(new { ok = true }); }

    [HttpPost("auth/verify-email")]
    public async Task<IActionResult> VerifyEmail([FromBody] VerifyEmailRequest body)
    {
        await auth.VerifyEmailAsync(HttpContext, body.Token);
        return Ok(new { ok = true });
    }

    [HttpPost("auth/forgot-password")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest body)
    {
        await reset.RequestAsync(HttpContext, body.Email);
        return Ok(new { ok = true });   // same answer whether or not the email has an account
    }

    [HttpPost("auth/reset-password")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest body)
    {
        await reset.ResetAsync(HttpContext, body.Token, body.NewPassword);
        return Ok(new { ok = true });
    }

    [HttpPost("auth/reauth"), RequireSession, RequireCsrf]
    public async Task<IActionResult> Reauth([FromBody] ReauthRequest body)
        => Ok(new { reauthValidUntil = auth.ReauthUntilMs(await auth.ReauthAsync(HttpContext, body.Password)) });

    [HttpPost("auth/change-password"), RequireSession, RequireCsrf]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest body)
        => Ok(new { ok = true, csrfToken = await auth.ChangePasswordAsync(HttpContext, body) });

    [HttpPut("auth/profile"), RequireSession, RequireCsrf]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest body)
        => Ok(new { user = await auth.UpdateNameAsync(HttpContext, body.Name) });

    // Passkeys are not ported yet; the status endpoint reports passkeys:false so the UI does not offer them.
    [Route("passkeys/{**rest}")]
    public IActionResult Passkeys() => StatusCode(501, new { error = new { code = "not_implemented", message = "Passkeys are not available in this build yet." } });

    [Route("{**rest}", Order = 99)]
    public IActionResult NotFoundApi() => NotFound(new { error = new { code = "not_found", message = "Not found." } });
}
