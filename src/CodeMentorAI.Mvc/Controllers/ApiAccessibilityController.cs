using CodeMentorAI.Mvc.Accessibility;
using CodeMentorAI.Mvc.Auth;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

[Route("api/accessibility/preferences"), RequireSession]
public sealed class ApiAccessibilityController(AccessibilityService preferences, CurrentSession current) : ControllerBase
{
    // Bind reads to the session checked by the caller, including when another tab signs into a different account.
    [HttpGet, RequireCsrf]
    public async Task<IActionResult> Get(CancellationToken ct) => Ok(await preferences.ReadAsync(current.User!.UserId, ct));

    [HttpPut, RequireCsrf, RequestSizeLimit(4096)]
    public async Task<IActionResult> Put([FromBody] SavePreferences input, CancellationToken ct) =>
        Ok(await preferences.SaveAsync(current.User!.UserId, AuthService.ApiRole(current.User.RoleCode), input, ct));
}
