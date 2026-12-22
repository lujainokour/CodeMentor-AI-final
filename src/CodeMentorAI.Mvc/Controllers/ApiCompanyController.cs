using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Companies;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>/api/company/state: the company portal store scoped to the signed-in account (company or student). Admins use their own company directory (not served here).</summary>
[Route("api/company"), RequireSession("company", "student")]
[CodeMentorAI.Mvc.Auth.PreviewOnly]
public class ApiCompanyController(CompanyService companies, CurrentSession current) : ControllerBase
{
    private CompanyService.Actor Actor => CompanyService.Actor.From(current.User!);

    [HttpGet("state")]
    public async Task<IActionResult> State(CancellationToken ct) => Ok(new { value = (await companies.ViewAsync(Actor, ct)).ToJsonString() });

    [HttpPut("state"), RequireCsrf]
    public async Task<IActionResult> Put([FromBody] JsonObject body, CancellationToken ct)
    {
        if (body["value"] is not JsonValue v || !v.TryGetValue<string>(out var raw) || raw.Length > 2_000_000) throw new ApiException(400, "invalid_record", "A store value is required.");
        JsonObject store; try { store = JsonNode.Parse(raw) as JsonObject ?? throw new FormatException(); } catch (Exception) { throw new ApiException(400, "invalid_record", "The store is not valid JSON."); }
        await companies.ApplyAsync(Actor, store, ct);
        return Ok(new { value = (await companies.ViewAsync(Actor, ct)).ToJsonString() });
    }
}
