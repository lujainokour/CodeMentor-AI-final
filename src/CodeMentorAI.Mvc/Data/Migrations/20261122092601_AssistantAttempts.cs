using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class AssistantAttempts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AssistantAttempts",
                columns: table => new
                {
                    AttemptId = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Source = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                    Exercise = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Language = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    Skill = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    Score = table.Column<int>(type: "int", nullable: false),
                    Max = table.Column<int>(type: "int", nullable: false),
                    AttemptKey = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AssistantAttempts", x => x.AttemptId);
                    table.CheckConstraint("CK_AssistantAttempts_Score", "[Score] >= 0 AND [Max] >= 1 AND [Score] <= [Max]");
                    table.CheckConstraint("CK_AssistantAttempts_Source", "[Source] IN ('practice','formative','browser')");
                    table.ForeignKey(
                        name: "FK_AssistantAttempts_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AssistantAttempts_Source_Exercise",
                table: "AssistantAttempts",
                columns: new[] { "Source", "Exercise" });

            migrationBuilder.CreateIndex(
                name: "IX_AssistantAttempts_UserId_AttemptKey",
                table: "AssistantAttempts",
                columns: new[] { "UserId", "AttemptKey" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AssistantAttempts_UserId_CreatedAtUtc",
                table: "AssistantAttempts",
                columns: new[] { "UserId", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AssistantAttempts");
        }
    }
}
