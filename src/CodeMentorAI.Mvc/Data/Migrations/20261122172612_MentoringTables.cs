using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class MentoringTables : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "MentorApplications",
                columns: table => new
                {
                    ApplicationId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    OwnerUserId = table.Column<int>(type: "int", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    LanguageName = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Bio = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Experience = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: false),
                    Topics = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    Outline = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: false),
                    PortfolioUrl = table.Column<string>(type: "nvarchar(700)", maxLength: 700, nullable: false),
                    Status = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false),
                    Feedback = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MentorApplications", x => x.ApplicationId);
                    table.CheckConstraint("CK_MentorApplications_Status", "[Status] IN ('Pending','Approved','Changes requested','Rejected')");
                    table.ForeignKey(
                        name: "FK_MentorApplications_Users_OwnerUserId",
                        column: x => x.OwnerUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "MentorSessions",
                columns: table => new
                {
                    SessionId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    OwnerUserId = table.Column<int>(type: "int", nullable: false),
                    MentorName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    LanguageName = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(1500)", maxLength: 1500, nullable: false),
                    Outcome = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    Requirements = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    Level = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false),
                    DurationMinutes = table.Column<int>(type: "int", nullable: false),
                    Price = table.Column<decimal>(type: "decimal(8,2)", precision: 8, scale: 2, nullable: false),
                    Status = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                    AdminHold = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MentorSessions", x => x.SessionId);
                    table.CheckConstraint("CK_MentorSessions_Duration", "[DurationMinutes] IN (30,45,60)");
                    table.CheckConstraint("CK_MentorSessions_Price", "[Price] >= 0 AND [Price] <= 250");
                    table.CheckConstraint("CK_MentorSessions_Status", "[Status] IN ('Draft','Published')");
                    table.ForeignKey(
                        name: "FK_MentorSessions_Users_OwnerUserId",
                        column: x => x.OwnerUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "MentorBookings",
                columns: table => new
                {
                    BookingId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    SessionId = table.Column<int>(type: "int", nullable: false),
                    SlotClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    StudentUserId = table.Column<int>(type: "int", nullable: false),
                    MentorUserId = table.Column<int>(type: "int", nullable: false),
                    StudentName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    MentorName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    StartAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    DurationMinutes = table.Column<int>(type: "int", nullable: false),
                    Price = table.Column<decimal>(type: "decimal(8,2)", precision: 8, scale: 2, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Status = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                    MeetingUrl = table.Column<string>(type: "nvarchar(700)", maxLength: 700, nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(520)", maxLength: 520, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MentorBookings", x => x.BookingId);
                    table.CheckConstraint("CK_MentorBookings_Parties", "[StudentUserId] <> [MentorUserId]");
                    table.CheckConstraint("CK_MentorBookings_Status", "[Status] IN ('Requested','Confirmed','Declined','Cancelled','Completed')");
                    table.ForeignKey(
                        name: "FK_MentorBookings_MentorSessions_SessionId",
                        column: x => x.SessionId,
                        principalTable: "MentorSessions",
                        principalColumn: "SessionId");
                    table.ForeignKey(
                        name: "FK_MentorBookings_Users_MentorUserId",
                        column: x => x.MentorUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_MentorBookings_Users_StudentUserId",
                        column: x => x.StudentUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "MentorSlots",
                columns: table => new
                {
                    SlotId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    SessionId = table.Column<int>(type: "int", nullable: false),
                    StartAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MentorSlots", x => x.SlotId);
                    table.ForeignKey(
                        name: "FK_MentorSlots_MentorSessions_SessionId",
                        column: x => x.SessionId,
                        principalTable: "MentorSessions",
                        principalColumn: "SessionId",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "MentorReviews",
                columns: table => new
                {
                    ReviewId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ClientId = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    BookingId = table.Column<int>(type: "int", nullable: false),
                    OwnerUserId = table.Column<int>(type: "int", nullable: false),
                    Rating = table.Column<int>(type: "int", nullable: false),
                    Comment = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MentorReviews", x => x.ReviewId);
                    table.CheckConstraint("CK_MentorReviews_Rating", "[Rating] BETWEEN 1 AND 5");
                    table.ForeignKey(
                        name: "FK_MentorReviews_MentorBookings_BookingId",
                        column: x => x.BookingId,
                        principalTable: "MentorBookings",
                        principalColumn: "BookingId");
                });

            migrationBuilder.CreateIndex(
                name: "IX_MentorApplications_ClientId",
                table: "MentorApplications",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MentorApplications_OwnerUserId",
                table: "MentorApplications",
                column: "OwnerUserId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MentorBookings_ClientId",
                table: "MentorBookings",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MentorBookings_MentorUserId",
                table: "MentorBookings",
                column: "MentorUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MentorBookings_SessionId",
                table: "MentorBookings",
                column: "SessionId");

            migrationBuilder.CreateIndex(
                name: "IX_MentorBookings_StudentUserId",
                table: "MentorBookings",
                column: "StudentUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MentorReviews_BookingId",
                table: "MentorReviews",
                column: "BookingId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MentorReviews_ClientId",
                table: "MentorReviews",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MentorSessions_ClientId",
                table: "MentorSessions",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MentorSessions_OwnerUserId",
                table: "MentorSessions",
                column: "OwnerUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MentorSlots_ClientId",
                table: "MentorSlots",
                column: "ClientId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MentorSlots_SessionId",
                table: "MentorSlots",
                column: "SessionId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MentorApplications");

            migrationBuilder.DropTable(
                name: "MentorReviews");

            migrationBuilder.DropTable(
                name: "MentorSlots");

            migrationBuilder.DropTable(
                name: "MentorBookings");

            migrationBuilder.DropTable(
                name: "MentorSessions");
        }
    }
}
