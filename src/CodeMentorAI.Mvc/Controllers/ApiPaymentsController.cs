using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Payments;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>/api/payments: CliQ payments (JoPACC sandbox) for the signed-in student. The amount is never taken from the browser.</summary>
[Route("api/payments"), RequireSession("student"), PaymentsTableCheck]
public class ApiPaymentsController(PaymentService payments, CurrentSession current) : ControllerBase
{
    /// <summary>Is paying switched on, the Premium price and state, and the student's recent payments.</summary>
    [HttpGet("")]
    public async Task<IActionResult> Summary(CancellationToken ct) => Ok(await payments.SummaryAsync(current.User!.UserId, ct));

    /// <summary>Starts a payment: { "purpose": "plan", "reference": "premium" } or { "purpose": "booking", "reference": "&lt;booking id&gt;" }.</summary>
    [HttpPost("initiate"), RequireCsrf]
    public async Task<IActionResult> Initiate([FromBody] InitiateRequest? body, [FromServices] RateLimiter limiter, CancellationToken ct)
    {
        limiter.Hit("payment-start:user:" + current.User!.UserId, 6, TimeSpan.FromMinutes(10));
        return Ok(await payments.StartAsync(current.User.UserId, body?.Purpose, body?.Reference, ct));
    }

    /// <summary>One payment of this student. refresh=true asks the bank for the latest status (only while it is pending).</summary>
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id, [FromQuery] bool refresh, [FromServices] RateLimiter limiter, CancellationToken ct)
    {
        if (refresh) limiter.Hit("payment-status:user:" + current.User!.UserId, 30, TimeSpan.FromMinutes(5));
        return Ok(await payments.GetAsync(current.User!.UserId, isAdmin: false, id, refresh, ct));
    }

    public sealed record InitiateRequest(string? Purpose, string? Reference);
}

/// <summary>/api/admin/payments: every payment, for administrators (filter by status and purpose).</summary>
[Route("api/admin/payments"), RequireSession("admin"), PaymentsTableCheck]
public class ApiAdminPaymentsController(PaymentService payments, CurrentSession current) : ControllerBase
{
    [HttpGet("")]
    public async Task<IActionResult> List([FromQuery] string? status, [FromQuery] string? purpose, CancellationToken ct) => Ok(await payments.AdminListAsync(status, purpose, ct));

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id, [FromQuery] bool refresh, CancellationToken ct) => Ok(await payments.GetAsync(current.User!.UserId, isAdmin: true, id, refresh, ct));
}

/// <summary>Before the Payments migration is applied the table does not exist: answer "not set up yet" instead of a server error,
/// so nothing else on the site is affected.</summary>
public sealed class PaymentsTableCheckAttribute : Attribute, IExceptionFilter
{
    public void OnException(ExceptionContext context)
    {
        for (var e = context.Exception; e is not null; e = e.InnerException)
            if (e is Microsoft.Data.SqlClient.SqlException { Number: 208 } sql && sql.Message.Contains("Payments"))
            {
                context.Result = new ObjectResult(new { error = new { code = "payments_not_ready", message = "Online payment is not set up yet." } }) { StatusCode = 503 };
                context.ExceptionHandled = true; return;
            }
    }
}
