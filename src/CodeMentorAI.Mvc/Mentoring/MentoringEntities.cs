using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Mentoring;

// Student Tutor ("peer mentoring") records. A Student Tutor is NOT a new role: it is a Student whose MentorApplication was approved by an Admin.
// Status names are the ones the existing application already uses (see MIGRATION-STATUS.md for the comparison with the approved workflow).

public class MentorApplication
{
    public int ApplicationId { get; set; }
    public string ClientId { get; set; } = null!;
    public int OwnerUserId { get; set; }
    public string Name { get; set; } = null!;
    public string LanguageName { get; set; } = null!;
    public string Bio { get; set; } = null!;
    public string Experience { get; set; } = null!;
    public string Topics { get; set; } = null!;
    public string Outline { get; set; } = null!;
    public string PortfolioUrl { get; set; } = null!;
    public string Status { get; set; } = null!;       // Pending | Approved | Changes requested | Rejected
    public string Feedback { get; set; } = "";
    public int Revision { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public User Owner { get; set; } = null!;
}

public class MentorSession
{
    public int SessionId { get; set; }
    public string ClientId { get; set; } = null!;
    public int OwnerUserId { get; set; }
    public string MentorName { get; set; } = null!;
    public string Title { get; set; } = null!;
    public string LanguageName { get; set; } = null!;
    public string Description { get; set; } = null!;
    public string Outcome { get; set; } = null!;
    public string Requirements { get; set; } = null!;
    public string Level { get; set; } = null!;
    public int DurationMinutes { get; set; }
    public decimal Price { get; set; }
    public string Status { get; set; } = null!;       // Draft | Published
    public string? AdminHold { get; set; }
    public int Revision { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public User Owner { get; set; } = null!;
    public List<MentorSlot> Slots { get; set; } = [];
}

public class MentorSlot
{
    public int SlotId { get; set; }
    public string ClientId { get; set; } = null!;
    public int SessionId { get; set; }
    public DateTime StartAtUtc { get; set; }
    public MentorSession Session { get; set; } = null!;
}

public class MentorBooking
{
    public int BookingId { get; set; }
    public string ClientId { get; set; } = null!;
    public int SessionId { get; set; }
    public string SlotClientId { get; set; } = null!;
    public int StudentUserId { get; set; }
    public int MentorUserId { get; set; }
    public string StudentName { get; set; } = null!;
    public string MentorName { get; set; } = null!;
    public string Title { get; set; } = null!;
    public DateTime StartAtUtc { get; set; }
    public int DurationMinutes { get; set; }
    public decimal Price { get; set; }
    public string Notes { get; set; } = null!;
    public string Status { get; set; } = null!;       // Requested | Confirmed | Declined | Cancelled | Completed
    public string MeetingUrl { get; set; } = "";
    public string Reason { get; set; } = "";
    public int Revision { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public MentorSession Session { get; set; } = null!;
    public User Student { get; set; } = null!;
    public User Mentor { get; set; } = null!;
}

public class MentorReview
{
    public int ReviewId { get; set; }
    public string ClientId { get; set; } = null!;
    public int BookingId { get; set; }
    public int OwnerUserId { get; set; }
    public int Rating { get; set; }
    public string Comment { get; set; } = "";
    public int Revision { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public MentorBooking Booking { get; set; } = null!;
}

public static class MentoringModel
{
    public static void Configure(ModelBuilder mb)
    {
        mb.Entity<MentorApplication>(e =>
        {
            e.ToTable("MentorApplications", t => t.HasCheckConstraint("CK_MentorApplications_Status", "[Status] IN ('Pending','Approved','Changes requested','Rejected')"));
            e.HasKey(x => x.ApplicationId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => x.OwnerUserId).IsUnique();
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.Name).HasMaxLength(160); e.Property(x => x.LanguageName).HasMaxLength(60);
            e.Property(x => x.Bio).HasMaxLength(1000); e.Property(x => x.Experience).HasMaxLength(1500); e.Property(x => x.Topics).HasMaxLength(300); e.Property(x => x.Outline).HasMaxLength(1500); e.Property(x => x.PortfolioUrl).HasMaxLength(700);
            e.Property(x => x.Status).HasMaxLength(20).IsUnicode(false); e.Property(x => x.Feedback).HasMaxLength(1000);
            e.Property(x => x.CreatedAtUtc).HasPrecision(3); e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.HasOne(x => x.Owner).WithMany().HasForeignKey(x => x.OwnerUserId).OnDelete(DeleteBehavior.NoAction);
        });
        mb.Entity<MentorSession>(e =>
        {
            e.ToTable("MentorSessions", t => { t.HasCheckConstraint("CK_MentorSessions_Status", "[Status] IN ('Draft','Published')"); t.HasCheckConstraint("CK_MentorSessions_Duration", "[DurationMinutes] IN (30,45,60)"); t.HasCheckConstraint("CK_MentorSessions_Price", "[Price] >= 0 AND [Price] <= 250"); });
            e.HasKey(x => x.SessionId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => x.OwnerUserId);
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.MentorName).HasMaxLength(160); e.Property(x => x.Title).HasMaxLength(100); e.Property(x => x.LanguageName).HasMaxLength(60);
            e.Property(x => x.Description).HasMaxLength(1500); e.Property(x => x.Outcome).HasMaxLength(500); e.Property(x => x.Requirements).HasMaxLength(500); e.Property(x => x.Level).HasMaxLength(20).IsUnicode(false);
            e.Property(x => x.Status).HasMaxLength(10).IsUnicode(false); e.Property(x => x.AdminHold).HasMaxLength(500); e.Property(x => x.Price).HasPrecision(8, 2);
            e.Property(x => x.CreatedAtUtc).HasPrecision(3); e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.HasOne(x => x.Owner).WithMany().HasForeignKey(x => x.OwnerUserId).OnDelete(DeleteBehavior.NoAction);
            e.HasMany(x => x.Slots).WithOne(x => x.Session).HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.Cascade);
        });
        mb.Entity<MentorSlot>(e =>
        {
            e.ToTable("MentorSlots"); e.HasKey(x => x.SlotId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => x.SessionId);
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.StartAtUtc).HasPrecision(3);
        });
        mb.Entity<MentorBooking>(e =>
        {
            e.ToTable("MentorBookings", t => { t.HasCheckConstraint("CK_MentorBookings_Status", "[Status] IN ('Requested','Confirmed','Declined','Cancelled','Completed')"); t.HasCheckConstraint("CK_MentorBookings_Parties", "[StudentUserId] <> [MentorUserId]"); });
            e.HasKey(x => x.BookingId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => x.StudentUserId); e.HasIndex(x => x.MentorUserId); e.HasIndex(x => x.SessionId);
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.SlotClientId).HasMaxLength(80).IsUnicode(false);
            e.Property(x => x.StudentName).HasMaxLength(160); e.Property(x => x.MentorName).HasMaxLength(160); e.Property(x => x.Title).HasMaxLength(100);
            e.Property(x => x.Notes).HasMaxLength(1000); e.Property(x => x.Status).HasMaxLength(10).IsUnicode(false); e.Property(x => x.MeetingUrl).HasMaxLength(700); e.Property(x => x.Reason).HasMaxLength(520);
            e.Property(x => x.Price).HasPrecision(8, 2); e.Property(x => x.StartAtUtc).HasPrecision(3); e.Property(x => x.CreatedAtUtc).HasPrecision(3); e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.HasOne(x => x.Session).WithMany().HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne(x => x.Student).WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne(x => x.Mentor).WithMany().HasForeignKey(x => x.MentorUserId).OnDelete(DeleteBehavior.NoAction);
        });
        mb.Entity<MentorReview>(e =>
        {
            e.ToTable("MentorReviews", t => t.HasCheckConstraint("CK_MentorReviews_Rating", "[Rating] BETWEEN 1 AND 5"));
            e.HasKey(x => x.ReviewId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => x.BookingId).IsUnique();
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.Comment).HasMaxLength(1000); e.Property(x => x.CreatedAtUtc).HasPrecision(3);
            e.HasOne(x => x.Booking).WithMany().HasForeignKey(x => x.BookingId).OnDelete(DeleteBehavior.NoAction);
        });
    }
}

