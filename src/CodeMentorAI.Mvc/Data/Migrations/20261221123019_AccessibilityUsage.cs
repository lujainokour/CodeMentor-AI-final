using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class AccessibilityUsage : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AccessibilityUsageEvents",
                columns: table => new
                {
                    EventId = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false),
                    Detail = table.Column<string>(type: "varchar(60)", unicode: false, maxLength: 60, nullable: true),
                    Language = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: true),
                    AtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AccessibilityUsageEvents", x => x.EventId);
                    table.CheckConstraint("CK_AccessibilityUsageEvents_Kind", "[Kind] IN ('voice_call','camera_on','confused_hint','error_explained')");
                    table.ForeignKey(
                        name: "FK_AccessibilityUsageEvents_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AccessibilityUsageEvents_Kind_AtUtc",
                table: "AccessibilityUsageEvents",
                columns: new[] { "Kind", "AtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_AccessibilityUsageEvents_UserId",
                table: "AccessibilityUsageEvents",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AccessibilityUsageEvents");
        }
    }
}
