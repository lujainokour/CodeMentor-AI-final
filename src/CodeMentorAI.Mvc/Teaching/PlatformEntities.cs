using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Teaching;

// Administrator-managed platform sessions (the "instructor" sessions of the original admin pages): sessions, one weekly schedule, student booking
// requests and the progress notes an Admin keeps about students. Sample/demo records of the browser store are never stored here.
public class PlatformSession
{
    public int SessionId { get; set; }
    public string ClientId { get; set; } = null!;
    public string Title { get; set; } = null!;
    public string Subject { get; set; } = null!;
    public string Level { get; set; } = null!;
    public int DurationMinutes { get; set; }
    public string SessionType { get; set; } = null!;
    public decimal Price { get; set; }
    public string Description { get; set; } = null!;
    public string Status { get; set; } = null!;       // Active | Paused
    public DateTime CreatedAtUtc { get; set; }
}
public class PlatformSchedule
{
    public int ScheduleId { get; set; }
    public decimal DefaultRate { get; set; }
    public string MeetingPlatform { get; set; } = null!;
    public string AvailabilityJson { get; set; } = null!;
    public DateTime UpdatedAtUtc { get; set; }
}
public class PlatformBooking
{
    public int BookingId { get; set; }
    public string ClientId { get; set; } = null!;
    public int SessionId { get; set; }
    public int StudentUserId { get; set; }
    public string StudentName { get; set; } = null!;
    public string SessionTitle { get; set; } = null!;
    public string RequestedDate { get; set; } = null!;
    public string RequestedTime { get; set; } = null!;
    public DateTime StartsAtUtc { get; set; }
    public int DurationMinutes { get; set; }
    public decimal Price { get; set; }
    public string Notes { get; set; } = null!;
    public string Status { get; set; } = null!;       // Pending | Confirmed | Declined | Completed | Cancelled
    public string MeetingUrl { get; set; } = "";
    public string Reason { get; set; } = "";
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}
public class PlatformStudentNote
{
    public int NoteId { get; set; }
    public int StudentUserId { get; set; }
    public string NoteDate { get; set; } = null!;
    public string Text { get; set; } = null!;
    public int AuthorUserId { get; set; }
}

public static class PlatformModel
{
    public static void Configure(ModelBuilder mb)
    {
        mb.Entity<PlatformSession>(e =>
        {
            e.ToTable("PlatformSessions", t => { t.HasCheckConstraint("CK_PlatformSessions_Status", "[Status] IN ('Active','Paused')"); t.HasCheckConstraint("CK_PlatformSessions_Price", "[Price] >= 0"); t.HasCheckConstraint("CK_PlatformSessions_Duration", "[DurationMinutes] >= 1"); });
            e.HasKey(x => x.SessionId); e.HasIndex(x => x.ClientId).IsUnique();
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.Title).HasMaxLength(200); e.Property(x => x.Subject).HasMaxLength(120); e.Property(x => x.Level).HasMaxLength(60);
            e.Property(x => x.SessionType).HasMaxLength(60); e.Property(x => x.Description).HasMaxLength(3000); e.Property(x => x.Status).HasMaxLength(8).IsUnicode(false); e.Property(x => x.Price).HasPrecision(8, 2); e.Property(x => x.CreatedAtUtc).HasPrecision(3);
        });
        mb.Entity<PlatformSchedule>(e =>
        {
            e.ToTable("PlatformSchedules"); e.HasKey(x => x.ScheduleId); e.Property(x => x.MeetingPlatform).HasMaxLength(30); e.Property(x => x.DefaultRate).HasPrecision(8, 2); e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
        });
        mb.Entity<PlatformBooking>(e =>
        {
            e.ToTable("PlatformBookings", t => t.HasCheckConstraint("CK_PlatformBookings_Status", "[Status] IN ('Pending','Confirmed','Declined','Completed','Cancelled')"));
            e.HasKey(x => x.BookingId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => x.StudentUserId); e.HasIndex(x => x.SessionId);
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.StudentName).HasMaxLength(160); e.Property(x => x.SessionTitle).HasMaxLength(200);
            e.Property(x => x.RequestedDate).HasMaxLength(10).IsUnicode(false); e.Property(x => x.RequestedTime).HasMaxLength(40); e.Property(x => x.Notes).HasMaxLength(1000); e.Property(x => x.Status).HasMaxLength(10).IsUnicode(false);
            e.Property(x => x.MeetingUrl).HasMaxLength(700); e.Property(x => x.Reason).HasMaxLength(1000); e.Property(x => x.Price).HasPrecision(8, 2);
            e.Property(x => x.StartsAtUtc).HasPrecision(3); e.Property(x => x.CreatedAtUtc).HasPrecision(3); e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.HasOne<PlatformSession>().WithMany().HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.NoAction);
        });
        mb.Entity<PlatformStudentNote>(e =>
        {
            e.ToTable("PlatformStudentNotes"); e.HasKey(x => x.NoteId); e.HasIndex(x => x.StudentUserId);
            e.Property(x => x.NoteDate).HasMaxLength(10).IsUnicode(false); e.Property(x => x.Text).HasMaxLength(3000);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.AuthorUserId).OnDelete(DeleteBehavior.NoAction);
        });
    }
}
