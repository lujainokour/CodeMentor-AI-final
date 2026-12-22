using System;
using System.Collections.Generic;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data;

public partial class ApplicationDbContext : DbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<Assessment> Assessments { get; set; }

    public virtual DbSet<AssessmentAttempt> AssessmentAttempts { get; set; }

    public virtual DbSet<AttemptAnswer> AttemptAnswers { get; set; }

    public virtual DbSet<CodeSubmission> CodeSubmissions { get; set; }

    public virtual DbSet<CodingTask> CodingTasks { get; set; }

    public virtual DbSet<Course> Courses { get; set; }

    public virtual DbSet<Enrollment> Enrollments { get; set; }

    public virtual DbSet<Language> Languages { get; set; }

    public virtual DbSet<Lesson> Lessons { get; set; }

    public virtual DbSet<LessonCompletion> LessonCompletions { get; set; }

    public virtual DbSet<LessonResource> LessonResources { get; set; }

    public virtual DbSet<Level> Levels { get; set; }

    public virtual DbSet<LevelObjective> LevelObjectives { get; set; }

    public virtual DbSet<Question> Questions { get; set; }

    public virtual DbSet<QuestionOption> QuestionOptions { get; set; }

    public virtual DbSet<StudentProfile> StudentProfiles { get; set; }

    public virtual DbSet<SubmissionTestResult> SubmissionTestResults { get; set; }

    public virtual DbSet<TaskHint> TaskHints { get; set; }

    public virtual DbSet<TaskTestCase> TaskTestCases { get; set; }

    public virtual DbSet<TaskWorkspaceState> TaskWorkspaceStates { get; set; }

    public virtual DbSet<Topic> Topics { get; set; }

    public virtual DbSet<User> Users { get; set; }

    public virtual DbSet<VAssessmentScore> VAssessmentScores { get; set; }

    public virtual DbSet<VEnrollmentProgress> VEnrollmentProgresses { get; set; }

    public virtual DbSet<VSubmissionOutcome> VSubmissionOutcomes { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Assessment>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_Assessments_Version"));

            entity.Property(e => e.PublicationStatus).HasDefaultValue("Draft", "DF_Assessments_PublicationStatus");

            entity.HasOne(d => d.ScopeCourse).WithMany(p => p.Assessments).HasConstraintName("FK_Assessments_1_Courses_ScopeCourseId");

            entity.HasOne(d => d.ScopeLesson).WithMany(p => p.Assessments).HasConstraintName("FK_Assessments_3_Lessons_ScopeLessonId");

            entity.HasOne(d => d.ScopeLevel).WithMany(p => p.Assessments).HasConstraintName("FK_Assessments_2_Levels_ScopeLevelId");
        });

        modelBuilder.Entity<AssessmentAttempt>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_AssessmentAttempts_Lifecycle"));

            entity.Property(e => e.EvidenceOrigin).HasDefaultValue("server", "DF_AssessmentAttempts_EvidenceOrigin");
            entity.Property(e => e.StartedAtUtc).HasDefaultValueSql("(sysutcdatetime())", "DF_AssessmentAttempts_StartedAtUtc");
            entity.Property(e => e.Status).HasDefaultValue("InProgress", "DF_AssessmentAttempts_Status");

            entity.HasOne(d => d.Assessment).WithMany(p => p.AssessmentAttempts)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AssessmentAttempts_2_Assessments_AssessmentId");

            entity.HasOne(d => d.User).WithMany(p => p.AssessmentAttempts)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AssessmentAttempts_1_StudentProfiles_UserId");
        });

        modelBuilder.Entity<AttemptAnswer>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_AttemptAnswers_Lifecycle"));

            entity.HasOne(d => d.Question).WithMany(p => p.AttemptAnswers)
                .HasPrincipalKey(p => new { p.AssessmentId, p.QuestionId })
                .HasForeignKey(d => new { d.AssessmentId, d.QuestionId })
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AttemptAnswers_2_Answer_QuestionVersion");

            entity.HasOne(d => d.AssessmentAttempt).WithMany(p => p.AttemptAnswers)
                .HasPrincipalKey(p => new { p.AttemptId, p.AssessmentId })
                .HasForeignKey(d => new { d.AttemptId, d.AssessmentId })
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_AttemptAnswers_1_Answer_AttemptVersion");

            entity.HasOne(d => d.QuestionOption).WithMany(p => p.AttemptAnswers)
                .HasPrincipalKey(p => new { p.QuestionId, p.OptionId })
                .HasForeignKey(d => new { d.QuestionId, d.OptionId })
                .HasConstraintName("FK_AttemptAnswers_3_Answer_QuestionOption");
        });

        modelBuilder.Entity<CodeSubmission>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_CodeSubmissions_Lifecycle"));

            entity.Property(e => e.EvaluationStatus).HasDefaultValue("Pending", "DF_CodeSubmissions_EvaluationStatus");
            entity.Property(e => e.EvidenceOrigin).HasDefaultValue("server", "DF_CodeSubmissions_EvidenceOrigin");
            entity.Property(e => e.SubmittedAtUtc).HasDefaultValueSql("(sysutcdatetime())", "DF_CodeSubmissions_SubmittedAtUtc");

            entity.HasOne(d => d.Enrollment).WithMany(p => p.CodeSubmissions)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_CodeSubmissions_1_Enrollments_EnrollmentId");

            entity.HasOne(d => d.Task).WithMany(p => p.CodeSubmissions)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_CodeSubmissions_2_CodingTasks_TaskId");
        });

        modelBuilder.Entity<CodingTask>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_CodingTasks_Version"));

            entity.Property(e => e.PublicationStatus).HasDefaultValue("Draft", "DF_CodingTasks_PublicationStatus");

            entity.HasOne(d => d.Level).WithMany(p => p.CodingTasks)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_CodingTasks_1_Levels_LevelId");

            entity.HasMany(d => d.Topics).WithMany(p => p.Tasks)
                .UsingEntity<Dictionary<string, object>>(
                    "CodingTaskTopic",
                    r => r.HasOne<Topic>().WithMany()
                        .HasForeignKey("TopicId")
                        .OnDelete(DeleteBehavior.ClientSetNull)
                        .HasConstraintName("FK_CodingTaskTopics_2_Topics_TopicId"),
                    l => l.HasOne<CodingTask>().WithMany()
                        .HasForeignKey("TaskId")
                        .OnDelete(DeleteBehavior.ClientSetNull)
                        .HasConstraintName("FK_CodingTaskTopics_1_CodingTasks_TaskId"),
                    j =>
                    {
                        j.HasKey("TaskId", "TopicId");
                        j.ToTable("CodingTaskTopics", tb => tb.HasTrigger("TR_CodingTaskTopics_Version"));
                        j.HasIndex(new[] { "TopicId" }, "IX_CodingTaskTopics_TopicId");
                    });
        });

        modelBuilder.Entity<Course>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_Courses_Structure"));

            entity.Property(e => e.ContentVersion)
                .IsRowVersion()
                .IsConcurrencyToken();
            entity.Property(e => e.CreatedAtUtc).HasDefaultValueSql("(sysutcdatetime())", "DF_Courses_CreatedAtUtc");
            entity.Property(e => e.PublicationStatus).HasDefaultValue("Draft", "DF_Courses_PublicationStatus");

            entity.HasOne(d => d.CreatedByUser).WithMany(p => p.Courses).HasConstraintName("FK_Courses_2_Users_CreatedByUserId");

            entity.HasOne(d => d.Language).WithMany(p => p.Courses)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Courses_1_Languages_LanguageId");
        });

        modelBuilder.Entity<Enrollment>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_Enrollments_Ownership"));

            entity.Property(e => e.EnrolledAtUtc).HasDefaultValueSql("(sysutcdatetime())", "DF_Enrollments_EnrolledAtUtc");
            entity.Property(e => e.EvidenceOrigin).HasDefaultValue("server", "DF_Enrollments_EvidenceOrigin");
            entity.Property(e => e.ParticipationStatus).HasDefaultValue("Active", "DF_Enrollments_ParticipationStatus");

            entity.HasOne(d => d.Course).WithMany(p => p.Enrollments)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Enrollments_2_Courses_CourseId");

            entity.HasOne(d => d.Student).WithMany(p => p.Enrollments)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Enrollments_1_StudentProfiles_StudentId");
        });

        modelBuilder.Entity<Language>(entity =>
        {
            entity.Property(e => e.ContentReadinessCode).HasDefaultValue("ComingSoon", "DF_Languages_ContentReadinessCode");
        });

        modelBuilder.Entity<Lesson>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_Lessons_Structure"));

            entity.Property(e => e.PublicationStatus).HasDefaultValue("Draft", "DF_Lessons_PublicationStatus");
            entity.Property(e => e.UpdatedAtUtc).HasDefaultValueSql("(sysutcdatetime())", "DF_Lessons_UpdatedAtUtc");

            entity.HasOne(d => d.Level).WithMany(p => p.Lessons)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Lessons_1_Levels_LevelId");

            entity.HasOne(d => d.Topic).WithMany(p => p.Lessons)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Lessons_2_Topics_TopicId");
        });

        modelBuilder.Entity<LessonCompletion>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_LessonCompletions_Integrity"));

            entity.Property(e => e.EvidenceOrigin).HasDefaultValue("server", "DF_LessonCompletions_EvidenceOrigin");

            entity.HasOne(d => d.Enrollment).WithMany(p => p.LessonCompletions)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_LessonCompletions_1_Enrollments_EnrollmentId");

            entity.HasOne(d => d.Lesson).WithMany(p => p.LessonCompletions)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_LessonCompletions_2_Lessons_LessonId");
        });

        modelBuilder.Entity<LessonResource>(entity =>
        {
            entity.HasOne(d => d.Lesson).WithMany(p => p.LessonResources)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_LessonResources_1_Lessons_LessonId");
        });

        modelBuilder.Entity<Level>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_Levels_Structure"));

            entity.Property(e => e.CreatedAtUtc).HasDefaultValueSql("(sysutcdatetime())", "DF_Levels_CreatedAtUtc");
            entity.Property(e => e.PublicationStatus).HasDefaultValue("Draft", "DF_Levels_PublicationStatus");

            entity.HasOne(d => d.Course).WithMany(p => p.Levels)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Levels_1_Courses_CourseId");
        });

        modelBuilder.Entity<LevelObjective>(entity =>
        {
            entity.HasOne(d => d.Level).WithMany(p => p.LevelObjectives)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_LevelObjectives_1_Levels_LevelId");
        });

        modelBuilder.Entity<Question>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_Questions_Version"));

            entity.HasOne(d => d.Assessment).WithMany(p => p.Questions)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Questions_1_Assessments_AssessmentId");

            entity.HasOne(d => d.Topic).WithMany(p => p.Questions)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Questions_2_Topics_TopicId");
        });

        modelBuilder.Entity<QuestionOption>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_QuestionOptions_Version"));

            entity.HasOne(d => d.Question).WithMany(p => p.QuestionOptions)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_QuestionOptions_1_Questions_QuestionId");
        });

        modelBuilder.Entity<StudentProfile>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_StudentProfiles_Role"));

            entity.Property(e => e.UserId).ValueGeneratedNever();
            entity.Property(e => e.UpdatedAtUtc).HasDefaultValueSql("(sysutcdatetime())", "DF_StudentProfiles_UpdatedAtUtc");

            entity.HasOne(d => d.PreferredLanguage).WithMany(p => p.StudentProfiles)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_StudentProfiles_2_Languages_PreferredLanguageId");

            entity.HasOne(d => d.User).WithOne(p => p.StudentProfile)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_StudentProfiles_1_Users_UserId");
        });

        modelBuilder.Entity<SubmissionTestResult>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_SubmissionTestResults_Integrity"));

            entity.HasOne(d => d.CodeSubmission).WithMany(p => p.SubmissionTestResults)
                .HasPrincipalKey(p => new { p.SubmissionId, p.TaskId })
                .HasForeignKey(d => new { d.SubmissionId, d.TaskId })
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_SubmissionTestResults_1_Result_SubmissionVersion");

            entity.HasOne(d => d.TaskTestCase).WithMany(p => p.SubmissionTestResults)
                .HasPrincipalKey(p => new { p.TaskId, p.TestCaseId })
                .HasForeignKey(d => new { d.TaskId, d.TestCaseId })
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_SubmissionTestResults_2_Result_TestVersion");
        });

        modelBuilder.Entity<TaskHint>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_TaskHints_Version"));

            entity.HasOne(d => d.Task).WithMany(p => p.TaskHints)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_TaskHints_1_CodingTasks_TaskId");
        });

        modelBuilder.Entity<TaskTestCase>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_TaskTestCases_Version"));

            entity.Property(e => e.IsPublic).HasDefaultValue(true, "DF_TaskTestCases_IsPublic");

            entity.HasOne(d => d.Task).WithMany(p => p.TaskTestCases)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_TaskTestCases_1_CodingTasks_TaskId");
        });

        modelBuilder.Entity<TaskWorkspaceState>(entity =>
        {
            entity.ToTable("TaskWorkspaceState", tb => tb.HasTrigger("TR_TaskWorkspaceState_Integrity"));

            entity.Property(e => e.StateUpdatedAtUtc).HasDefaultValueSql("(sysutcdatetime())", "DF_TaskWorkspaceState_StateUpdatedAtUtc");

            entity.HasOne(d => d.Enrollment).WithMany(p => p.TaskWorkspaceStates)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_TaskWorkspaceState_1_Enrollments_EnrollmentId");

            entity.HasOne(d => d.Task).WithMany(p => p.TaskWorkspaceStates)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_TaskWorkspaceState_2_CodingTasks_TaskId");
        });

        modelBuilder.Entity<Topic>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_Topics_Structure"));

            entity.HasOne(d => d.Language).WithMany(p => p.Topics)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("FK_Topics_1_Languages_LanguageId");

            entity.HasOne(d => d.ParentTopic).WithMany(p => p.InverseParentTopic).HasConstraintName("FK_Topics_2_Topics_ParentTopicId");
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable(tb => tb.HasTrigger("TR_Users_StudentRole"));

            entity.Property(e => e.AccountStatus).HasDefaultValue("Enabled", "DF_Users_AccountStatus");
            entity.Property(e => e.CreatedAtUtc).HasDefaultValueSql("(sysutcdatetime())", "DF_Users_CreatedAtUtc");
            entity.Property(e => e.RoleCode).HasDefaultValue("Student", "DF_Users_RoleCode");
        });

        modelBuilder.Entity<VAssessmentScore>(entity =>
        {
            entity.ToView("vAssessmentScores");
        });

        modelBuilder.Entity<VEnrollmentProgress>(entity =>
        {
            entity.ToView("vEnrollmentProgress");

            entity.Property(e => e.EnrollmentId).ValueGeneratedOnAdd();
        });

        modelBuilder.Entity<VSubmissionOutcome>(entity =>
        {
            entity.ToView("vSubmissionOutcomes");
        });

        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
}
