using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Mentoring;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>
/// /api/mentoring/state: the Student Tutor store (applications, sessions, bookings, reviews) as the browser's own JSON, scoped to the signed-in
/// account. Students and Admins only; Companies get 403. The server decides what each account sees and which changes it may make.
/// </summary>
[Route("api/mentoring"), RequireSession("student", "admin")]
[CodeMentorAI.Mvc.Auth.PreviewOnly]
public class ApiMentoringController(MentoringService mentoring, CurrentSession current) : ControllerBase
{
    private MentoringService.Actor Actor => MentoringService.Actor.From(current.User!);

    [HttpGet("state")]
    public async Task<IActionResult> State(CancellationToken ct) => Ok(new { value = (await mentoring.ViewAsync(Actor, ct)).ToJsonString() });

    [HttpPut("state"), RequireCsrf]
    public async Task<IActionResult> Put([FromBody] JsonObject body, CancellationToken ct)
    {
        if (body["value"] is not JsonValue v || !v.TryGetValue<string>(out var raw) || raw.Length > 2_000_000) throw new ApiException(400, "invalid_record", "A store value is required.");
        JsonObject store; try { store = JsonNode.Parse(raw) as JsonObject ?? throw new FormatException(); } catch (Exception) { throw new ApiException(400, "invalid_record", "The mentoring store is not valid JSON."); }
        await mentoring.ApplyAsync(Actor, store, ct);
        return Ok(new { value = (await mentoring.ViewAsync(Actor, ct)).ToJsonString() });
    }
}
