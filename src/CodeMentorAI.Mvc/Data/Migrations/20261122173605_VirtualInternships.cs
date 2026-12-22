using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class VirtualInternships : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "VirtualInternships",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    ProjectId = table.Column<string>(type: "varchar(60)", unicode: false, maxLength: 60, nullable: false),
                    SubmissionUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    SubmissionNotes = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: true),
                    SubmissionSavedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true),
                    ShowInPortfolio = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VirtualInternships", x => x.UserId);
                    table.CheckConstraint("CK_VirtualInternships_Portfolio", "[ShowInPortfolio] = 0 OR [SubmissionUrl] IS NOT NULL");
                    table.ForeignKey(
                        name: "FK_VirtualInternships_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "VirtualInternshipTasks",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    TaskId = table.Column<string>(type: "varchar(30)", unicode: false, maxLength: 30, nullable: false),
                    State = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VirtualInternshipTasks", x => new { x.UserId, x.TaskId });
                    table.CheckConstraint("CK_VirtualInternshipTasks_State", "[State] IN ('To Do','In Progress','Done')");
                    table.ForeignKey(
                        name: "FK_VirtualInternshipTasks_VirtualInternships_UserId",
                        column: x => x.UserId,
                        principalTable: "VirtualInternships",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "VirtualInternshipTasks");

            migrationBuilder.DropTable(
                name: "VirtualInternships");
        }
    }
}
