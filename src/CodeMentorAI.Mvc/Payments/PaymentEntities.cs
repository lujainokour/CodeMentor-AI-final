using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Payments;

/// <summary>
/// One CliQ payment through the JoPACC Open Banking gateway (Payment Initiation Services).
/// The amount is always set by the server from its own prices (Premium plan price, or the platform booking's price).
/// Status: Pending (sent, waiting for the bank) → Accepted / Confirmed (paid) or Rejected / Failed.
/// </summary>
public class Payment
{
    public int PaymentId { get; set; }
    public Guid PublicId { get; set; }                 // the id the browser sees
    public int UserId { get; set; }
    public string Purpose { get; set; } = null!;       // Plan | SessionBooking
    public string ReferenceId { get; set; } = null!;   // "premium" or the platform booking's id
    public string Description { get; set; } = null!;
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "JOD";
    public string Method { get; set; } = "CliQ";
    public string Provider { get; set; } = "JoPACC";
    public string Environment { get; set; } = "Sandbox";
    public string EndToEndId { get; set; } = null!;
    public Guid IdempotencyKey { get; set; }
    public string? MessageId { get; set; }
    public string? InstructionId { get; set; }
    public string Status { get; set; } = "Pending";    // Pending | Accepted | Rejected | Failed | Confirmed
    public string? GatewayStatus { get; set; }         // the gateway's own status text (totalResult)
    public string? RawResponse { get; set; }           // last gateway answer, trimmed (no personal data is sent or stored)
    public string? LastError { get; set; }             // short technical reason, for administrators only
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public DateTime? PaidAtUtc { get; set; }
}

public static class PaymentsModel
{
    public static readonly string[] Statuses = ["Pending", "Accepted", "Rejected", "Failed", "Confirmed"];
    public static readonly string[] Purposes = ["Plan", "SessionBooking"];
    public static bool IsPaid(string status) => status is "Accepted" or "Confirmed";

    public static void Configure(ModelBuilder mb)
    {
        mb.Entity<Payment>(e =>
        {
            e.ToTable("Payments", t =>
            {
                t.HasCheckConstraint("CK_Payments_Status", "[Status] IN ('Pending','Accepted','Rejected','Failed','Confirmed')");
                t.HasCheckConstraint("CK_Payments_Purpose", "[Purpose] IN ('Plan','SessionBooking')");
                t.HasCheckConstraint("CK_Payments_Amount", "[Amount] > 0");
                t.HasCheckConstraint("CK_Payments_Currency", "[Currency] = 'JOD'");
                t.HasCheckConstraint("CK_Payments_PaidAt", "([Status] IN ('Accepted','Confirmed')) OR [PaidAtUtc] IS NULL");
            });
            e.HasKey(x => x.PaymentId);
            e.HasIndex(x => x.PublicId).IsUnique();
            e.HasIndex(x => x.EndToEndId).IsUnique();
            e.HasIndex(x => x.UserId);
            e.HasIndex(x => new { x.Purpose, x.ReferenceId });
            e.HasIndex(x => x.MessageId);
            e.Property(x => x.Purpose).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.ReferenceId).HasMaxLength(80).IsUnicode(false);
            e.Property(x => x.Description).HasMaxLength(200);
            e.Property(x => x.Amount).HasPrecision(10, 3);
            e.Property(x => x.Currency).HasMaxLength(3).IsUnicode(false);
            e.Property(x => x.Method).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.Provider).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.Environment).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.EndToEndId).HasMaxLength(35).IsUnicode(false);
            e.Property(x => x.MessageId).HasMaxLength(100).IsUnicode(false);
            e.Property(x => x.InstructionId).HasMaxLength(100).IsUnicode(false);
            e.Property(x => x.Status).HasMaxLength(10).IsUnicode(false);
            e.Property(x => x.GatewayStatus).HasMaxLength(40);
            e.Property(x => x.RawResponse).HasMaxLength(2000);
            e.Property(x => x.LastError).HasMaxLength(300);
            e.Property(x => x.CreatedAtUtc).HasPrecision(3);
            e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.Property(x => x.PaidAtUtc).HasPrecision(3);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.NoAction);
        });
    }
}
