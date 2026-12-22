using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class AccessibleLearningPreferences : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AccessibilityPreferences",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    LearningMode = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false),
                    InteractionLanguage = table.Column<string>(type: "varchar(2)", unicode: false, maxLength: 2, nullable: false),
                    NarrationEnabled = table.Column<bool>(type: "bit", nullable: false),
                    SpeechRate = table.Column<double>(type: "float", nullable: false),
                    SymbolVerbosity = table.Column<string>(type: "varchar(8)", unicode: false, maxLength: 8, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AccessibilityPreferences", x => x.UserId);
                    table.CheckConstraint("CK_AccessibilityPreferences_Language", "[InteractionLanguage] IN ('en','ar')");
                    table.CheckConstraint("CK_AccessibilityPreferences_Mode", "[LearningMode] IN ('standard','accessible')");
                    table.CheckConstraint("CK_AccessibilityPreferences_Rate", "[SpeechRate] >= 0.5 AND [SpeechRate] <= 2");
                    table.CheckConstraint("CK_AccessibilityPreferences_Revision", "[Revision] >= 1");
                    table.CheckConstraint("CK_AccessibilityPreferences_Symbols", "[SymbolVerbosity] IN ('brief','detailed')");
                    table.ForeignKey(
                        name: "FK_AccessibilityPreferences_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AccessibilityPreferences");
        }
    }
}
