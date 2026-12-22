using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class BusinessRules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // CHECK constraints, then views, functions, procedures and triggers, taken unchanged from the reference schema (database/schema.sql).
            CodeMentorAI.Mvc.Data.SqlScripts.Run(migrationBuilder, "01_checks.sql");
            CodeMentorAI.Mvc.Data.SqlScripts.Run(migrationBuilder, "02_programmability.sql");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
