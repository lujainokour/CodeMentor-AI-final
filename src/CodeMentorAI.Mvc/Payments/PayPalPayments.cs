using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Payments;

/// <summary>Paying with PayPal: the server creates the order at its own price, the student approves it at PayPal, then the server captures it.</summary>
public sealed class PayPalPayments(ApplicationDbContext db, PaymentService payments, IPayPalGateway paypal, ILogger<PayPalPayments> log)
{
    public const string Provider = "PayPal";
    private static readonly TimeSpan ReuseWindow = TimeSpan.FromMinutes(30);

    public async Task<object> StartAsync(int userId, string? purpose, string? reference, CancellationToken ct)
    {
        if (!paypal.Configured) throw new ApiException(503, "paypal_disabled", "PayPal is not available right now.");
        var item = await payments.ResolveAsync(userId, purpose, reference, ct);
        await payments.EnsureNotPaidAsync(userId, item, ct);
        await EnsureNoBankPaymentWaitingAsync(userId, item, ct);

        var since = DateTime.UtcNow - ReuseWindow;
        var payment = await Mine(userId, item).Where(p => p.Provider == Provider && p.Status == "Pending" && p.MessageId != null && p.CreatedAtUtc >= since && p.Amount == item.Amount)
            .OrderByDescending(p => p.CreatedAtUtc).FirstOrDefaultAsync(ct);
        if (payment is null)
        {
            var now = DateTime.UtcNow;
            payment = new Payment
            {
                PublicId = Guid.NewGuid(), UserId = userId, Purpose = item.Purpose, ReferenceId = item.ReferenceId, Description = item.Title,
                Amount = item.Amount, Currency = "JOD", Method = "PayPal", Provider = Provider, Environment = "Sandbox",
                EndToEndId = "CMP" + Guid.NewGuid().ToString("N"), IdempotencyKey = Guid.NewGuid(), Status = "Pending", CreatedAtUtc = now, UpdatedAtUtc = now
            };
            db.Payments.Add(payment);
            await db.SaveChangesAsync(ct);   // saved before calling PayPal, so every attempt is on record
            try { payment.MessageId = await paypal.CreateOrderAsync(payment.EndToEndId, payment.Description, PayPalGateway.ToUsd(payment.Amount), payment.IdempotencyKey, ct); }
            catch (GatewayException e)
            {
                log.LogWarning(e, "PayPal order failed for payment {PaymentId}", payment.PaymentId);
                PaymentService.Fail(payment, e.Message);
            }
            payment.UpdatedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            if (payment.MessageId is null) throw new ApiException(502, "paypal_unavailable", "PayPal is not answering right now. No money was taken. Please try again later.");
        }
        return new { id = payment.PublicId, orderId = payment.MessageId, usd = PayPalGateway.ToUsd(payment.Amount) };
    }

    public async Task<object> CaptureAsync(int userId, Guid id, CancellationToken ct)
    {
        var payment = await db.Payments.FirstOrDefaultAsync(p => p.PublicId == id && p.UserId == userId && p.Provider == Provider, ct)
            ?? throw new ApiException(404, "not_found", "Payment not found.");
        if (payment.Status != "Pending" || payment.MessageId is not { } orderId) return PaymentService.View(payment, reused: true);

        // Checked again just before the money is taken: the booking may have been cancelled or paid another way meanwhile.
        var item = await payments.ResolveAsync(userId, payment.Purpose, payment.ReferenceId, ct);
        await payments.EnsureNotPaidAsync(userId, item, ct);
        await EnsureNoBankPaymentWaitingAsync(userId, item, ct);
        if (item.Amount != payment.Amount) throw new ApiException(409, "price_changed", "The price has changed. No money was taken. Please start again.");

        PayPalOrder? order = null;
        try { order = await paypal.CaptureAsync(orderId, ct); }
        catch (PayPalDeclinedException) { throw new ApiException(402, "declined", "PayPal did not accept this card or account. No money was taken. Please choose another one."); }
        catch (GatewayException e)
        {
            log.LogWarning(e, "PayPal capture failed for payment {PaymentId}", payment.PaymentId);
            payment.LastError = JoPaccGateway.Trim(e.Message, 300);
        }
        if (order is null) await RefreshAsync(payment, ct);   // the answer was lost or the order was already captured: ask PayPal what happened
        else { Apply(payment, order); await SaveAsync(payment); }
        return PaymentService.View(payment, reused: false);
    }

    public async Task RefreshOwnAsync(int userId, Guid id, CancellationToken ct)
    {
        if (await db.Payments.FirstOrDefaultAsync(p => p.PublicId == id && p.UserId == userId && p.Provider == Provider, ct) is { } payment) await RefreshAsync(payment, ct);
    }

    /// <summary>Asks PayPal for the current state of a payment that is still pending.</summary>
    public async Task RefreshAsync(Payment payment, CancellationToken ct)
    {
        if (!paypal.Configured || payment.Status != "Pending" || payment.MessageId is not { } orderId) return;
        try { Apply(payment, await paypal.GetOrderAsync(orderId, ct)); }
        catch (GatewayException e)
        {
            log.LogWarning(e, "PayPal status check failed for payment {PaymentId}", payment.PaymentId);
            payment.LastError = JoPaccGateway.Trim(e.Message, 300);   // stays Pending: it can be checked again
        }
        await SaveAsync(payment);
    }

    /// <summary>Paid only when PayPal reports a completed capture of this order, with this reference and exactly this amount.</summary>
    private static void Apply(Payment payment, PayPalOrder order)
    {
        payment.GatewayStatus = JoPaccGateway.Trim(order.CaptureStatus ?? order.Status, 40);
        if (order.CaptureStatus is null) return;   // not captured yet
        payment.InstructionId = JoPaccGateway.Trim(order.CaptureId, 100);
        if (order.Id != payment.MessageId || order.Reference != payment.EndToEndId || order.Currency != PayPalGateway.Currency || order.Amount != PayPalGateway.ToUsd(payment.Amount))
        {
            payment.LastError = "PayPal's answer does not match this payment (order, reference or amount).";
            return;
        }
        if (order.CaptureStatus == "COMPLETED") { PaymentService.Move(payment, "Accepted"); payment.LastError = null; }
        else if (order.CaptureStatus is "DECLINED" or "FAILED") PaymentService.Move(payment, "Rejected");
    }

    private async Task EnsureNoBankPaymentWaitingAsync(int userId, PaymentService.Item item, CancellationToken ct)
    {
        var since = DateTime.UtcNow - ReuseWindow;
        if (await Mine(userId, item).AnyAsync(p => p.Provider != Provider && p.Status == "Pending" && p.MessageId != null && p.CreatedAtUtc >= since, ct))
            throw new ApiException(409, "payment_waiting", "A CliQ request for this is still waiting at your bank. Check its status first.");
    }

    private IQueryable<Payment> Mine(int userId, PaymentService.Item item) => db.Payments.Where(p => p.UserId == userId && p.Purpose == item.Purpose && p.ReferenceId == item.ReferenceId);

    // Not tied to the browser's connection: once PayPal has taken the money, the result must be saved.
    private async Task SaveAsync(Payment payment) { payment.UpdatedAtUtc = DateTime.UtcNow; await db.SaveChangesAsync(CancellationToken.None); }
}
