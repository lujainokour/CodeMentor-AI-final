using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Payments;

/// <summary>
/// CliQ payments for the two paid things of the site: the Premium plan (Plans page) and paid platform-session bookings.
/// Rules: the server sets the amount from its own prices; one open payment per item (a second click returns the same payment);
/// access is granted only when the gateway says the payment is accepted; gateway errors are logged, never shown to students.
/// When "JoPacc:Enabled" is false the rest of the site works exactly as before.
/// </summary>
public sealed class PaymentService(ApplicationDbContext db, IPaymentGateway gateway, IPayPalGateway paypal, IOptions<JoPaccOptions> options, ILogger<PaymentService> log)
{
    private readonly JoPaccOptions _o = options.Value;
    public const string PremiumPlan = "premium";
    private static readonly TimeSpan ReuseWindow = TimeSpan.FromMinutes(30);

    public bool Enabled => _o.Enabled;

    /// <summary>Maps the gateway's status words (ISO 20022 codes or plain words) to the site's statuses. Unknown words stay Pending.</summary>
    public static string MapStatus(string? gatewayStatus)
    {
        var s = (gatewayStatus ?? "").Trim().ToUpperInvariant().Replace(" ", "").Replace("_", "");
        return s switch
        {
            "ACSC" or "ACCC" or "ACSP" or "ACWC" or "ACCEPTED" or "ACCEPTEDSETTLEMENTCOMPLETED" or "COMPLETED" or "SUCCESS" or "SUCCEEDED" or "SETTLED" or "PAID" => "Accepted",
            "RJCT" or "REJECTED" or "CANC" or "CANCELLED" or "CANCELED" or "DECLINED" or "EXPIRED" or "FAILED" => "Rejected",
            _ => "Pending"   // RCVD, PDNG, ACTC, ACCP... : received or checked, not paid yet
        };
    }

    /// <summary>Only forward moves: a final status (paid or rejected) never changes again.</summary>
    public static bool CanMove(string from, string to) => from == to || from switch
    {
        "Pending" => to is "Accepted" or "Rejected" or "Failed" or "Confirmed",
        "Accepted" => to == "Confirmed",
        _ => false
    };

    // ---------- the item and its price (always from the server) ----------
    public sealed record Item(string Purpose, string ReferenceId, string Title, decimal Amount);

    public async Task<Item> ResolveAsync(int userId, string? purpose, string? reference, CancellationToken ct)
    {
        switch ((purpose ?? "").Trim().ToLowerInvariant())
        {
            case "plan":
                if (!string.Equals(reference?.Trim(), PremiumPlan, StringComparison.OrdinalIgnoreCase)) throw new ApiException(400, "invalid_plan", "Choose a valid plan.");
                if (_o.PremiumMonthlyPrice <= 0) throw new ApiException(503, "payments_disabled", "Online payment is not available right now.");
                return new Item("Plan", PremiumPlan, $"CodeMentor AI Premium ({_o.PremiumDays} days)", decimal.Round(_o.PremiumMonthlyPrice, 3));
            case "booking":
            case "sessionbooking":
                var id = (reference ?? "").Trim();
                var booking = await db.PlatformBookings.AsNoTracking().FirstOrDefaultAsync(b => b.ClientId == id && b.StudentUserId == userId, ct)
                    ?? throw new ApiException(404, "not_found", "This booking was not found in your account.");
                if (booking.Status is not ("Pending" or "Confirmed")) throw new ApiException(409, "not_payable", "This booking can no longer be paid.");
                if (booking.Price <= 0) throw new ApiException(409, "free_booking", "This session is free. No payment is needed.");
                return new Item("SessionBooking", booking.ClientId, "CodeMentor AI session: " + JoPaccGateway.Trim(booking.SessionTitle, 100), decimal.Round(booking.Price, 3));
            default:
                throw new ApiException(400, "invalid_purpose", "Choose what you are paying for.");
        }
    }

    public async Task EnsureNotPaidAsync(int userId, Item item, CancellationToken ct)
    {
        if (item.Purpose == "Plan" && await PremiumUntilAsync(userId, ct) is { } until && until > DateTime.UtcNow)
            throw new ApiException(409, "already_active", $"Premium is already active until {until:d MMM yyyy}.");
        if (item.Purpose == "SessionBooking" && await db.Payments.AnyAsync(p => p.UserId == userId && p.Purpose == item.Purpose && p.ReferenceId == item.ReferenceId && (p.Status == "Accepted" || p.Status == "Confirmed"), ct))
            throw new ApiException(409, "already_paid", "This booking is already paid.");
    }

    // ---------- start a payment ----------
    public async Task<object> StartAsync(int userId, string? purpose, string? reference, CancellationToken ct)
    {
        if (!_o.Enabled) throw new ApiException(503, "payments_disabled", "Online payment is not available right now.");
        var item = await ResolveAsync(userId, purpose, reference, ct);
        var mine = db.Payments.Where(p => p.UserId == userId && p.Purpose == item.Purpose && p.ReferenceId == item.ReferenceId);

        await EnsureNotPaidAsync(userId, item, ct);

        // one open payment per item: a double click or a second tab gets the same payment, not a second charge
        var since = DateTime.UtcNow - ReuseWindow;
        var open = await mine.Where(p => p.Provider == "JoPACC" && p.Status == "Pending" && p.MessageId != null && p.CreatedAtUtc >= since && p.Amount == item.Amount)
            .OrderByDescending(p => p.CreatedAtUtc).FirstOrDefaultAsync(ct);
        if (open is not null) return View(open, reused: true);

        var now = DateTime.UtcNow;
        var payment = new Payment
        {
            PublicId = Guid.NewGuid(), UserId = userId, Purpose = item.Purpose, ReferenceId = item.ReferenceId, Description = item.Title,
            Amount = item.Amount, Currency = "JOD", Method = "CliQ", Provider = "JoPACC", Environment = _o.Environment,
            EndToEndId = "CMA" + Guid.NewGuid().ToString("N"), IdempotencyKey = Guid.NewGuid(), Status = "Pending", CreatedAtUtc = now, UpdatedAtUtc = now
        };
        db.Payments.Add(payment);
        await db.SaveChangesAsync(ct);   // saved before calling the bank, so every attempt is on record

        try
        {
            var r = await gateway.InitiateAsync(payment.Amount, payment.EndToEndId, payment.Description, payment.IdempotencyKey, ct);
            payment.MessageId = r.MessageId; payment.InstructionId = r.InstructionId; payment.GatewayStatus = JoPaccGateway.Trim(r.Status, 40); payment.RawResponse = r.Raw;
            if (string.IsNullOrEmpty(r.MessageId)) Fail(payment, "JoPACC answered without a messageId.");
            else Move(payment, MapStatus(r.Status));
        }
        catch (GatewayException e)
        {
            log.LogWarning(e, "JoPACC initiation failed for payment {PaymentId}", payment.PaymentId);
            Fail(payment, e.Message);
        }
        payment.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return View(payment, reused: false);
    }

    // ---------- read / refresh ----------
    public async Task<object> GetAsync(int userId, bool isAdmin, Guid id, bool refresh, CancellationToken ct)
    {
        var payment = await db.Payments.FirstOrDefaultAsync(p => p.PublicId == id, ct);
        if (payment is null || (payment.UserId != userId && !isAdmin)) throw new ApiException(404, "not_found", "Payment not found.");
        if (refresh && _o.Enabled && payment.Provider == "JoPACC" && payment.Status == "Pending" && payment.MessageId is { } messageId)
        {
            try
            {
                var r = await gateway.StatusAsync(messageId, ct);
                payment.GatewayStatus = JoPaccGateway.Trim(r.Status, 40); payment.RawResponse = r.Raw;
                Move(payment, MapStatus(r.Status));
                payment.LastError = null;
            }
            catch (GatewayException e)
            {
                log.LogWarning(e, "JoPACC status check failed for payment {PaymentId}", payment.PaymentId);
                payment.LastError = JoPaccGateway.Trim(e.Message, 300);   // stays Pending: the bank may still answer later
            }
            payment.UpdatedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
        }
        return View(payment, reused: false, admin: isAdmin);
    }

    /// <summary>Plans page / checkout: is paying switched on, the server's price, Premium state and this student's payments.</summary>
    public async Task<object> SummaryAsync(int userId, CancellationToken ct)
    {
        var until = await PremiumUntilAsync(userId, ct);
        var list = await db.Payments.AsNoTracking().Where(p => p.UserId == userId).OrderByDescending(p => p.CreatedAtUtc).Take(20).ToListAsync(ct);
        var paidBookings = list.Where(p => p.Purpose == "SessionBooking" && PaymentsModel.IsPaid(p.Status)).Select(p => p.ReferenceId).Distinct().ToArray();
        return new
        {
            enabled = _o.Enabled, paypalEnabled = paypal.Configured, environment = _o.Environment, method = "CliQ", currency = "JOD",
            premium = new { price = _o.PremiumMonthlyPrice, days = _o.PremiumDays, active = until > DateTime.UtcNow, until },
            paidBookings,
            payments = list.Select(p => View(p, reused: false))
        };
    }

    public async Task<DateTime?> PremiumUntilAsync(int userId, CancellationToken ct)
    {
        var paidAt = await db.Payments.AsNoTracking()
            .Where(p => p.UserId == userId && p.Purpose == "Plan" && (p.Status == "Accepted" || p.Status == "Confirmed") && p.PaidAtUtc != null)
            .MaxAsync(p => p.PaidAtUtc, ct);
        return paidAt?.AddDays(_o.PremiumDays);
    }

    // ---------- admin ----------
    public async Task<object> AdminListAsync(string? status, string? purpose, CancellationToken ct)
    {
        var q = db.Payments.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(status) && PaymentsModel.Statuses.Contains(status)) q = q.Where(p => p.Status == status);
        if (!string.IsNullOrWhiteSpace(purpose) && PaymentsModel.Purposes.Contains(purpose)) q = q.Where(p => p.Purpose == purpose);
        var rows = await q.OrderByDescending(p => p.CreatedAtUtc).Take(300)
            .Join(db.Users, p => p.UserId, u => u.UserId, (p, u) => new { p, u.FullName, u.Email }).ToListAsync(ct);
        var all = await db.Payments.AsNoTracking().GroupBy(p => p.Status).Select(g => new { status = g.Key, count = g.Count(), amount = g.Sum(p => p.Amount) }).ToListAsync(ct);
        return new
        {
            enabled = _o.Enabled || paypal.Configured, environment = _o.Environment,
            totals = new { count = all.Sum(x => x.count), paid = all.Where(x => PaymentsModel.IsPaid(x.status)).Sum(x => x.amount), byStatus = all },
            payments = rows.Select(x => new { payment = View(x.p, reused: false, admin: true), student = new { name = x.FullName, email = x.Email } })
        };
    }

    // ---------- helpers ----------
    internal static void Move(Payment p, string to)
    {
        if (!CanMove(p.Status, to)) return;
        p.Status = to;
        if (PaymentsModel.IsPaid(to)) p.PaidAtUtc ??= DateTime.UtcNow;
    }

    internal static void Fail(Payment p, string reason)
    {
        if (CanMove(p.Status, "Failed")) p.Status = "Failed";
        p.LastError = JoPaccGateway.Trim(reason, 300);
    }

    internal static object View(Payment p, bool reused, bool admin = false) => new
    {
        id = p.PublicId, purpose = p.Purpose, reference = p.ReferenceId, description = p.Description,
        amount = p.Amount, currency = p.Currency, method = p.Method, provider = p.Provider, environment = p.Environment,
        status = p.Status, paid = PaymentsModel.IsPaid(p.Status), reused,
        message = p.Status switch
        {
            "Pending" when p.Provider == PayPalPayments.Provider => p.InstructionId is null ? "This PayPal payment is not finished yet." : "PayPal is still checking this payment. Check the status again in a moment.",
            "Rejected" when p.Provider == PayPalPayments.Provider => "PayPal did not accept this payment. No money was taken.",
            "Pending" => "Waiting for your bank. Approve the CliQ request in your bank app, then check the status.",
            "Accepted" or "Confirmed" => "Payment received. Thank you!",
            "Rejected" => "The bank did not accept this payment. No money was taken.",
            _ => "The payment service is not answering right now. No money was taken. Please try again later."
        },
        bank = new { endToEnd = p.EndToEndId, messageId = p.MessageId, instructionId = p.InstructionId },
        createdAt = p.CreatedAtUtc, updatedAt = p.UpdatedAtUtc, paidAt = p.PaidAtUtc,
        gatewayStatus = admin ? p.GatewayStatus : null,
        lastError = admin ? p.LastError : null
    };
}
