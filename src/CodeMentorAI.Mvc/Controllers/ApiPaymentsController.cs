using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Payments;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>/api/payments: CliQ (JoPACC sandbox) and PayPal (Sandbox) payments for the signed-in student. The amount is never taken from the browser.</summary>
[Route("api/payments"), RequireSession("student"), PaymentsTableCheck]
public class ApiPaymentsController(PaymentService payments, PayPalPayments paypalPayments, IPayPalGateway paypal, CurrentSession current) : ControllerBase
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
        if (refresh)
        {
            limiter.Hit("payment-status:user:" + current.User!.UserId, 30, TimeSpan.FromMinutes(5));
            await paypalPayments.RefreshOwnAsync(current.User.UserId, id, ct);
        }
        return Ok(await payments.GetAsync(current.User!.UserId, isAdmin: false, id, refresh, ct));
    }

    /// <summary>What the PayPal buttons need: the public client id and the rate used to show the price in US dollars.</summary>
    [HttpGet("paypal")]
    public IActionResult PayPal([FromQuery] decimal? jod) => Ok(new
    {
        enabled = paypal.Configured, clientId = paypal.Configured ? paypal.ClientId : null, currency = PayPalGateway.Currency,
        usd = jod is > 0 and < 100000 ? PayPalGateway.ToUsd(jod.Value) : null
    });

    /// <summary>Creates the PayPal order. Same body as initiate: the browser says what is paid, never how much.</summary>
    [HttpPost("paypal/create"), RequireCsrf]
    public async Task<IActionResult> PayPalCreate([FromBody] InitiateRequest? body, [FromServices] RateLimiter limiter, CancellationToken ct)
    {
        limiter.Hit("paypal-start:user:" + current.User!.UserId, 20, TimeSpan.FromMinutes(10));
        return Ok(await paypalPayments.StartAsync(current.User.UserId, body?.Purpose, body?.Reference, ct));
    }

    /// <summary>Takes the money after the student approved the order at PayPal.</summary>
    [HttpPost("paypal/{id:guid}/capture"), RequireCsrf]
    public async Task<IActionResult> PayPalCapture(Guid id, [FromServices] RateLimiter limiter, CancellationToken ct)
    {
        limiter.Hit("paypal-capture:user:" + current.User!.UserId, 20, TimeSpan.FromMinutes(10));
        return Ok(await paypalPayments.CaptureAsync(current.User.UserId, id, ct));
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
