using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CodeMentorAI.Mvc.Data.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Languages",
                columns: table => new
                {
                    LanguageId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Slug = table.Column<string>(type: "varchar(40)", unicode: false, maxLength: 40, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(600)", maxLength: 600, nullable: false),
                    ContentReadinessCode = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "ComingSoon")
                        .Annotation("Relational:DefaultConstraintName", "DF_Languages_ContentReadinessCode")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Languages", x => x.LanguageId);
                });

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Email = table.Column<string>(type: "nvarchar(254)", maxLength: 254, nullable: false),
                    FullName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    ReportedAge = table.Column<byte>(type: "tinyint", nullable: true),
                    AgeRecordedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true),
                    RoleCode = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false, defaultValue: "Student")
                        .Annotation("Relational:DefaultConstraintName", "DF_Users_RoleCode"),
                    AccountStatus = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "Enabled")
                        .Annotation("Relational:DefaultConstraintName", "DF_Users_AccountStatus"),
                    ExternalAuthSubject = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false, defaultValueSql: "(sysutcdatetime())")
                        .Annotation("Relational:DefaultConstraintName", "DF_Users_CreatedAtUtc")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.UserId);
                });

            migrationBuilder.CreateTable(
                name: "Topics",
                columns: table => new
                {
                    TopicId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    LanguageId = table.Column<int>(type: "int", nullable: false),
                    ParentTopicId = table.Column<int>(type: "int", nullable: true),
                    Code = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Topics", x => x.TopicId);
                    table.ForeignKey(
                        name: "FK_Topics_1_Languages_LanguageId",
                        column: x => x.LanguageId,
                        principalTable: "Languages",
                        principalColumn: "LanguageId");
                    table.ForeignKey(
                        name: "FK_Topics_2_Topics_ParentTopicId",
                        column: x => x.ParentTopicId,
                        principalTable: "Topics",
                        principalColumn: "TopicId");
                });

            migrationBuilder.CreateTable(
                name: "Courses",
                columns: table => new
                {
                    CourseId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    LanguageId = table.Column<int>(type: "int", nullable: false),
                    Slug = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    PublicationStatus = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "Draft")
                        .Annotation("Relational:DefaultConstraintName", "DF_Courses_PublicationStatus"),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false, defaultValueSql: "(sysutcdatetime())")
                        .Annotation("Relational:DefaultConstraintName", "DF_Courses_CreatedAtUtc"),
                    ContentVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Courses", x => x.CourseId);
                    table.ForeignKey(
                        name: "FK_Courses_1_Languages_LanguageId",
                        column: x => x.LanguageId,
                        principalTable: "Languages",
                        principalColumn: "LanguageId");
                    table.ForeignKey(
                        name: "FK_Courses_2_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "StudentProfiles",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false),
                    PreferredLanguageId = table.Column<int>(type: "int", nullable: false),
                    ExperienceCode = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false),
                    LearningGoalCode = table.Column<string>(type: "varchar(30)", unicode: false, maxLength: 30, nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false, defaultValueSql: "(sysutcdatetime())")
                        .Annotation("Relational:DefaultConstraintName", "DF_StudentProfiles_UpdatedAtUtc")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StudentProfiles", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_StudentProfiles_1_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_StudentProfiles_2_Languages_PreferredLanguageId",
                        column: x => x.PreferredLanguageId,
                        principalTable: "Languages",
                        principalColumn: "LanguageId");
                });

            migrationBuilder.CreateTable(
                name: "Levels",
                columns: table => new
                {
                    LevelId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    CourseId = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SortOrder = table.Column<short>(type: "smallint", nullable: false),
                    PublicationStatus = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "Draft")
                        .Annotation("Relational:DefaultConstraintName", "DF_Levels_PublicationStatus"),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false, defaultValueSql: "(sysutcdatetime())")
                        .Annotation("Relational:DefaultConstraintName", "DF_Levels_CreatedAtUtc")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Levels", x => x.LevelId);
                    table.ForeignKey(
                        name: "FK_Levels_1_Courses_CourseId",
                        column: x => x.CourseId,
                        principalTable: "Courses",
                        principalColumn: "CourseId");
                });

            migrationBuilder.CreateTable(
                name: "Enrollments",
                columns: table => new
                {
                    EnrollmentId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    StudentId = table.Column<int>(type: "int", nullable: false),
                    CourseId = table.Column<int>(type: "int", nullable: false),
                    EnrolledAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false, defaultValueSql: "(sysutcdatetime())")
                        .Annotation("Relational:DefaultConstraintName", "DF_Enrollments_EnrolledAtUtc"),
                    ParticipationStatus = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "Active")
                        .Annotation("Relational:DefaultConstraintName", "DF_Enrollments_ParticipationStatus"),
                    EvidenceOrigin = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false, defaultValue: "server")
                        .Annotation("Relational:DefaultConstraintName", "DF_Enrollments_EvidenceOrigin")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Enrollments", x => x.EnrollmentId);
                    table.ForeignKey(
                        name: "FK_Enrollments_1_StudentProfiles_StudentId",
                        column: x => x.StudentId,
                        principalTable: "StudentProfiles",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_Enrollments_2_Courses_CourseId",
                        column: x => x.CourseId,
                        principalTable: "Courses",
                        principalColumn: "CourseId");
                });

            migrationBuilder.CreateTable(
                name: "CodingTasks",
                columns: table => new
                {
                    TaskId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    LevelId = table.Column<int>(type: "int", nullable: false),
                    TaskCode = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    VersionNo = table.Column<short>(type: "smallint", nullable: false),
                    TaskKind = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    RequirementsText = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    StarterCode = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SampleInput = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SampleOutput = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ReferenceSolution = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SolutionExplanation = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    VerificationCode = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    SortOrder = table.Column<short>(type: "smallint", nullable: false),
                    PublicationStatus = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "Draft")
                        .Annotation("Relational:DefaultConstraintName", "DF_CodingTasks_PublicationStatus")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CodingTasks", x => x.TaskId);
                    table.ForeignKey(
                        name: "FK_CodingTasks_1_Levels_LevelId",
                        column: x => x.LevelId,
                        principalTable: "Levels",
                        principalColumn: "LevelId");
                });

            migrationBuilder.CreateTable(
                name: "Lessons",
                columns: table => new
                {
                    LessonId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    LevelId = table.Column<int>(type: "int", nullable: false),
                    TopicId = table.Column<int>(type: "int", nullable: false),
                    Slug = table.Column<string>(type: "varchar(80)", unicode: false, maxLength: 80, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Summary = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ExampleCode = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    PreparedOutput = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    EstimatedMinutes = table.Column<short>(type: "smallint", nullable: false),
                    SortOrder = table.Column<short>(type: "smallint", nullable: false),
                    PublicationStatus = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "Draft")
                        .Annotation("Relational:DefaultConstraintName", "DF_Lessons_PublicationStatus"),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false, defaultValueSql: "(sysutcdatetime())")
                        .Annotation("Relational:DefaultConstraintName", "DF_Lessons_UpdatedAtUtc")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Lessons", x => x.LessonId);
                    table.ForeignKey(
                        name: "FK_Lessons_1_Levels_LevelId",
                        column: x => x.LevelId,
                        principalTable: "Levels",
                        principalColumn: "LevelId");
                    table.ForeignKey(
                        name: "FK_Lessons_2_Topics_TopicId",
                        column: x => x.TopicId,
                        principalTable: "Topics",
                        principalColumn: "TopicId");
                });

            migrationBuilder.CreateTable(
                name: "LevelObjectives",
                columns: table => new
                {
                    LevelId = table.Column<int>(type: "int", nullable: false),
                    ObjectiveNo = table.Column<short>(type: "smallint", nullable: false),
                    ObjectiveText = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LevelObjectives", x => new { x.LevelId, x.ObjectiveNo });
                    table.ForeignKey(
                        name: "FK_LevelObjectives_1_Levels_LevelId",
                        column: x => x.LevelId,
                        principalTable: "Levels",
                        principalColumn: "LevelId");
                });

            migrationBuilder.CreateTable(
                name: "CodeSubmissions",
                columns: table => new
                {
                    SubmissionId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EnrollmentId = table.Column<int>(type: "int", nullable: false),
                    TaskId = table.Column<int>(type: "int", nullable: false),
                    CodeText = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SubmittedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true, defaultValueSql: "(sysutcdatetime())")
                        .Annotation("Relational:DefaultConstraintName", "DF_CodeSubmissions_SubmittedAtUtc"),
                    EvaluationStatus = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "Pending")
                        .Annotation("Relational:DefaultConstraintName", "DF_CodeSubmissions_EvaluationStatus"),
                    FinishedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true),
                    EvaluationError = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    ExecutionEnvironment = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    RuntimeVersion = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    EvaluatorVersion = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    EvidenceOrigin = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false, defaultValue: "server")
                        .Annotation("Relational:DefaultConstraintName", "DF_CodeSubmissions_EvidenceOrigin"),
                    ImportedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CodeSubmissions", x => x.SubmissionId);
                    table.UniqueConstraint("AK_CodeSubmissions_SubmissionId_TaskId", x => new { x.SubmissionId, x.TaskId });
                    table.ForeignKey(
                        name: "FK_CodeSubmissions_1_Enrollments_EnrollmentId",
                        column: x => x.EnrollmentId,
                        principalTable: "Enrollments",
                        principalColumn: "EnrollmentId");
                    table.ForeignKey(
                        name: "FK_CodeSubmissions_2_CodingTasks_TaskId",
                        column: x => x.TaskId,
                        principalTable: "CodingTasks",
                        principalColumn: "TaskId");
                });

            migrationBuilder.CreateTable(
                name: "CodingTaskTopics",
                columns: table => new
                {
                    TaskId = table.Column<int>(type: "int", nullable: false),
                    TopicId = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CodingTaskTopics", x => new { x.TaskId, x.TopicId });
                    table.ForeignKey(
                        name: "FK_CodingTaskTopics_1_CodingTasks_TaskId",
                        column: x => x.TaskId,
                        principalTable: "CodingTasks",
                        principalColumn: "TaskId");
                    table.ForeignKey(
                        name: "FK_CodingTaskTopics_2_Topics_TopicId",
                        column: x => x.TopicId,
                        principalTable: "Topics",
                        principalColumn: "TopicId");
                });

            migrationBuilder.CreateTable(
                name: "TaskHints",
                columns: table => new
                {
                    TaskId = table.Column<int>(type: "int", nullable: false),
                    HintNo = table.Column<short>(type: "smallint", nullable: false),
                    HintText = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TaskHints", x => new { x.TaskId, x.HintNo });
                    table.ForeignKey(
                        name: "FK_TaskHints_1_CodingTasks_TaskId",
                        column: x => x.TaskId,
                        principalTable: "CodingTasks",
                        principalColumn: "TaskId");
                });

            migrationBuilder.CreateTable(
                name: "TaskTestCases",
                columns: table => new
                {
                    TestCaseId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    TaskId = table.Column<int>(type: "int", nullable: false),
                    CaseNo = table.Column<short>(type: "smallint", nullable: false),
                    InputText = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ExpectedOutput = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    IsPublic = table.Column<bool>(type: "bit", nullable: false, defaultValue: true)
                        .Annotation("Relational:DefaultConstraintName", "DF_TaskTestCases_IsPublic")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TaskTestCases", x => x.TestCaseId);
                    table.UniqueConstraint("AK_TaskTestCases_TaskId_TestCaseId", x => new { x.TaskId, x.TestCaseId });
                    table.ForeignKey(
                        name: "FK_TaskTestCases_1_CodingTasks_TaskId",
                        column: x => x.TaskId,
                        principalTable: "CodingTasks",
                        principalColumn: "TaskId");
                });

            migrationBuilder.CreateTable(
                name: "TaskWorkspaceState",
                columns: table => new
                {
                    EnrollmentId = table.Column<int>(type: "int", nullable: false),
                    TaskId = table.Column<int>(type: "int", nullable: false),
                    DraftCode = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    DraftInput = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    DraftUpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true),
                    HintsRevealedCount = table.Column<short>(type: "smallint", nullable: false),
                    HasAttempted = table.Column<bool>(type: "bit", nullable: false),
                    SolutionViewed = table.Column<bool>(type: "bit", nullable: false),
                    StateUpdatedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: false, defaultValueSql: "(sysutcdatetime())")
                        .Annotation("Relational:DefaultConstraintName", "DF_TaskWorkspaceState_StateUpdatedAtUtc")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TaskWorkspaceState", x => new { x.EnrollmentId, x.TaskId });
                    table.ForeignKey(
                        name: "FK_TaskWorkspaceState_1_Enrollments_EnrollmentId",
                        column: x => x.EnrollmentId,
                        principalTable: "Enrollments",
                        principalColumn: "EnrollmentId");
                    table.ForeignKey(
                        name: "FK_TaskWorkspaceState_2_CodingTasks_TaskId",
                        column: x => x.TaskId,
                        principalTable: "CodingTasks",
                        principalColumn: "TaskId");
                });

            migrationBuilder.CreateTable(
                name: "Assessments",
                columns: table => new
                {
                    AssessmentId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    LogicalCode = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                    VersionNo = table.Column<short>(type: "smallint", nullable: false),
                    Kind = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false),
                    ScopeCourseId = table.Column<int>(type: "int", nullable: true),
                    ScopeLevelId = table.Column<int>(type: "int", nullable: true),
                    ScopeLessonId = table.Column<int>(type: "int", nullable: true),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    PassPercent = table.Column<decimal>(type: "decimal(5,2)", nullable: true),
                    PublicationStatus = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "Draft")
                        .Annotation("Relational:DefaultConstraintName", "DF_Assessments_PublicationStatus")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Assessments", x => x.AssessmentId);
                    table.ForeignKey(
                        name: "FK_Assessments_1_Courses_ScopeCourseId",
                        column: x => x.ScopeCourseId,
                        principalTable: "Courses",
                        principalColumn: "CourseId");
                    table.ForeignKey(
                        name: "FK_Assessments_2_Levels_ScopeLevelId",
                        column: x => x.ScopeLevelId,
                        principalTable: "Levels",
                        principalColumn: "LevelId");
                    table.ForeignKey(
                        name: "FK_Assessments_3_Lessons_ScopeLessonId",
                        column: x => x.ScopeLessonId,
                        principalTable: "Lessons",
                        principalColumn: "LessonId");
                });

            migrationBuilder.CreateTable(
                name: "LessonCompletions",
                columns: table => new
                {
                    EnrollmentId = table.Column<int>(type: "int", nullable: false),
                    LessonId = table.Column<int>(type: "int", nullable: false),
                    CompletedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true),
                    CompletionMethod = table.Column<string>(type: "varchar(16)", unicode: false, maxLength: 16, nullable: false),
                    EvidenceOrigin = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false, defaultValue: "server")
                        .Annotation("Relational:DefaultConstraintName", "DF_LessonCompletions_EvidenceOrigin"),
                    ImportedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LessonCompletions", x => new { x.EnrollmentId, x.LessonId });
                    table.ForeignKey(
                        name: "FK_LessonCompletions_1_Enrollments_EnrollmentId",
                        column: x => x.EnrollmentId,
                        principalTable: "Enrollments",
                        principalColumn: "EnrollmentId");
                    table.ForeignKey(
                        name: "FK_LessonCompletions_2_Lessons_LessonId",
                        column: x => x.LessonId,
                        principalTable: "Lessons",
                        principalColumn: "LessonId");
                });

            migrationBuilder.CreateTable(
                name: "LessonResources",
                columns: table => new
                {
                    ResourceId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    LessonId = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Url = table.Column<string>(type: "nvarchar(2048)", maxLength: 2048, nullable: false),
                    ResourceType = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false),
                    ResourceLanguage = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    SortOrder = table.Column<short>(type: "smallint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LessonResources", x => x.ResourceId);
                    table.ForeignKey(
                        name: "FK_LessonResources_1_Lessons_LessonId",
                        column: x => x.LessonId,
                        principalTable: "Lessons",
                        principalColumn: "LessonId");
                });

            migrationBuilder.CreateTable(
                name: "SubmissionTestResults",
                columns: table => new
                {
                    SubmissionId = table.Column<int>(type: "int", nullable: false),
                    TestCaseId = table.Column<int>(type: "int", nullable: false),
                    TaskId = table.Column<int>(type: "int", nullable: false),
                    Passed = table.Column<bool>(type: "bit", nullable: false),
                    ActualOutput = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ErrorText = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    RuntimeMs = table.Column<int>(type: "int", nullable: true),
                    ExecutionStatus = table.Column<string>(type: "varchar(16)", unicode: false, maxLength: 16, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SubmissionTestResults", x => new { x.SubmissionId, x.TestCaseId });
                    table.ForeignKey(
                        name: "FK_SubmissionTestResults_1_Result_SubmissionVersion",
                        columns: x => new { x.SubmissionId, x.TaskId },
                        principalTable: "CodeSubmissions",
                        principalColumns: new[] { "SubmissionId", "TaskId" });
                    table.ForeignKey(
                        name: "FK_SubmissionTestResults_2_Result_TestVersion",
                        columns: x => new { x.TaskId, x.TestCaseId },
                        principalTable: "TaskTestCases",
                        principalColumns: new[] { "TaskId", "TestCaseId" });
                });

            migrationBuilder.CreateTable(
                name: "AssessmentAttempts",
                columns: table => new
                {
                    AttemptId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    AssessmentId = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "varchar(12)", unicode: false, maxLength: 12, nullable: false, defaultValue: "InProgress")
                        .Annotation("Relational:DefaultConstraintName", "DF_AssessmentAttempts_Status"),
                    CurrentQuestionNo = table.Column<short>(type: "smallint", nullable: true),
                    StartedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true, defaultValueSql: "(sysutcdatetime())")
                        .Annotation("Relational:DefaultConstraintName", "DF_AssessmentAttempts_StartedAtUtc"),
                    SubmittedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true),
                    EvidenceOrigin = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false, defaultValue: "server")
                        .Annotation("Relational:DefaultConstraintName", "DF_AssessmentAttempts_EvidenceOrigin"),
                    ImportedAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AssessmentAttempts", x => x.AttemptId);
                    table.UniqueConstraint("AK_AssessmentAttempts_AttemptId_AssessmentId", x => new { x.AttemptId, x.AssessmentId });
                    table.ForeignKey(
                        name: "FK_AssessmentAttempts_1_StudentProfiles_UserId",
                        column: x => x.UserId,
                        principalTable: "StudentProfiles",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_AssessmentAttempts_2_Assessments_AssessmentId",
                        column: x => x.AssessmentId,
                        principalTable: "Assessments",
                        principalColumn: "AssessmentId");
                });

            migrationBuilder.CreateTable(
                name: "Questions",
                columns: table => new
                {
                    QuestionId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    AssessmentId = table.Column<int>(type: "int", nullable: false),
                    TopicId = table.Column<int>(type: "int", nullable: false),
                    Prompt = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CodeSnippet = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Explanation = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    SortOrder = table.Column<short>(type: "smallint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Questions", x => x.QuestionId);
                    table.UniqueConstraint("AK_Questions_AssessmentId_QuestionId", x => new { x.AssessmentId, x.QuestionId });
                    table.ForeignKey(
                        name: "FK_Questions_1_Assessments_AssessmentId",
                        column: x => x.AssessmentId,
                        principalTable: "Assessments",
                        principalColumn: "AssessmentId");
                    table.ForeignKey(
                        name: "FK_Questions_2_Topics_TopicId",
                        column: x => x.TopicId,
                        principalTable: "Topics",
                        principalColumn: "TopicId");
                });

            migrationBuilder.CreateTable(
                name: "QuestionOptions",
                columns: table => new
                {
                    OptionId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    QuestionId = table.Column<int>(type: "int", nullable: false),
                    OptionText = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    IsCorrect = table.Column<bool>(type: "bit", nullable: false),
                    SortOrder = table.Column<short>(type: "smallint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_QuestionOptions", x => x.OptionId);
                    table.UniqueConstraint("AK_QuestionOptions_QuestionId_OptionId", x => new { x.QuestionId, x.OptionId });
                    table.ForeignKey(
                        name: "FK_QuestionOptions_1_Questions_QuestionId",
                        column: x => x.QuestionId,
                        principalTable: "Questions",
                        principalColumn: "QuestionId");
                });

            migrationBuilder.CreateTable(
                name: "AttemptAnswers",
                columns: table => new
                {
                    AttemptId = table.Column<int>(type: "int", nullable: false),
                    QuestionId = table.Column<int>(type: "int", nullable: false),
                    AssessmentId = table.Column<int>(type: "int", nullable: false),
                    OptionId = table.Column<int>(type: "int", nullable: true),
                    ResponseKind = table.Column<string>(type: "varchar(8)", unicode: false, maxLength: 8, nullable: false),
                    AnsweredAtUtc = table.Column<DateTime>(type: "datetime2(3)", precision: 3, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AttemptAnswers", x => new { x.AttemptId, x.QuestionId });
                    table.ForeignKey(
                        name: "FK_AttemptAnswers_1_Answer_AttemptVersion",
                        columns: x => new { x.AttemptId, x.AssessmentId },
                        principalTable: "AssessmentAttempts",
                        principalColumns: new[] { "AttemptId", "AssessmentId" });
                    table.ForeignKey(
                        name: "FK_AttemptAnswers_2_Answer_QuestionVersion",
                        columns: x => new { x.AssessmentId, x.QuestionId },
                        principalTable: "Questions",
                        principalColumns: new[] { "AssessmentId", "QuestionId" });
                    table.ForeignKey(
                        name: "FK_AttemptAnswers_3_Answer_QuestionOption",
                        columns: x => new { x.QuestionId, x.OptionId },
                        principalTable: "QuestionOptions",
                        principalColumns: new[] { "QuestionId", "OptionId" });
                });

            migrationBuilder.CreateIndex(
                name: "IX_AssessmentAttempts_AssessmentId",
                table: "AssessmentAttempts",
                column: "AssessmentId");

            migrationBuilder.CreateIndex(
                name: "IX_AssessmentAttempts_UserId",
                table: "AssessmentAttempts",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "UQ_AssessmentAttempts_1",
                table: "AssessmentAttempts",
                columns: new[] { "AttemptId", "AssessmentId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Assessments_ScopeCourseId",
                table: "Assessments",
                column: "ScopeCourseId");

            migrationBuilder.CreateIndex(
                name: "IX_Assessments_ScopeLessonId",
                table: "Assessments",
                column: "ScopeLessonId");

            migrationBuilder.CreateIndex(
                name: "IX_Assessments_ScopeLevelId",
                table: "Assessments",
                column: "ScopeLevelId");

            migrationBuilder.CreateIndex(
                name: "UQ_Assessments_1",
                table: "Assessments",
                columns: new[] { "LogicalCode", "VersionNo" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AttemptAnswers_AssessmentId_QuestionId",
                table: "AttemptAnswers",
                columns: new[] { "AssessmentId", "QuestionId" });

            migrationBuilder.CreateIndex(
                name: "IX_AttemptAnswers_AttemptId_AssessmentId",
                table: "AttemptAnswers",
                columns: new[] { "AttemptId", "AssessmentId" });

            migrationBuilder.CreateIndex(
                name: "IX_AttemptAnswers_QuestionId_OptionId",
                table: "AttemptAnswers",
                columns: new[] { "QuestionId", "OptionId" });

            migrationBuilder.CreateIndex(
                name: "IX_CodeSubmissions_EnrollmentId",
                table: "CodeSubmissions",
                column: "EnrollmentId");

            migrationBuilder.CreateIndex(
                name: "IX_CodeSubmissions_TaskId",
                table: "CodeSubmissions",
                column: "TaskId");

            migrationBuilder.CreateIndex(
                name: "UQ_CodeSubmissions_1",
                table: "CodeSubmissions",
                columns: new[] { "SubmissionId", "TaskId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CodingTasks_LevelId",
                table: "CodingTasks",
                column: "LevelId");

            migrationBuilder.CreateIndex(
                name: "UQ_CodingTasks_1",
                table: "CodingTasks",
                columns: new[] { "TaskCode", "VersionNo" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CodingTaskTopics_TopicId",
                table: "CodingTaskTopics",
                column: "TopicId");

            migrationBuilder.CreateIndex(
                name: "IX_Courses_CreatedByUserId",
                table: "Courses",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_Courses_LanguageId",
                table: "Courses",
                column: "LanguageId");

            migrationBuilder.CreateIndex(
                name: "UQ_Courses_1",
                table: "Courses",
                column: "Slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Enrollments_CourseId",
                table: "Enrollments",
                column: "CourseId");

            migrationBuilder.CreateIndex(
                name: "UQ_Enrollments_1",
                table: "Enrollments",
                columns: new[] { "StudentId", "CourseId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_Languages_1",
                table: "Languages",
                column: "Slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_Languages_2",
                table: "Languages",
                column: "Name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_LessonCompletions_LessonId",
                table: "LessonCompletions",
                column: "LessonId");

            migrationBuilder.CreateIndex(
                name: "UQ_LessonResources_1",
                table: "LessonResources",
                columns: new[] { "LessonId", "SortOrder" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Lessons_TopicId",
                table: "Lessons",
                column: "TopicId");

            migrationBuilder.CreateIndex(
                name: "UQ_Lessons_1",
                table: "Lessons",
                columns: new[] { "LevelId", "Slug" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_Lessons_2",
                table: "Lessons",
                columns: new[] { "LevelId", "SortOrder" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_Levels_1",
                table: "Levels",
                columns: new[] { "CourseId", "SortOrder" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_QuestionOptions_1",
                table: "QuestionOptions",
                columns: new[] { "QuestionId", "SortOrder" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_QuestionOptions_2",
                table: "QuestionOptions",
                columns: new[] { "QuestionId", "OptionId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Questions_TopicId",
                table: "Questions",
                column: "TopicId");

            migrationBuilder.CreateIndex(
                name: "UQ_Questions_1",
                table: "Questions",
                columns: new[] { "AssessmentId", "SortOrder" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_Questions_2",
                table: "Questions",
                columns: new[] { "AssessmentId", "QuestionId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_StudentProfiles_PreferredLanguageId",
                table: "StudentProfiles",
                column: "PreferredLanguageId");

            migrationBuilder.CreateIndex(
                name: "IX_SubmissionTestResults_SubmissionId_TaskId",
                table: "SubmissionTestResults",
                columns: new[] { "SubmissionId", "TaskId" });

            migrationBuilder.CreateIndex(
                name: "IX_SubmissionTestResults_TaskId_TestCaseId",
                table: "SubmissionTestResults",
                columns: new[] { "TaskId", "TestCaseId" });

            migrationBuilder.CreateIndex(
                name: "UQ_TaskTestCases_1",
                table: "TaskTestCases",
                columns: new[] { "TaskId", "CaseNo" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_TaskTestCases_2",
                table: "TaskTestCases",
                columns: new[] { "TaskId", "TestCaseId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_TaskWorkspaceState_TaskId",
                table: "TaskWorkspaceState",
                column: "TaskId");

            migrationBuilder.CreateIndex(
                name: "IX_Topics_ParentTopicId",
                table: "Topics",
                column: "ParentTopicId");

            migrationBuilder.CreateIndex(
                name: "UQ_Topics_1",
                table: "Topics",
                columns: new[] { "LanguageId", "Code" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UQ_Users_1",
                table: "Users",
                column: "Email",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AttemptAnswers");

            migrationBuilder.DropTable(
                name: "CodingTaskTopics");

            migrationBuilder.DropTable(
                name: "LessonCompletions");

            migrationBuilder.DropTable(
                name: "LessonResources");

            migrationBuilder.DropTable(
                name: "LevelObjectives");

            migrationBuilder.DropTable(
                name: "SubmissionTestResults");

            migrationBuilder.DropTable(
                name: "TaskHints");

            migrationBuilder.DropTable(
                name: "TaskWorkspaceState");

            migrationBuilder.DropTable(
                name: "AssessmentAttempts");

            migrationBuilder.DropTable(
                name: "QuestionOptions");

            migrationBuilder.DropTable(
                name: "CodeSubmissions");

            migrationBuilder.DropTable(
                name: "TaskTestCases");

            migrationBuilder.DropTable(
                name: "Questions");

            migrationBuilder.DropTable(
                name: "Enrollments");

            migrationBuilder.DropTable(
                name: "CodingTasks");

            migrationBuilder.DropTable(
                name: "Assessments");

            migrationBuilder.DropTable(
                name: "StudentProfiles");

            migrationBuilder.DropTable(
                name: "Lessons");

            migrationBuilder.DropTable(
                name: "Levels");

            migrationBuilder.DropTable(
                name: "Topics");

            migrationBuilder.DropTable(
                name: "Courses");

            migrationBuilder.DropTable(
                name: "Languages");

            migrationBuilder.DropTable(
                name: "Users");
        }
    }
}
