using CodeMentorAI.Mvc.Admin;
using CodeMentorAI.Mvc.Auth;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>Administrator read APIs backed by SQL Server (/api/admin/*). /api/admin/analytics stays in ApiPlatformController.</summary>
[Route("api/admin"), RequireSession("admin")]
public class ApiAdminController(AdminService admin, CurrentSession current) : ControllerBase
{
    [HttpGet("accessibility")]
    public async Task<IActionResult> Accessibility([FromServices] CodeMentorAI.Mvc.Accessibility.AccessibilityUsageService usage, CancellationToken ct) => Ok(await usage.SummaryAsync(ct));

    [HttpGet("overview")]
    public async Task<IActionResult> Overview(CancellationToken ct) => Ok(await admin.OverviewAsync(ct));

    [HttpGet("students")]
    public async Task<IActionResult> Students([FromQuery] bool includeTest, CancellationToken ct) => Ok(await admin.StudentsAsync(includeTest, ct));

    [HttpGet("students/{id:guid}")]
    public async Task<IActionResult> Student(Guid id, CancellationToken ct) => Ok(await admin.StudentAsync(id, ct));

    [HttpPut("students/{id:guid}/status"), RequireCsrf]
    public async Task<IActionResult> StudentStatus(Guid id, [FromBody] StatusRequest body, CancellationToken ct)
        => Ok(await admin.SetStudentStatusAsync(HttpContext, current.User!.UserId, id, body.Status, body.Note, ct));

    [HttpGet("companies"), PreviewOnly]
    public async Task<IActionResult> Companies([FromQuery] bool includeTest, CancellationToken ct) => Ok(await admin.CompaniesAsync(includeTest, ct));

    [HttpPut("companies/{id:guid}/verification"), PreviewOnly, RequireCsrf]
    public async Task<IActionResult> CompanyVerification(Guid id, [FromBody] VerificationRequest body, CancellationToken ct)
    {
        await admin.SetCompanyVerificationAsync(HttpContext, id, body.Status, body.Notes, ct);
        return Ok(new { ok = true });
    }

    [HttpGet("courses")]
    public async Task<IActionResult> Courses(CancellationToken ct) => Ok(await admin.CoursesAsync(ct));

    public sealed record StatusRequest(string? Status, string? Note);
    public sealed record VerificationRequest(string? Status, string? Notes);
}
