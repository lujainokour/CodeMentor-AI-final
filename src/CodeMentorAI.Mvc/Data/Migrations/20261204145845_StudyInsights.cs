using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class StudyInsights : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "StudentInsights",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    ComputedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    ModelVersion = table.Column<string>(type: "varchar(40)", unicode: false, maxLength: 40, nullable: false),
                    RiskProbability = table.Column<decimal>(type: "decimal(5,4)", precision: 5, scale: 4, nullable: false),
                    AtRisk = table.Column<bool>(type: "bit", nullable: false),
                    Level = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false),
                    OverallMastery = table.Column<byte>(type: "tinyint", nullable: true),
                    FeaturesJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    MasteryJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ReasonsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    AiSummary = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    AiSummaryAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StudentInsights", x => x.UserId);
                    table.CheckConstraint("CK_StudentInsights_Level", "[Level] IN ('New','Beginner','Developing','Proficient','Advanced')");
                    table.CheckConstraint("CK_StudentInsights_Mastery", "[OverallMastery] IS NULL OR [OverallMastery] <= 100");
                    table.CheckConstraint("CK_StudentInsights_Risk", "[RiskProbability] >= 0 AND [RiskProbability] <= 1");
                    table.ForeignKey(
                        name: "FK_StudentInsights_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "StudyActivity",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    DayUtc = table.Column<DateOnly>(type: "date", nullable: false),
                    ActiveSeconds = table.Column<int>(type: "int", nullable: false),
                    Beats = table.Column<int>(type: "int", nullable: false),
                    LastBeatAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    PagesJson = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StudyActivity", x => new { x.UserId, x.DayUtc });
                    table.CheckConstraint("CK_StudyActivity_Beats", "[Beats] >= 0");
                    table.CheckConstraint("CK_StudyActivity_Seconds", "[ActiveSeconds] >= 0 AND [ActiveSeconds] <= 86400");
                    table.ForeignKey(
                        name: "FK_StudyActivity_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "StudyPlans",
                columns: table => new
                {
                    PlanId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    StartDayUtc = table.Column<DateOnly>(type: "date", nullable: false),
                    MinutesPerDay = table.Column<short>(type: "smallint", nullable: false),
                    MinutesSource = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                    PlanJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CoachNote = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: true),
                    DoneMask = table.Column<short>(type: "smallint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StudyPlans", x => x.PlanId);
                    table.CheckConstraint("CK_StudyPlans_Done", "[DoneMask] BETWEEN 0 AND 127");
                    table.CheckConstraint("CK_StudyPlans_Minutes", "[MinutesPerDay] BETWEEN 10 AND 240");
                    table.CheckConstraint("CK_StudyPlans_Source", "[MinutesSource] IN ('chosen','average','default')");
                    table.ForeignKey(
                        name: "FK_StudyPlans_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_StudentInsights_AtRisk_Level",
                table: "StudentInsights",
                columns: new[] { "AtRisk", "Level" });

            migrationBuilder.CreateIndex(
                name: "IX_StudyPlans_UserId_CreatedAtUtc",
                table: "StudyPlans",
                columns: new[] { "UserId", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "StudentInsights");

            migrationBuilder.DropTable(
                name: "StudyActivity");

            migrationBuilder.DropTable(
                name: "StudyPlans");
        }
    }
}
