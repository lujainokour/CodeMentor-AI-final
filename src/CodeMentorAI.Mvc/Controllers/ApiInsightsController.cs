using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Insights;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>/api/admin/insights/*: level, topic mastery and pilot risk model for every student (admins only).</summary>
[Route("api/admin/insights"), RequireSession("admin")]
public class ApiAdminInsightsController(InsightsService insights, CurrentSession current) : ControllerBase
{
    [HttpGet("")]
    public async Task<IActionResult> List([FromQuery] bool includeTest, CancellationToken ct) => Ok(await insights.AdminListAsync(includeTest, ct));

    [HttpGet("model")]
    public IActionResult Model() => Ok(InsightsService.ModelInfo());

    [HttpPost("recompute"), RequireCsrf]
    public async Task<IActionResult> Recompute([FromServices] RateLimiter limiter, CancellationToken ct)
    {
        limiter.Hit("insights-recompute:user:" + current.User!.UserId, 10, TimeSpan.FromMinutes(10));
        return Ok(new { students = await insights.RefreshAsync(null, ct) });
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Detail(Guid id, CancellationToken ct) => Ok(await insights.AdminDetailAsync(id, false, ct));

    [HttpPost("{id:guid}/recompute"), RequireCsrf]
    public async Task<IActionResult> RecomputeOne(Guid id, CancellationToken ct) => Ok(await insights.AdminDetailAsync(id, true, ct));

    [HttpPost("{id:guid}/summary"), RequireCsrf]
    public async Task<IActionResult> Summary(Guid id, [FromServices] RateLimiter limiter, CancellationToken ct)
    {
        limiter.Hit("insights-summary:user:" + current.User!.UserId, 30, TimeSpan.FromMinutes(15));   // model calls cost money
        return Ok(await insights.AiSummaryAsync(id, ct));
    }
}

/// <summary>/api/student/insights: the signed-in student's own level and topic mastery.</summary>
[Route("api/student/insights"), RequireSession("student")]
public class ApiStudentInsightsController(InsightsService insights, CurrentSession current) : ControllerBase
{
    [HttpGet("")]
    public async Task<IActionResult> Mine(CancellationToken ct) => Ok(await insights.MineAsync(current.User!.UserId, ct));
}
