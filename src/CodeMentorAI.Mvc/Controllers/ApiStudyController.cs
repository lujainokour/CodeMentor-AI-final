using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Insights;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>/api/study/heartbeat: active study time of the signed-in student (one beat every 30 s while the page is visible and in use).</summary>
[Route("api/study"), RequireSession("student")]
public class ApiStudyController(StudyService study, CurrentSession current) : ControllerBase
{
    [HttpPost("heartbeat"), RequireCsrf]
    public async Task<IActionResult> Heartbeat([FromBody] HeartbeatRequest? body, [FromServices] RateLimiter limiter, CancellationToken ct)
    {
        limiter.Hit("study-beat:user:" + current.User!.UserId, 12, TimeSpan.FromMinutes(1));
        return Ok(await study.BeatAsync(current.User.UserId, body?.Page, ct));
    }

    public sealed record HeartbeatRequest(string? Page);
}

/// <summary>/api/student/study-plan: the signed-in student's 7-day study plan.</summary>
[Route("api/student/study-plan"), RequireSession("student")]
public class ApiStudyPlanController(StudyService study, CurrentSession current) : ControllerBase
{
    [HttpGet("")]
    public async Task<IActionResult> Current(CancellationToken ct) => Ok(await study.CurrentAsync(current.User!.UserId, ct));

    [HttpPost(""), RequireCsrf]
    public async Task<IActionResult> Generate([FromBody] GenerateRequest? body, [FromServices] RateLimiter limiter, CancellationToken ct)
    {
        limiter.Hit("study-plan:user:" + current.User!.UserId, 20, TimeSpan.FromHours(1));
        return Ok(await study.GenerateAsync(current.User.UserId, body?.MinutesPerDay, body?.UseAverage == true, body?.AiNote ?? true, ct));
    }

    [HttpPut("{planId:int}/days/{day:int}"), RequireCsrf]
    public async Task<IActionResult> Mark(int planId, int day, [FromBody] MarkRequest body, CancellationToken ct)
        => Ok(await study.MarkAsync(current.User!.UserId, planId, day, body.Done, ct));

    public sealed record GenerateRequest(int? MinutesPerDay, bool? AiNote, bool? UseAverage);
    public sealed record MarkRequest(bool Done);
}
