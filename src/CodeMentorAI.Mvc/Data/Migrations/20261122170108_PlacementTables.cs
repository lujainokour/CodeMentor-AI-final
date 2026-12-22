using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class PlacementTables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PlacementAttemptRefs",
                columns: table => new
                {
                    ClientAttemptId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    AttemptId = table.Column<int>(type: "int", nullable: false),
                    BankVersion = table.Column<short>(type: "smallint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlacementAttemptRefs", x => x.ClientAttemptId);
                    table.ForeignKey(
                        name: "FK_PlacementAttemptRefs_AssessmentAttempts_AttemptId",
                        column: x => x.AttemptId,
                        principalTable: "AssessmentAttempts",
                        principalColumn: "AttemptId");
                    table.ForeignKey(
                        name: "FK_PlacementAttemptRefs_StudentProfiles_UserId",
                        column: x => x.UserId,
                        principalTable: "StudentProfiles",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "PlacementChoices",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    CourseId = table.Column<int>(type: "int", nullable: false),
                    StartLevel = table.Column<int>(type: "int", nullable: false),
                    Mode = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false),
                    ClientAttemptId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    RuleVersion = table.Column<short>(type: "smallint", nullable: false),
                    BankVersion = table.Column<short>(type: "smallint", nullable: false),
                    SelectedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlacementChoices", x => new { x.UserId, x.CourseId });
                    table.CheckConstraint("CK_PlacementChoices_Mode", "[Mode] IN ('recommended','override')");
                    table.CheckConstraint("CK_PlacementChoices_Start", "[StartLevel] >= 1");
                    table.ForeignKey(
                        name: "FK_PlacementChoices_Courses_CourseId",
                        column: x => x.CourseId,
                        principalTable: "Courses",
                        principalColumn: "CourseId");
                    table.ForeignKey(
                        name: "FK_PlacementChoices_StudentProfiles_UserId",
                        column: x => x.UserId,
                        principalTable: "StudentProfiles",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateIndex(
                name: "IX_PlacementAttemptRefs_AttemptId",
                table: "PlacementAttemptRefs",
                column: "AttemptId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PlacementAttemptRefs_UserId",
                table: "PlacementAttemptRefs",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_PlacementChoices_CourseId",
                table: "PlacementChoices",
                column: "CourseId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PlacementAttemptRefs");

            migrationBuilder.DropTable(
                name: "PlacementChoices");
        }
    }
}
