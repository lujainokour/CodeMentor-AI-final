using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Coding;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;
[Route("api/code/csharp"), RequireSession("student"), RequireCsrf]
public sealed class ApiCodeExecutionController(CSharpExecutionService execution, RemoteCodeRunner runner, CurrentSession current, RateLimiter rates) : ControllerBase
{
    [HttpGet("status")]
    public async Task<IActionResult> Status(CancellationToken ct)
    {
        rates.Hit("csharp-status:" + current.User!.UserId, 30, TimeSpan.FromMinutes(1));
        if (!runner.IsConfigured) return Ok(new { available = false, status = "not_available", runtime = (string?)null });
        try { return Ok(new { available = true, status = "available", runtime = await runner.VerifyAsync(ct) }); }
        catch (Exception ex) when (ex is ApiException or HttpRequestException or OperationCanceledException or System.Text.Json.JsonException or InvalidOperationException or System.Collections.Generic.KeyNotFoundException)
        { return Ok(new { available = false, status = "not_available", runtime = (string?)null }); }
    }
    [HttpPost("execute")]
    public async Task<IActionResult> Execute([FromBody] CSharpExecuteRequest request, CancellationToken ct) => Ok(await execution.ExecuteAsync(current.User!.UserId, request, ct));
}

