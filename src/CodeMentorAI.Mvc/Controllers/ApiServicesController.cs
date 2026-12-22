using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>/api/services/{draft|request|booking}: the student service stores scoped to the signed-in student.</summary>
[Route("api/services"), RequireSession("student")]
[CodeMentorAI.Mvc.Auth.PreviewOnly]
public class ApiServicesController(ServicesService services, CurrentSession current) : ControllerBase
{
    [HttpGet("{type}")]
    public async Task<IActionResult> Get(string type, CancellationToken ct) => Ok(new { value = (await services.ViewAsync(current.User!, type, ct)).ToJsonString() });

    [HttpPut("{type}"), RequireCsrf]
    public async Task<IActionResult> Put(string type, [FromBody] JsonObject body, CancellationToken ct)
    {
        if (body["value"] is not JsonValue v || !v.TryGetValue<string>(out var raw) || raw.Length > 1_000_000) throw new ApiException(400, "invalid_record", "A store value is required.");
        JsonObject store; try { store = JsonNode.Parse(raw) as JsonObject ?? throw new FormatException(); } catch (Exception) { throw new ApiException(400, "invalid_record", "The store is not valid JSON."); }
        await services.ApplyAsync(current.User!, type, store, ct);
        return Ok(new { value = (await services.ViewAsync(current.User!, type, ct)).ToJsonString() });
    }
}
