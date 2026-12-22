using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class AllowProblemSolvingGoal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // MISMATCH between the application and the reference schema: the onboarding goal "Solve problems" has no value in CK_StudentProfiles_2
            // (Foundations, Projects, Career). The application is the source of truth, so the allowed values are widened (nothing is guessed or remapped).
            migrationBuilder.Sql("ALTER TABLE dbo.[StudentProfiles] DROP CONSTRAINT [CK_StudentProfiles_2];");
            migrationBuilder.Sql("ALTER TABLE dbo.[StudentProfiles] ADD CONSTRAINT [CK_StudentProfiles_2] CHECK (LearningGoalCode IN ('Foundations','ProblemSolving','Projects','Career'));");

        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("ALTER TABLE dbo.[StudentProfiles] DROP CONSTRAINT [CK_StudentProfiles_2];");
            migrationBuilder.Sql("ALTER TABLE dbo.[StudentProfiles] ADD CONSTRAINT [CK_StudentProfiles_2] CHECK (LearningGoalCode IN ('Foundations','Projects','Career'));");

        }
    }
}
