using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class CompanyPortal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "CompanyProfiles",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Industry = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Phone = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Location = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Website = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    Size = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    About = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: false),
                    TechStackJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    HiringStatus = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    FoundedYear = table.Column<int>(type: "int", nullable: true),
                    TalentViews = table.Column<int>(type: "int", nullable: false),
                    Verification = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    VerificationNotes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CompanyProfiles", x => x.UserId);
                    table.CheckConstraint("CK_CompanyProfiles_Verification", "[Verification] IN ('Unverified','Under review','Verified','Suspended')");
                    table.ForeignKey(
                        name: "FK_CompanyProfiles_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "CompanyOpportunities",
                columns: table => new
                {
                    OpportunityId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    CompanyUserId = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    OpportunityType = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Department = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Location = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Duration = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Stipend = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    SkillsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Description = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    PostedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CompanyOpportunities", x => x.OpportunityId);
                    table.ForeignKey(
                        name: "FK_CompanyOpportunities_CompanyProfiles_CompanyUserId",
                        column: x => x.CompanyUserId,
                        principalTable: "CompanyProfiles",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "CompanyThreads",
                columns: table => new
                {
                    ThreadId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    CompanyUserId = table.Column<int>(type: "int", nullable: false),
                    StudentUserId = table.Column<int>(type: "int", nullable: false),
                    StudentName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    LastUpdatedUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CompanyThreads", x => x.ThreadId);
                    table.ForeignKey(
                        name: "FK_CompanyThreads_CompanyProfiles_CompanyUserId",
                        column: x => x.CompanyUserId,
                        principalTable: "CompanyProfiles",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_CompanyThreads_Users_StudentUserId",
                        column: x => x.StudentUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "CompanyApplications",
                columns: table => new
                {
                    ApplicationId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    OpportunityId = table.Column<int>(type: "int", nullable: true),
                    OpportunityClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    OpportunityTitle = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    OpportunityDescription = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    CompanyUserId = table.Column<int>(type: "int", nullable: false),
                    StudentUserId = table.Column<int>(type: "int", nullable: false),
                    StudentName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    CoverNote = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    InterviewDate = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    MeetingLink = table.Column<string>(type: "nvarchar(700)", maxLength: 700, nullable: true),
                    PlanState = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    BuildState = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    TestState = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    DeliverState = table.Column<string>(type: "nvarchar(12)", maxLength: 12, nullable: false),
                    SubmissionUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    SubmissionNotes = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: true),
                    SubmittedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true),
                    ReviewStatus = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    ReviewedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true),
                    AppliedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CompanyApplications", x => x.ApplicationId);
                    table.CheckConstraint("CK_CompanyApplications_Review", "[ReviewStatus] IS NULL OR [ReviewStatus] IN ('Completed','Changes requested')");
                    table.CheckConstraint("CK_CompanyApplications_Status", "[Status] IN ('Under Review','Interview Scheduled','Accepted','Declined')");
                    table.ForeignKey(
                        name: "FK_CompanyApplications_CompanyOpportunities_OpportunityId",
                        column: x => x.OpportunityId,
                        principalTable: "CompanyOpportunities",
                        principalColumn: "OpportunityId",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_CompanyApplications_CompanyProfiles_CompanyUserId",
                        column: x => x.CompanyUserId,
                        principalTable: "CompanyProfiles",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_CompanyApplications_Users_StudentUserId",
                        column: x => x.StudentUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "CompanyMessages",
                columns: table => new
                {
                    MessageId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ThreadId = table.Column<int>(type: "int", nullable: false),
                    Sender = table.Column<string>(type: "varchar(8)", unicode: false, maxLength: 8, nullable: false),
                    Text = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: false),
                    TimeUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CompanyMessages", x => x.MessageId);
                    table.CheckConstraint("CK_CompanyMessages_Sender", "[Sender] IN ('company','student')");
                    table.ForeignKey(
                        name: "FK_CompanyMessages_CompanyThreads_ThreadId",
                        column: x => x.ThreadId,
                        principalTable: "CompanyThreads",
                        principalColumn: "ThreadId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CompanyApplications_ClientId",
                table: "CompanyApplications",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CompanyApplications_CompanyUserId",
                table: "CompanyApplications",
                column: "CompanyUserId");

            migrationBuilder.CreateIndex(
                name: "IX_CompanyApplications_OpportunityId",
                table: "CompanyApplications",
                column: "OpportunityId");

            migrationBuilder.CreateIndex(
                name: "IX_CompanyApplications_StudentUserId",
                table: "CompanyApplications",
                column: "StudentUserId");

            migrationBuilder.CreateIndex(
                name: "IX_CompanyApplications_StudentUserId_OpportunityClientId",
                table: "CompanyApplications",
                columns: new[] { "StudentUserId", "OpportunityClientId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CompanyMessages_ThreadId",
                table: "CompanyMessages",
                column: "ThreadId");

            migrationBuilder.CreateIndex(
                name: "IX_CompanyOpportunities_ClientId",
                table: "CompanyOpportunities",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CompanyOpportunities_CompanyUserId",
                table: "CompanyOpportunities",
                column: "CompanyUserId");

            migrationBuilder.CreateIndex(
                name: "IX_CompanyThreads_ClientId",
                table: "CompanyThreads",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CompanyThreads_CompanyUserId_StudentUserId",
                table: "CompanyThreads",
                columns: new[] { "CompanyUserId", "StudentUserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CompanyThreads_StudentUserId",
                table: "CompanyThreads",
                column: "StudentUserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CompanyApplications");

            migrationBuilder.DropTable(
                name: "CompanyMessages");

            migrationBuilder.DropTable(
                name: "CompanyOpportunities");

            migrationBuilder.DropTable(
                name: "CompanyThreads");

            migrationBuilder.DropTable(
                name: "CompanyProfiles");
        }
    }
}
