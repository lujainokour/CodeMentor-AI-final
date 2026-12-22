using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Student;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>
/// /api/student/records: the signed-in student's learning records (onboarding, placement, progress, quiz history, code drafts).
/// The owner is always the session user. Students only; other roles get 403.
/// </summary>
[Route("api/student"), RequireSession("student")]
public class ApiStudentController(StudentRecordsService records, CurrentSession current) : ControllerBase
{
    private int UserId => current.User!.UserId;

    [HttpGet("records")]
    public async Task<IActionResult> List(CancellationToken ct) => Ok(new { records = await records.ListAsync(UserId, ct) });

    [HttpPut("records/{**key}"), RequireCsrf]
    public async Task<IActionResult> Put(string key, [FromBody] PutRecordRequest body, CancellationToken ct)
    {
        var saved = await records.PutAsync(UserId, key, body ?? new PutRecordRequest(null, null), ct);
        return Ok(new { revision = saved.Revision });
    }

    /// <summary>The server's own decision about levels (completed, available, placed out, quiz unlocked, scores). Never contains answer keys.</summary>
    [HttpGet("learning/{language}/progress")]
    public async Task<IActionResult> Progress(string language, [FromServices] LearningLedger ledger, CancellationToken ct)
    {
        var snapshot = await ledger.SnapshotAsync(UserId, language, ct);
        return snapshot is null ? NotFound(new { error = new { code = "not_found", message = "Unknown learning language." } }) : Ok(snapshot);
    }

    [HttpDelete("records/{**key}"), RequireCsrf]
    public async Task<IActionResult> Delete(string key, CancellationToken ct) { await records.DeleteAsync(UserId, key, ct); return Ok(new { ok = true }); }

    [HttpGet("learning/{language}/record"), RequireCsrf]
    public async Task<IActionResult> LearningRecord(string language, [FromServices] LearningLedger ledger, CancellationToken ct)
    {
        if (language is not ("python" or "csharp")) throw new CodeMentorAI.Mvc.Auth.ApiException(400, "invalid_language", "Choose Python or C#.");
        var listed = await records.ListAsync(UserId, ct);
        var key = language == "python" ? "codementor-demo-learning" : language + ":codementor-demo-learning";
        var raw = listed.TryGetValue(key, out var saved) ? saved.Value : "{\"version\":1,\"revision\":0,\"lessons\":[],\"tasks\":[],\"assessments\":{}}";
        return Content(await ledger.ReconstructAsync(UserId, language, raw, ct), "application/json");
    }
}
