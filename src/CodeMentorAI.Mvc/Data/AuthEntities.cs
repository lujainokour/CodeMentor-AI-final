using CodeMentorAI.Mvc.Data.Entities;
using CodeMentorAI.Mvc.Auth;
using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data;

// Authentication tables added by the MVC migration (the reference schema has no credentials, sessions or audit log).
// They hang off dbo.Users and never change the reference tables' columns.

public class UserCredential
{
    [Key] public int UserId { get; set; }
    public Guid PublicId { get; set; }
    /// <summary>Format scrypt$N$r$p$salt$hash, identical to the Node server so existing hashes can be imported later.</summary>
    [StringLength(400)] public string PasswordHash { get; set; } = null!;
    [StringLength(100)] public string WebAuthnUserId { get; set; } = null!;
    public DateTime UpdatedAtUtc { get; set; }
    /// <summary>Null until the owner opened the emailed confirmation link (or reset the password through email).</summary>
    public DateTime? EmailVerifiedAtUtc { get; set; }
    public User User { get; set; } = null!;
}

public class UserSession
{
    [Key] public long SessionId { get; set; }
    [StringLength(64)] public string TokenHash { get; set; } = null!;
    public int UserId { get; set; }
    [StringLength(64)] public string CsrfToken { get; set; } = null!;
    [StringLength(20)] public string AuthMethod { get; set; } = null!;
    public DateTime CreatedAtUtc { get; set; }
    public DateTime LastSeenAtUtc { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime ReauthAtUtc { get; set; }
    public User User { get; set; } = null!;
}

public class AuthAuditEntry
{
    [Key] public long AuditId { get; set; }
    public int? UserId { get; set; }
    [StringLength(40)] public string Event { get; set; } = null!;
    [StringLength(12)] public string Outcome { get; set; } = null!;
    [StringLength(40)] public string? Reason { get; set; }
    [StringLength(24)] public string? IpHash { get; set; }
    [StringLength(160)] public string? UserAgent { get; set; }
    public DateTime CreatedAtUtc { get; set; }
}

public partial class ApplicationDbContext
{
    public DbSet<UserCredential> UserCredentials => Set<UserCredential>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<AuthAuditEntry> AuthAudit => Set<AuthAuditEntry>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<EmailVerificationToken> EmailVerificationTokens => Set<EmailVerificationToken>();
    public DbSet<CodeMentorAI.Mvc.Companies.CompanyProfile> CompanyProfiles => Set<CodeMentorAI.Mvc.Companies.CompanyProfile>();
    public DbSet<CodeMentorAI.Mvc.Companies.CompanyOpportunity> CompanyOpportunities => Set<CodeMentorAI.Mvc.Companies.CompanyOpportunity>();
    public DbSet<CodeMentorAI.Mvc.Companies.CompanyApplication> CompanyApplications => Set<CodeMentorAI.Mvc.Companies.CompanyApplication>();
    public DbSet<CodeMentorAI.Mvc.Companies.CompanyThread> CompanyThreads => Set<CodeMentorAI.Mvc.Companies.CompanyThread>();
    public DbSet<CodeMentorAI.Mvc.Companies.CompanyMessage> CompanyMessages => Set<CodeMentorAI.Mvc.Companies.CompanyMessage>();
    public DbSet<CodeMentorAI.Mvc.Services.ServiceRecord> ServiceRecords => Set<CodeMentorAI.Mvc.Services.ServiceRecord>();
    public DbSet<CodeMentorAI.Mvc.Teaching.PlatformSession> PlatformSessions => Set<CodeMentorAI.Mvc.Teaching.PlatformSession>();
    public DbSet<CodeMentorAI.Mvc.Teaching.PlatformSchedule> PlatformSchedules => Set<CodeMentorAI.Mvc.Teaching.PlatformSchedule>();
    public DbSet<CodeMentorAI.Mvc.Teaching.PlatformBooking> PlatformBookings => Set<CodeMentorAI.Mvc.Teaching.PlatformBooking>();
    public DbSet<CodeMentorAI.Mvc.Teaching.PlatformStudentNote> PlatformStudentNotes => Set<CodeMentorAI.Mvc.Teaching.PlatformStudentNote>();
    public DbSet<CodeMentorAI.Mvc.Student.VirtualInternship> VirtualInternships => Set<CodeMentorAI.Mvc.Student.VirtualInternship>();
    public DbSet<CodeMentorAI.Mvc.Student.VirtualInternshipTask> VirtualInternshipTasks => Set<CodeMentorAI.Mvc.Student.VirtualInternshipTask>();
    public DbSet<CodeMentorAI.Mvc.Mentoring.MentorApplication> MentorApplications => Set<CodeMentorAI.Mvc.Mentoring.MentorApplication>();
    public DbSet<CodeMentorAI.Mvc.Mentoring.MentorSession> MentorSessions => Set<CodeMentorAI.Mvc.Mentoring.MentorSession>();
    public DbSet<CodeMentorAI.Mvc.Mentoring.MentorSlot> MentorSlots => Set<CodeMentorAI.Mvc.Mentoring.MentorSlot>();
    public DbSet<CodeMentorAI.Mvc.Mentoring.MentorBooking> MentorBookings => Set<CodeMentorAI.Mvc.Mentoring.MentorBooking>();
    public DbSet<CodeMentorAI.Mvc.Mentoring.MentorReview> MentorReviews => Set<CodeMentorAI.Mvc.Mentoring.MentorReview>();
    public DbSet<CodeMentorAI.Mvc.Student.PlacementChoice> PlacementChoices => Set<CodeMentorAI.Mvc.Student.PlacementChoice>();
    public DbSet<CodeMentorAI.Mvc.Student.PlacementAttemptRef> PlacementAttemptRefs => Set<CodeMentorAI.Mvc.Student.PlacementAttemptRef>();
    public DbSet<CodeMentorAI.Mvc.Student.StudentRecord> StudentRecords => Set<CodeMentorAI.Mvc.Student.StudentRecord>();
    public DbSet<CodeMentorAI.Mvc.Assistant.AssistantAttempt> AssistantAttempts => Set<CodeMentorAI.Mvc.Assistant.AssistantAttempt>();
    public DbSet<CodeMentorAI.Mvc.Insights.StudentInsight> StudentInsights => Set<CodeMentorAI.Mvc.Insights.StudentInsight>();
    public DbSet<CodeMentorAI.Mvc.Insights.StudyActivity> StudyActivity => Set<CodeMentorAI.Mvc.Insights.StudyActivity>();
    public DbSet<CodeMentorAI.Mvc.Insights.StudyPlan> StudyPlans => Set<CodeMentorAI.Mvc.Insights.StudyPlan>();
    public DbSet<CodeMentorAI.Mvc.Payments.Payment> Payments => Set<CodeMentorAI.Mvc.Payments.Payment>();

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder)
    {
        CodeMentorAI.Mvc.Accessibility.AccessibilityPreferences.Configure(modelBuilder);
        CodeMentorAI.Mvc.Accessibility.AccessibilityUsageEvent.Configure(modelBuilder);
        CodeMentorAI.Mvc.Insights.InsightsModel.Configure(modelBuilder);
        CodeMentorAI.Mvc.Payments.PaymentsModel.Configure(modelBuilder);
        CodeMentorAI.Mvc.Mentoring.MentoringModel.Configure(modelBuilder);
        CodeMentorAI.Mvc.Student.InternshipModel.Configure(modelBuilder);
        CodeMentorAI.Mvc.Teaching.PlatformModel.Configure(modelBuilder);
        CodeMentorAI.Mvc.Services.ServiceModel.Configure(modelBuilder);
        CodeMentorAI.Mvc.Companies.CompanyModel.Configure(modelBuilder);
        modelBuilder.Entity<UserCredential>(e =>
        {
            e.ToTable("UserCredentials");
            e.HasOne(c => c.User).WithOne().HasForeignKey<UserCredential>(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(c => c.PublicId).IsUnique();
            e.Property(c => c.UpdatedAtUtc).HasPrecision(3);
            e.Property(c => c.EmailVerifiedAtUtc).HasPrecision(3);
        });
        modelBuilder.Entity<UserSession>(e =>
        {
            e.ToTable("UserSessions");
            e.HasIndex(s => s.TokenHash).IsUnique();
            e.HasIndex(s => s.UserId);
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
            foreach (var p in new[] { nameof(UserSession.CreatedAtUtc), nameof(UserSession.LastSeenAtUtc), nameof(UserSession.ExpiresAtUtc), nameof(UserSession.ReauthAtUtc) })
                e.Property(p).HasPrecision(3);
        });
        modelBuilder.Entity<CodeMentorAI.Mvc.Assistant.AssistantAttempt>(e =>
        {
            // One row per checked attempt. No answers, code, CV text or chat messages are stored: only task, counts and a category.
            e.ToTable("AssistantAttempts", t =>
            {
                t.HasCheckConstraint("CK_AssistantAttempts_Source", "[Source] IN ('practice','formative','browser')");
                t.HasCheckConstraint("CK_AssistantAttempts_Score", "[Score] >= 0 AND [Max] >= 1 AND [Score] <= [Max]");
            });
            e.HasKey(x => x.AttemptId);
            e.Property(x => x.Source).HasMaxLength(10).IsUnicode(false);
            e.Property(x => x.Exercise).HasMaxLength(120);
            e.Property(x => x.Language).HasMaxLength(20);
            e.Property(x => x.Skill).HasMaxLength(20);
            e.Property(x => x.AttemptKey).HasMaxLength(64).IsUnicode(false);
            e.Property(x => x.CreatedAtUtc).HasPrecision(3);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.UserId, x.AttemptKey }).IsUnique();
            e.HasIndex(x => new { x.UserId, x.CreatedAtUtc });
            e.HasIndex(x => new { x.Source, x.Exercise });
        });
        modelBuilder.Entity<CodeMentorAI.Mvc.Student.StudentRecord>(e =>
        {
            // Learning records of one student, keyed by the frontend storage key. Cascade-deleted with the user.
            e.ToTable("StudentRecords");
            e.HasKey(x => new { x.UserId, x.StoreKey });
            e.Property(x => x.StoreKey).HasMaxLength(200).IsUnicode(false);
            e.Property(x => x.Value).HasColumnType("nvarchar(max)");
            e.Property(x => x.UpdatedAtUtc).HasPrecision(3);
            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        // The column has DEFAULT SYSUTCDATETIME(), which would stamp imported attempts with the import time. Always send the value, null included.
        modelBuilder.Entity<AssessmentAttempt>().Property(x => x.StartedAtUtc).ValueGeneratedNever();
        modelBuilder.Entity<CodeMentorAI.Mvc.Student.PlacementChoice>(e =>
        {
            e.ToTable("PlacementChoices", t => { t.HasCheckConstraint("CK_PlacementChoices_Mode", "[Mode] IN ('recommended','override')"); t.HasCheckConstraint("CK_PlacementChoices_Start", "[StartLevel] >= 1"); });
            e.HasKey(x => new { x.UserId, x.CourseId });
            e.Property(x => x.Mode).HasMaxLength(12).IsUnicode(false);
            e.Property(x => x.ClientAttemptId).HasMaxLength(80).IsUnicode(false);
            e.Property(x => x.SelectedAtUtc).HasPrecision(3);
            e.HasOne<StudentProfile>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne(x => x.Course).WithMany().HasForeignKey(x => x.CourseId).OnDelete(DeleteBehavior.NoAction);
        });
        modelBuilder.Entity<CodeMentorAI.Mvc.Student.PlacementAttemptRef>(e =>
        {
            e.ToTable("PlacementAttemptRefs");
            e.HasKey(x => x.ClientAttemptId);
            e.Property(x => x.ClientAttemptId).HasMaxLength(80).IsUnicode(false);
            e.HasIndex(x => x.AttemptId).IsUnique();
            e.HasIndex(x => x.UserId);
            e.HasOne<AssessmentAttempt>().WithOne().HasForeignKey<CodeMentorAI.Mvc.Student.PlacementAttemptRef>(x => x.AttemptId).OnDelete(DeleteBehavior.NoAction);
            e.HasOne<StudentProfile>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.NoAction);
        });
        modelBuilder.Entity<EmailVerificationToken>(e =>
        {
            e.ToTable("EmailVerificationTokens");
            e.HasKey(t => t.TokenId);
            e.Property(t => t.TokenHash).HasMaxLength(64).IsUnicode(false);
            e.HasIndex(t => t.TokenHash).IsUnique();
            e.HasIndex(t => t.UserId);
            e.Property(t => t.CreatedAtUtc).HasPrecision(3); e.Property(t => t.ExpiresAtUtc).HasPrecision(3); e.Property(t => t.UsedAtUtc).HasPrecision(3);
            e.HasOne<User>().WithMany().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        modelBuilder.Entity<PasswordResetToken>(e =>
        {
            e.ToTable("PasswordResetTokens");
            e.HasKey(t => t.TokenId);
            e.Property(t => t.TokenHash).HasMaxLength(64).IsUnicode(false);
            e.HasIndex(t => t.TokenHash).IsUnique();
            e.HasIndex(t => t.UserId);
            e.Property(t => t.CreatedAtUtc).HasPrecision(3); e.Property(t => t.ExpiresAtUtc).HasPrecision(3); e.Property(t => t.UsedAtUtc).HasPrecision(3);
            e.HasOne<User>().WithMany().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        modelBuilder.Entity<AuthAuditEntry>(e =>
        {
            e.ToTable("AuthAudit");
            e.HasIndex(a => a.CreatedAtUtc);
            e.Property(a => a.CreatedAtUtc).HasPrecision(3);
        });
    }
}
