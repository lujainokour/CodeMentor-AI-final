using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Companies;

// Company portal (store: js/company-store.js). Statuses are the ones the original store uses:
// application: Under Review -> Interview Scheduled -> Accepted / Declined (training review: Completed / Changes requested), opportunity: Active / Paused / Closed.
public class CompanyProfile
{
    public int UserId { get; set; }
    public string Name { get; set; } = "";
    public string Industry { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Location { get; set; } = "";
    public string Website { get; set; } = "";
    public string Size { get; set; } = "";
    public string About { get; set; } = "";
    public string TechStackJson { get; set; } = "[]";
    public string HiringStatus { get; set; } = "";
    public int? FoundedYear { get; set; }
    public int TalentViews { get; set; }
    public string Verification { get; set; } = "Unverified";   // Unverified | Under review | Verified | Suspended (set by an Admin; there is no company-side way to change it)
    public string VerificationNotes { get; set; } = "";
    public DateTime UpdatedAtUtc { get; set; }
}
public class CompanyOpportunity
{
    public int OpportunityId { get; set; }
    public string ClientId { get; set; } = null!;
    public int CompanyUserId { get; set; }
    public string Title { get; set; } = null!;
    public string OpportunityType { get; set; } = null!;
    public string Department { get; set; } = null!;
    public string Location { get; set; } = null!;
    public string Duration { get; set; } = null!;
    public string Stipend { get; set; } = null!;
    public string Status { get; set; } = "Active";
    public string SkillsJson { get; set; } = "[]";
    public string Description { get; set; } = null!;
    public DateTime PostedAtUtc { get; set; }
}
public class CompanyApplication
{
    public int ApplicationId { get; set; }
    public string ClientId { get; set; } = null!;
    public int? OpportunityId { get; set; }
    public string OpportunityClientId { get; set; } = null!;
    public string OpportunityTitle { get; set; } = null!;
    public string OpportunityDescription { get; set; } = "";
    public int CompanyUserId { get; set; }
    public int StudentUserId { get; set; }
    public string StudentName { get; set; } = null!;
    public string CoverNote { get; set; } = null!;
    public string Status { get; set; } = "Under Review";
    public string? InterviewDate { get; set; }
    public string? MeetingLink { get; set; }
    public string PlanState { get; set; } = "To Do";
    public string BuildState { get; set; } = "To Do";
    public string TestState { get; set; } = "To Do";
    public string DeliverState { get; set; } = "To Do";
    public string? SubmissionUrl { get; set; }
    public string? SubmissionNotes { get; set; }
    public DateTime? SubmittedAtUtc { get; set; }
    public string? ReviewStatus { get; set; }          // Completed | Changes requested
    public DateTime? ReviewedAtUtc { get; set; }
    public DateTime AppliedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
}
public class CompanyThread
{
    public int ThreadId { get; set; }
    public string ClientId { get; set; } = null!;
    public int CompanyUserId { get; set; }
    public int StudentUserId { get; set; }
    public string StudentName { get; set; } = null!;
    public DateTime LastUpdatedUtc { get; set; }
    public List<CompanyMessage> Messages { get; set; } = [];
}
public class CompanyMessage
{
    public int MessageId { get; set; }
    public int ThreadId { get; set; }
    public string Sender { get; set; } = null!;        // company | student
    public string Text { get; set; } = null!;
    public DateTime TimeUtc { get; set; }
}

public static class CompanyModel
{
    public static void Configure(ModelBuilder mb)
    {
        mb.Entity<CompanyProfile>(e =>
        {
            e.ToTable("CompanyProfiles", t => t.HasCheckConstraint("CK_CompanyProfiles_Verification", "[Verification] IN ('Unverified','Under review','Verified','Suspended')"));
            e.HasKey(x => x.UserId);
            e.Property(x => x.Name).HasMaxLength(200); e.Property(x => x.Industry).HasMaxLength(120); e.Property(x => x.Phone).HasMaxLength(60); e.Property(x => x.Location).HasMaxLength(160); e.Property(x => x.Website).HasMaxLength(300);
            e.Property(x => x.Size).HasMaxLength(80); e.Property(x => x.About).HasMaxLength(3000); e.Property(x => x.HiringStatus).HasMaxLength(80); e.Property(x => x.Verification).HasMaxLength(12); e.Property(x => x.VerificationNotes).HasMaxLength(1000); e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.HasOne<User>().WithOne().HasForeignKey<CompanyProfile>(x => x.UserId).OnDelete(DeleteBehavior.NoAction);
        });
        mb.Entity<CompanyOpportunity>(e =>
        {
            e.ToTable("CompanyOpportunities"); e.HasKey(x => x.OpportunityId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => x.CompanyUserId);
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.Title).HasMaxLength(200); e.Property(x => x.OpportunityType).HasMaxLength(60); e.Property(x => x.Department).HasMaxLength(120); e.Property(x => x.Location).HasMaxLength(120);
            e.Property(x => x.Duration).HasMaxLength(80); e.Property(x => x.Stipend).HasMaxLength(80); e.Property(x => x.Status).HasMaxLength(12); e.Property(x => x.Description).HasMaxLength(4000); e.Property(x => x.PostedAtUtc).HasPrecision(3);
            e.HasOne<CompanyProfile>().WithMany().HasForeignKey(x => x.CompanyUserId).OnDelete(DeleteBehavior.NoAction);
        });
        mb.Entity<CompanyApplication>(e =>
        {
            e.ToTable("CompanyApplications", t => { t.HasCheckConstraint("CK_CompanyApplications_Status", "[Status] IN ('Under Review','Interview Scheduled','Accepted','Declined')"); t.HasCheckConstraint("CK_CompanyApplications_Review", "[ReviewStatus] IS NULL OR [ReviewStatus] IN ('Completed','Changes requested')"); });
            e.HasKey(x => x.ApplicationId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => x.CompanyUserId); e.HasIndex(x => x.StudentUserId); e.HasIndex(x => new { x.StudentUserId, x.OpportunityClientId }).IsUnique();
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.OpportunityClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.OpportunityTitle).HasMaxLength(200); e.Property(x => x.OpportunityDescription).HasMaxLength(4000);
            e.Property(x => x.StudentName).HasMaxLength(160); e.Property(x => x.CoverNote).HasMaxLength(3000); e.Property(x => x.Status).HasMaxLength(20); e.Property(x => x.InterviewDate).HasMaxLength(60); e.Property(x => x.MeetingLink).HasMaxLength(700);
            foreach (var p in new[] { nameof(CompanyApplication.PlanState), nameof(CompanyApplication.BuildState), nameof(CompanyApplication.TestState), nameof(CompanyApplication.DeliverState) }) e.Property(p).HasMaxLength(12);
            e.Property(x => x.SubmissionUrl).HasMaxLength(500); e.Property(x => x.SubmissionNotes).HasMaxLength(3000); e.Property(x => x.ReviewStatus).HasMaxLength(20);
            e.Property(x => x.SubmittedAtUtc).HasPrecision(3); e.Property(x => x.ReviewedAtUtc).HasPrecision(3); e.Property(x => x.AppliedAtUtc).HasPrecision(3); e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.HasOne<CompanyOpportunity>().WithMany().HasForeignKey(x => x.OpportunityId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne<CompanyProfile>().WithMany().HasForeignKey(x => x.CompanyUserId).OnDelete(DeleteBehavior.NoAction);
        });
        mb.Entity<CompanyThread>(e =>
        {
            e.ToTable("CompanyThreads"); e.HasKey(x => x.ThreadId); e.HasIndex(x => x.ClientId).IsUnique(); e.HasIndex(x => new { x.CompanyUserId, x.StudentUserId }).IsUnique();
            e.Property(x => x.ClientId).HasMaxLength(80).IsUnicode(false); e.Property(x => x.StudentName).HasMaxLength(160); e.Property(x => x.LastUpdatedUtc).HasPrecision(3);
            e.HasOne<CompanyProfile>().WithMany().HasForeignKey(x => x.CompanyUserId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.StudentUserId).OnDelete(DeleteBehavior.NoAction);
            e.HasMany(x => x.Messages).WithOne().HasForeignKey(m => m.ThreadId).OnDelete(DeleteBehavior.Cascade);
        });
        mb.Entity<CompanyMessage>(e =>
        {
            e.ToTable("CompanyMessages", t => t.HasCheckConstraint("CK_CompanyMessages_Sender", "[Sender] IN ('company','student')"));
            e.HasKey(x => x.MessageId); e.Property(x => x.Sender).HasMaxLength(8).IsUnicode(false); e.Property(x => x.Text).HasMaxLength(3000); e.Property(x => x.TimeUtc).HasPrecision(3);
        });
    }
}
