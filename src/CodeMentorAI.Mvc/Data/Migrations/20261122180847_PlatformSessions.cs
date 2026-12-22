using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class PlatformSessions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PlatformSchedules",
                columns: table => new
                {
                    ScheduleId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    DefaultRate = table.Column<decimal>(type: "decimal(8,2)", precision: 8, scale: 2, nullable: false),
                    MeetingPlatform = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    AvailabilityJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlatformSchedules", x => x.ScheduleId);
                });

            migrationBuilder.CreateTable(
                name: "PlatformSessions",
                columns: table => new
                {
                    SessionId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Subject = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Level = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    DurationMinutes = table.Column<int>(type: "int", nullable: false),
                    SessionType = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Price = table.Column<decimal>(type: "decimal(8,2)", precision: 8, scale: 2, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: false),
                    Status = table.Column<string>(type: "varchar(8)", unicode: false, maxLength: 8, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlatformSessions", x => x.SessionId);
                    table.CheckConstraint("CK_PlatformSessions_Duration", "[DurationMinutes] >= 1");
                    table.CheckConstraint("CK_PlatformSessions_Price", "[Price] >= 0");
                    table.CheckConstraint("CK_PlatformSessions_Status", "[Status] IN ('Active','Paused')");
                });

            migrationBuilder.CreateTable(
                name: "PlatformStudentNotes",
                columns: table => new
                {
                    NoteId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    StudentUserId = table.Column<int>(type: "int", nullable: false),
                    NoteDate = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                    Text = table.Column<string>(type: "nvarchar(3000)", maxLength: 3000, nullable: false),
                    AuthorUserId = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlatformStudentNotes", x => x.NoteId);
                    table.ForeignKey(
                        name: "FK_PlatformStudentNotes_Users_AuthorUserId",
                        column: x => x.AuthorUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_PlatformStudentNotes_Users_StudentUserId",
                        column: x => x.StudentUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "PlatformBookings",
                columns: table => new
                {
                    BookingId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    SessionId = table.Column<int>(type: "int", nullable: false),
                    StudentUserId = table.Column<int>(type: "int", nullable: false),
                    StudentName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    SessionTitle = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    RequestedDate = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                    RequestedTime = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    StartsAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    DurationMinutes = table.Column<int>(type: "int", nullable: false),
                    Price = table.Column<decimal>(type: "decimal(8,2)", precision: 8, scale: 2, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Status = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                    MeetingUrl = table.Column<string>(type: "nvarchar(700)", maxLength: 700, nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PlatformBookings", x => x.BookingId);
                    table.CheckConstraint("CK_PlatformBookings_Status", "[Status] IN ('Pending','Confirmed','Declined','Completed','Cancelled')");
                    table.ForeignKey(
                        name: "FK_PlatformBookings_PlatformSessions_SessionId",
                        column: x => x.SessionId,
                        principalTable: "PlatformSessions",
                        principalColumn: "SessionId");
                    table.ForeignKey(
                        name: "FK_PlatformBookings_Users_StudentUserId",
                        column: x => x.StudentUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateIndex(
                name: "IX_PlatformBookings_ClientId",
                table: "PlatformBookings",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PlatformBookings_SessionId",
                table: "PlatformBookings",
                column: "SessionId");

            migrationBuilder.CreateIndex(
                name: "IX_PlatformBookings_StudentUserId",
                table: "PlatformBookings",
                column: "StudentUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PlatformSessions_ClientId",
                table: "PlatformSessions",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PlatformStudentNotes_AuthorUserId",
                table: "PlatformStudentNotes",
                column: "AuthorUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PlatformStudentNotes_StudentUserId",
                table: "PlatformStudentNotes",
                column: "StudentUserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PlatformBookings");

            migrationBuilder.DropTable(
                name: "PlatformSchedules");

            migrationBuilder.DropTable(
                name: "PlatformStudentNotes");

            migrationBuilder.DropTable(
                name: "PlatformSessions");
        }
    }
}
