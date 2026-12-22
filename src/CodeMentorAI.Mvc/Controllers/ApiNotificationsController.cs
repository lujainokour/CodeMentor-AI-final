using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Notifications;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>/api/notifications: the bell in the top bar (student, company and admin). Read-only; which items are read is kept in the browser.</summary>
[Route("api/notifications"), RequireSession]
public class ApiNotificationsController(NotificationService notifications, CurrentSession current, RateLimiter limiter) : ControllerBase
{
    [HttpGet("")]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        var user = current.User!;
        limiter.Hit("notifications:user:" + user.UserId, 120, TimeSpan.FromMinutes(10));   // the bell polls about once a minute
        Response.Headers.CacheControl = "no-store";
        return Ok(new { items = await notifications.ForAsync(user.UserId, user.RoleCode, ct) });
    }
}
