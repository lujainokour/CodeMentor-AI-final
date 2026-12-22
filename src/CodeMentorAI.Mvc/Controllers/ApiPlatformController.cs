using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Teaching;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>/api/platform/state: the administrator-managed sessions store scoped to the signed-in account (students and admins). /api/admin/analytics: real SQL counts, admin only.</summary>
[Route("api")]
public class ApiPlatformController(PlatformService platform, CurrentSession current) : ControllerBase
{
    private PlatformService.Actor Actor => PlatformService.Actor.From(current.User!);

    [HttpGet("platform/state"), RequireSession("student", "admin")]
    public async Task<IActionResult> State(CancellationToken ct) => Ok(new { value = (await platform.ViewAsync(Actor, ct)).ToJsonString() });

    [HttpPut("platform/state"), RequireSession("student", "admin"), RequireCsrf]
    public async Task<IActionResult> Put([FromBody] JsonObject body, CancellationToken ct)
    {
        if (body["value"] is not JsonValue v || !v.TryGetValue<string>(out var raw) || raw.Length > 2_000_000) throw new ApiException(400, "invalid_record", "A store value is required.");
        JsonObject store; try { store = JsonNode.Parse(raw) as JsonObject ?? throw new FormatException(); } catch (Exception) { throw new ApiException(400, "invalid_record", "The store is not valid JSON."); }
        await platform.ApplyAsync(Actor, store, ct);
        return Ok(new { value = (await platform.ViewAsync(Actor, ct)).ToJsonString() });
    }

    [HttpGet("admin/analytics"), RequireSession("admin"), CodeMentorAI.Mvc.Auth.PreviewOnly]
    public async Task<IActionResult> Analytics(CancellationToken ct) => Ok(await platform.AnalyticsAsync(ct));
}
