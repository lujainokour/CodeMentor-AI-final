using System.Globalization;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Admin;

/// <summary>
/// Administrator read model over SQL Server: overview counts, the student directory with per-language progress, the company directory
/// and the course catalogue. The curriculum system owner is never listed. Accounts with an @example.test address are automated test
/// accounts: they are flagged (isTest) and left out unless the caller asks for them.
/// Writes are limited to existing status columns: Users.AccountStatus (Enabled | Suspended) and CompanyProfiles.Verification.
/// Each decision is written to AuthAudit, which also serves as the verification history.
/// </summary>
public sealed class AdminService(ApplicationDbContext db, AuthService auth)
{
    public const string TestDomain = "@example.test";
    private static readonly string[] Verification = ["Unverified", "Under review", "Verified", "Suspended"];
    private static ApiException Bad(string code, string message, int status = 400) => new(status, code, message);
    private static string? Iso(DateTime? d) => d is null ? null : DateTime.SpecifyKind(d.Value, DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    public static bool IsTest(string email) => email.EndsWith(TestDomain, StringComparison.OrdinalIgnoreCase);

    private IQueryable<Data.Entities.User> People(string role) => db.Users.AsNoTracking().Where(u => u.RoleCode == role && u.Email != CurriculumSeeder.OwnerEmail);

    // ------------------------------------------------------------------ overview
    public async Task<object> OverviewAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow; var week = now.AddDays(-7);
        var students = await People("Student").Select(u => new { u.UserId, u.Email, u.AccountStatus, u.CreatedAtUtc }).ToListAsync(ct);
        var companies = await People("Company").Select(u => new { u.UserId, u.Email }).ToListAsync(ct);
        var real = students.Where(s => !IsTest(s.Email)).Select(s => s.UserId).ToHashSet();
        var realCompanies = companies.Where(c => !IsTest(c.Email)).Select(c => c.UserId).ToHashSet();
        var seen = await db.UserSessions.AsNoTracking().Where(s => s.LastSeenAtUtc >= week).Select(s => s.UserId).Distinct().ToListAsync(ct);
        var enrollments = await db.Enrollments.AsNoTracking().Select(e => new { e.EnrollmentId, e.StudentId, e.CourseId }).ToListAsync(ct);
        var completions = await db.LessonCompletions.AsNoTracking().Select(c => new { c.EnrollmentId, c.CompletedAtUtc }).ToListAsync(ct);
        var quizzes = await db.VAssessmentScores.AsNoTracking().Join(db.Assessments.Where(a => a.Kind == "LevelQuiz"), s => s.AssessmentId, a => a.AssessmentId, (s, a) => new { s.UserId, s.ScorePercent, a.PassPercent, s.SubmittedAtUtc }).ToListAsync(ct);
        var courseNames = await db.Courses.AsNoTracking().Select(c => new { c.CourseId, Name = c.Language.Name }).ToDictionaryAsync(c => c.CourseId, c => c.Name, ct);
        var apps = await db.CompanyApplications.AsNoTracking().Select(a => new { a.Status, a.CompanyUserId, a.StudentUserId, a.AppliedAtUtc }).ToListAsync(ct);
        var opps = await db.CompanyOpportunities.AsNoTracking().Select(o => new { o.Status, o.CompanyUserId }).ToListAsync(ct);
        var profiles = await db.CompanyProfiles.AsNoTracking().Select(p => new { p.UserId, p.Verification }).ToListAsync(ct);
        var ownEnroll = enrollments.Where(e => real.Contains(e.StudentId)).ToList(); var ownIds = ownEnroll.Select(e => e.EnrollmentId).ToHashSet();
        return new
        {
            source = "sql-server", generatedAt = Iso(now), testDomain = TestDomain,
            students = new
            {
                total = real.Count, enabled = students.Count(s => real.Contains(s.UserId) && s.AccountStatus == "Enabled"), suspended = students.Count(s => real.Contains(s.UserId) && s.AccountStatus == "Suspended"),
                newThisWeek = students.Count(s => real.Contains(s.UserId) && s.CreatedAtUtc >= week), activeThisWeek = seen.Count(real.Contains), testAccounts = students.Count - real.Count
            },
            companies = new
            {
                total = realCompanies.Count, testAccounts = companies.Count - realCompanies.Count,
                verified = profiles.Count(p => realCompanies.Contains(p.UserId) && p.Verification == "Verified"), suspended = profiles.Count(p => realCompanies.Contains(p.UserId) && p.Verification == "Suspended"),
                activeOpportunities = opps.Count(o => realCompanies.Contains(o.CompanyUserId) && o.Status == "Active"),
                applications = apps.Where(a => realCompanies.Contains(a.CompanyUserId)).GroupBy(a => a.Status).ToDictionary(g => g.Key, g => g.Count()),
                applicationsThisWeek = apps.Count(a => realCompanies.Contains(a.CompanyUserId) && a.AppliedAtUtc >= week)
            },
            learning = new
            {
                enrollments = ownEnroll.Count, lessonCompletions = completions.Count(c => ownIds.Contains(c.EnrollmentId)), lessonCompletionsThisWeek = completions.Count(c => ownIds.Contains(c.EnrollmentId) && c.CompletedAtUtc >= week),
                quizAttempts = quizzes.Count(q => real.Contains(q.UserId)), quizzesPassed = quizzes.Count(q => real.Contains(q.UserId) && q.ScorePercent >= (q.PassPercent ?? 70)),
                averageQuizScore = quizzes.Where(q => real.Contains(q.UserId) && q.ScorePercent != null).Select(q => (double)q.ScorePercent!.Value).DefaultIfEmpty(-1).Average() is var avg && avg >= 0 ? Math.Round(avg, 1) : (double?)null,
                byLanguage = ownEnroll.GroupBy(e => courseNames.GetValueOrDefault(e.CourseId, "Unknown")).Select(g => new { language = g.Key, students = g.Select(e => e.StudentId).Distinct().Count(), lessonCompletions = completions.Count(c => g.Any(e => e.EnrollmentId == c.EnrollmentId)) }).OrderByDescending(x => x.students).ToList()
            },
            codeSubmissions = await db.CodeSubmissions.CountAsync(ct)
        };
    }

    // ------------------------------------------------------------------ students
    private sealed record Row(int UserId, Guid PublicId, string Email, string FullName, string AccountStatus, DateTime CreatedAtUtc, string? Preferred);

    private async Task<List<Row>> StudentRowsAsync(bool includeTest, CancellationToken ct)
    {
        var rows = await (from u in People("Student")
                          join c in db.UserCredentials.AsNoTracking() on u.UserId equals c.UserId
                          join p in db.StudentProfiles.AsNoTracking() on u.UserId equals p.UserId into pp
                          from p in pp.DefaultIfEmpty()
                          select new Row(u.UserId, c.PublicId, u.Email, u.FullName, u.AccountStatus, u.CreatedAtUtc, p == null ? null : p.PreferredLanguage.Name)).ToListAsync(ct);
        return includeTest ? rows : rows.Where(r => !IsTest(r.Email)).ToList();
    }

    private sealed record Progress(int UserId, int CourseId, string Language, string LanguageSlug, int Lessons, int Completed, int Levels, int QuizzesPassed, decimal? BestScore, string CurrentLevel, DateTime? LastActivity, DateTime EnrolledAt);

    private async Task<List<Progress>> ProgressAsync(ICollection<int> userIds, CancellationToken ct)
    {
        var enrollments = await db.Enrollments.AsNoTracking().Where(e => userIds.Contains(e.StudentId)).Select(e => new { e.EnrollmentId, e.StudentId, e.CourseId, e.EnrolledAtUtc, Lang = e.Course.Language.Name, Slug = e.Course.Language.Slug }).ToListAsync(ct);
        var ids = enrollments.Select(e => e.EnrollmentId).ToList();
        var completions = await db.LessonCompletions.AsNoTracking().Where(c => ids.Contains(c.EnrollmentId)).Select(c => new { c.EnrollmentId, c.LessonId, c.CompletedAtUtc }).ToListAsync(ct);
        var courseIds = enrollments.Select(e => e.CourseId).Distinct().ToList();
        var levels = await db.Levels.AsNoTracking().Where(l => courseIds.Contains(l.CourseId) && l.PublicationStatus == "Published").Select(l => new { l.LevelId, l.CourseId, l.Title, l.SortOrder }).ToListAsync(ct);
        var levelIds = levels.Select(l => l.LevelId).ToList();
        var lessons = await db.Lessons.AsNoTracking().Where(l => levelIds.Contains(l.LevelId) && l.PublicationStatus == "Published").Select(l => new { l.LessonId, l.LevelId }).ToListAsync(ct);
        var quizzes = await db.Assessments.AsNoTracking().Where(a => a.Kind == "LevelQuiz" && a.ScopeLevelId != null && levelIds.Contains(a.ScopeLevelId.Value)).Select(a => new { a.AssessmentId, Level = a.ScopeLevelId!.Value, a.PassPercent }).ToListAsync(ct);
        var quizIds = quizzes.Select(q => q.AssessmentId).ToList();
        var scores = await db.VAssessmentScores.AsNoTracking().Where(s => userIds.Contains(s.UserId) && quizIds.Contains(s.AssessmentId)).Select(s => new { s.UserId, s.AssessmentId, s.ScorePercent, s.SubmittedAtUtc }).ToListAsync(ct);
        return enrollments.Select(e =>
        {
            var lv = levels.Where(l => l.CourseId == e.CourseId).OrderBy(l => l.SortOrder).ToList();
            var lessonIds = lessons.Where(l => lv.Any(x => x.LevelId == l.LevelId)).Select(l => l.LessonId).ToHashSet();
            var done = completions.Where(c => c.EnrollmentId == e.EnrollmentId && lessonIds.Contains(c.LessonId)).ToList();
            var mine = scores.Where(s => s.UserId == e.StudentId).Join(quizzes.Where(q => lv.Any(l => l.LevelId == q.Level)), s => s.AssessmentId, q => q.AssessmentId, (s, q) => new { q.Level, s.ScorePercent, q.PassPercent, s.SubmittedAtUtc }).ToList();
            var passed = mine.Where(m => m.ScorePercent >= (m.PassPercent ?? 70)).Select(m => m.Level).ToHashSet();
            var current = lv.FirstOrDefault(l => !passed.Contains(l.LevelId));
            var last = done.Select(c => c.CompletedAtUtc).Concat(mine.Select(m => m.SubmittedAtUtc)).Where(d => d != null).DefaultIfEmpty(null).Max();
            return new Progress(e.StudentId, e.CourseId, e.Lang, e.Slug, lessonIds.Count, done.Select(c => c.LessonId).Distinct().Count(), lv.Count, passed.Count, mine.Select(m => m.ScorePercent).Where(s => s != null).DefaultIfEmpty(null).Max(),
                current is null ? (lv.Count > 0 ? "All levels passed" : "No published levels") : $"Level {current.SortOrder:00} · {current.Title}", last, e.EnrolledAtUtc);
        }).ToList();
    }

    private async Task<Dictionary<int, DateTime>> LastSeenAsync(ICollection<int> userIds, CancellationToken ct)
        => (await db.UserSessions.AsNoTracking().Where(s => userIds.Contains(s.UserId)).GroupBy(s => s.UserId).Select(g => new { g.Key, Last = g.Max(s => s.LastSeenAtUtc) }).ToListAsync(ct)).ToDictionary(x => x.Key, x => x.Last);

    public async Task<object> StudentsAsync(bool includeTest, CancellationToken ct)
    {
        var rows = await StudentRowsAsync(includeTest, ct); var ids = rows.Select(r => r.UserId).ToList();
        var progress = (await ProgressAsync(ids, ct)).ToLookup(p => p.UserId); var seen = await LastSeenAsync(ids, ct);
        var testCount = includeTest ? rows.Count(r => IsTest(r.Email)) : await People("Student").CountAsync(u => u.Email.EndsWith(TestDomain), ct);
        return new
        {
            source = "sql-server", includesTestAccounts = includeTest, testAccounts = testCount,
            students = rows.OrderBy(r => r.FullName, StringComparer.OrdinalIgnoreCase).Select(r =>
            {
                var mine = progress[r.UserId].ToList();
                var main = mine.FirstOrDefault(p => p.Language == r.Preferred) ?? (r.Preferred is null ? mine.OrderByDescending(p => p.LastActivity ?? p.EnrolledAt).FirstOrDefault() : null);   // the chosen path, even when it has no progress yet
                var last = new DateTime?[] { r.CreatedAtUtc, seen.TryGetValue(r.UserId, out var s) ? s : null }.Concat(mine.Select(p => p.LastActivity)).Where(d => d != null).Max();
                return new
                {
                    id = r.PublicId.ToString(), name = r.FullName, email = r.Email, isTest = IsTest(r.Email), status = r.AccountStatus == "Suspended" ? "suspended" : "enabled",
                    learningPath = r.Preferred ?? main?.Language ?? "Not chosen yet", languageId = main?.LanguageSlug ?? "",
                    currentLevel = main?.CurrentLevel ?? "Not started", lessonsCompleted = mine.Sum(p => p.Completed), languages = mine.Count,
                    createdAt = Iso(r.CreatedAtUtc), lastActivity = Iso(last)?[..10], lastActivityAt = Iso(last)
                };
            }).ToList()
        };
    }

    public async Task<object> StudentAsync(Guid publicId, CancellationToken ct)
    {
        var row = (await StudentRowsAsync(true, ct)).FirstOrDefault(r => r.PublicId == publicId) ?? throw Bad("not_found", "Student not found.", 404);
        var progress = await ProgressAsync([row.UserId], ct); var seen = await LastSeenAsync([row.UserId], ct);
        var apps = await db.CompanyApplications.AsNoTracking().Where(a => a.StudentUserId == row.UserId).Select(a => new { a.OpportunityTitle, a.Status, a.AppliedAtUtc, Company = db.CompanyProfiles.Where(c => c.UserId == a.CompanyUserId).Select(c => c.Name).FirstOrDefault() }).ToListAsync(ct);
        var submissions = await db.CodeSubmissions.AsNoTracking().CountAsync(s => s.Enrollment.StudentId == row.UserId, ct);
        var history = await db.AuthAudit.AsNoTracking().Where(a => a.UserId == row.UserId && a.Event == "admin.student.status").OrderByDescending(a => a.CreatedAtUtc).Take(20).Select(a => new { at = a.CreatedAtUtc, status = a.Outcome, note = a.Reason }).ToListAsync(ct);
        return new
        {
            source = "sql-server",
            student = new
            {
                id = row.PublicId.ToString(), name = row.FullName, email = row.Email, isTest = IsTest(row.Email), status = row.AccountStatus == "Suspended" ? "suspended" : "enabled",
                learningPath = row.Preferred ?? "Not chosen yet", createdAt = Iso(row.CreatedAtUtc), lastSeenAt = Iso(seen.TryGetValue(row.UserId, out var s) ? s : null), codeSubmissions = submissions,
                languages = progress.OrderByDescending(p => p.Language == row.Preferred).ThenByDescending(p => p.LastActivity ?? p.EnrolledAt).Select(p => new
                {
                    language = p.Language, languageId = p.LanguageSlug, preferred = p.Language == row.Preferred, lessonsTotal = p.Lessons, lessonsCompleted = p.Completed,
                    percent = p.Lessons == 0 ? 0 : (int)Math.Round(100.0 * p.Completed / p.Lessons), levels = p.Levels, quizzesPassed = p.QuizzesPassed, bestQuizScore = p.BestScore,
                    currentLevel = p.CurrentLevel, enrolledAt = Iso(p.EnrolledAt), lastActivityAt = Iso(p.LastActivity)
                }).ToList(),
                applications = apps.Select(a => new { company = a.Company ?? "Company", opportunity = a.OpportunityTitle, a.Status, appliedAt = Iso(a.AppliedAtUtc) }).ToList(),
                statusHistory = history.Select(h => new { at = Iso(h.at), h.status, h.note }).ToList()
            }
        };
    }

    public async Task<object> SetStudentStatusAsync(HttpContext http, int adminUserId, Guid publicId, string? status, string? note, CancellationToken ct)
    {
        var wanted = status switch { "enabled" or "Enabled" => "Enabled", "suspended" or "Suspended" => "Suspended", _ => throw Bad("invalid_record", "Choose Enabled or Suspended.") };
        var cred = await db.UserCredentials.AsNoTracking().FirstOrDefaultAsync(c => c.PublicId == publicId, ct) ?? throw Bad("not_found", "Student not found.", 404);
        var user = await db.Users.FirstOrDefaultAsync(u => u.UserId == cred.UserId && u.RoleCode == "Student" && u.Email != CurriculumSeeder.OwnerEmail, ct) ?? throw Bad("not_found", "Student not found.", 404);
        if (user.UserId == adminUserId) throw Bad("forbidden", "You cannot change your own account.", 403);
        if (user.AccountStatus != wanted)
        {
            user.AccountStatus = wanted; await db.SaveChangesAsync(ct);
            if (wanted == "Suspended") await db.UserSessions.Where(s => s.UserId == user.UserId).ExecuteDeleteAsync(ct);   // a suspended student is signed out everywhere
            await auth.AuditAsync(http, "admin.student.status", wanted, user.UserId, Clip(note));
        }
        return new { id = publicId.ToString(), status = wanted == "Suspended" ? "suspended" : "enabled" };
    }

    private static string? Clip(string? note) { var n = (note ?? "").Trim(); return n.Length == 0 ? null : n.Length > 80 ? n[..80] : n; }

    // ------------------------------------------------------------------ companies (same view shape as companyStore.admin.companies())
    public async Task<object> CompaniesAsync(bool includeTest, CancellationToken ct)
    {
        var users = await (from u in People("Company") join c in db.UserCredentials.AsNoTracking() on u.UserId equals c.UserId select new { u.UserId, u.Email, u.FullName, u.CreatedAtUtc, c.PublicId }).ToListAsync(ct);
        var testCount = users.Count(u => IsTest(u.Email)); if (!includeTest) users = users.Where(u => !IsTest(u.Email)).ToList();
        var ids = users.Select(u => u.UserId).ToList();
        var profiles = await db.CompanyProfiles.AsNoTracking().Where(p => ids.Contains(p.UserId)).ToDictionaryAsync(p => p.UserId, ct);
        var opps = await db.CompanyOpportunities.AsNoTracking().Where(o => ids.Contains(o.CompanyUserId)).ToListAsync(ct);
        var apps = await db.CompanyApplications.AsNoTracking().Where(a => ids.Contains(a.CompanyUserId)).Select(a => new { a.ClientId, a.OpportunityClientId, a.CompanyUserId, a.StudentUserId, a.Status, a.ReviewStatus, a.AppliedAtUtc, a.StudentName }).ToListAsync(ct);
        var threads = await db.CompanyThreads.AsNoTracking().Where(t => ids.Contains(t.CompanyUserId)).Select(t => new { t.CompanyUserId, t.StudentUserId, t.LastUpdatedUtc, Count = t.Messages.Count }).ToListAsync(ct);
        var history = (await db.AuthAudit.AsNoTracking().Where(a => a.UserId != null && ids.Contains(a.UserId.Value) && a.Event == "admin.company.verification").OrderBy(a => a.CreatedAtUtc).Select(a => new { a.UserId, a.CreatedAtUtc, a.Outcome, a.Reason }).ToListAsync(ct)).ToLookup(a => a.UserId!.Value);
        string Stage(string status, string? review) => status == "Interview Scheduled" ? "interview" : status == "Declined" ? "rejected" : status == "Accepted" ? (review == "Completed" ? "completed" : "accepted") : "applied";
        Dictionary<string, int> Funnel(IEnumerable<string> stages) { var f = new[] { "applied", "interview", "accepted", "rejected", "completed" }.ToDictionary(k => k, _ => 0); foreach (var s in stages) f[s]++; return f; }
        var list = users.Select(u =>
        {
            var p = profiles.GetValueOrDefault(u.UserId);
            var mineApps = apps.Where(a => a.CompanyUserId == u.UserId).Select(a => new { id = a.ClientId, opportunityId = a.OpportunityClientId, stage = Stage(a.Status, a.ReviewStatus), status = a.Status, appliedAt = Iso(a.AppliedAtUtc), applicant = a.StudentName, messages = threads.Where(t => t.CompanyUserId == u.UserId && t.StudentUserId == a.StudentUserId).Sum(t => t.Count) }).ToList();
            var mineOpps = opps.Where(o => o.CompanyUserId == u.UserId).OrderByDescending(o => o.PostedAtUtc).Select(o =>
            {
                var oa = mineApps.Where(a => a.opportunityId == o.ClientId).ToList();
                return new { id = o.ClientId, title = o.Title, description = o.Description, status = o.Status, department = o.Department, location = o.Location, duration = o.Duration, compensation = o.Stipend, skills = System.Text.Json.JsonSerializer.Deserialize<string[]>(o.SkillsJson) ?? [], publishedAt = Iso(o.PostedAtUtc), applications = oa, funnel = Funnel(oa.Select(a => a.stage)) };
            }).ToList();
            var hist = history[u.UserId].ToList(); string prev = "Unverified";
            var verificationHistory = hist.Select(h => { var item = new { at = Iso(h.CreatedAtUtc), from = prev, status = h.Outcome, note = h.Reason ?? "" }; prev = h.Outcome; return item; }).ToList();
            var events = mineOpps.Where(o => o.publishedAt != null).Select(o => new { at = o.publishedAt!, type = "opportunity", text = $"Opportunity published: {o.title}" })
                .Concat(mineApps.Where(a => a.appliedAt != null).Select(a => new { at = a.appliedAt!, type = "application", text = $"Application received ({mineOpps.FirstOrDefault(o => o.id == a.opportunityId)?.title ?? "opportunity"})" }))
                .Concat(threads.Where(t => t.CompanyUserId == u.UserId).Select(t => new { at = Iso(t.LastUpdatedUtc)!, type = "message", text = $"Conversation updated ({t.Count} messages)" }))
                .Concat(verificationHistory.Select(h => new { at = h.at!, type = "verification", text = $"Verification set to {h.status}{(h.note.Length > 0 ? " — " + h.note : "")}" }))
                .Append(new { at = Iso(u.CreatedAtUtc)!, type = "created", text = "Company account created" })
                .OrderByDescending(e => e.at, StringComparer.Ordinal).ToList();
            return new
            {
                id = u.PublicId.ToString(), sample = false, isTest = IsTest(u.Email), source = "Company account (server)",
                profile = new { name = p?.Name is { Length: > 0 } n ? n : u.FullName, industry = p?.Industry ?? "", size = p?.Size ?? "", location = p?.Location ?? "", website = p?.Website ?? "", description = p?.About ?? "" },
                contact = new { name = u.FullName, email = u.Email }, createdAt = Iso(u.CreatedAtUtc), lastActivityAt = events.FirstOrDefault()?.at, talentViews = p?.TalentViews ?? 0,
                hasProfile = p is not null,
                verification = new { status = p?.Verification ?? "Unverified", notes = p?.VerificationNotes ?? "", history = verificationHistory },
                flag = (object?)null, opportunities = mineOpps, applicationsTotal = mineApps.Count, messagesTotal = mineApps.Sum(a => a.messages),
                funnel = Funnel(mineApps.Select(a => a.stage)), timeline = events.Take(25).ToList()
            };
        }).ToList();
        return new { source = "sql-server", includesTestAccounts = includeTest, testAccounts = testCount, companies = list };
    }

    public async Task SetCompanyVerificationAsync(HttpContext http, Guid publicId, string? status, string? notes, CancellationToken ct)
    {
        if (status is null || !Verification.Contains(status)) throw Bad("invalid_record", "Choose a valid verification status.");
        var note = (notes ?? "").Trim(); if (note.Length > 500) throw Bad("invalid_record", "Keep the note under 500 characters.");
        var cred = await db.UserCredentials.AsNoTracking().FirstOrDefaultAsync(c => c.PublicId == publicId, ct) ?? throw Bad("not_found", "This company was not found. Refresh the directory.", 404);
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.UserId == cred.UserId && u.RoleCode == "Company", ct) ?? throw Bad("not_found", "This company was not found. Refresh the directory.", 404);
        var row = await db.CompanyProfiles.FirstOrDefaultAsync(p => p.UserId == user.UserId, ct) ?? throw Bad("conflict", "This company has not saved its profile yet, so it cannot be verified or suspended.", 409);
        if (row.Verification == status) throw Bad("conflict", $"This company is already {status}.", 409);
        var sensitive = status == "Suspended" || row.Verification == "Suspended";
        if (sensitive && note.Length < 5) throw Bad("invalid_record", status == "Suspended" ? "Give a reason for suspending this company." : "Give a reason for restoring this company.");
        row.Verification = status; row.VerificationNotes = note; row.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        await auth.AuditAsync(http, "admin.company.verification", status, user.UserId, Clip(note));
    }

    // ------------------------------------------------------------------ courses
    public async Task<object> CoursesAsync(CancellationToken ct)
    {
        var courses = await db.Courses.AsNoTracking().Select(c => new { c.CourseId, c.Slug, c.Title, c.Description, c.PublicationStatus, c.CreatedAtUtc, Language = c.Language.Name, LanguageSlug = c.Language.Slug, Readiness = c.Language.ContentReadinessCode }).ToListAsync(ct);
        var levels = await db.Levels.AsNoTracking().Select(l => new { l.LevelId, l.CourseId, l.Title, l.SortOrder, l.PublicationStatus }).ToListAsync(ct);
        var lessons = await db.Lessons.AsNoTracking().GroupBy(l => new { l.LevelId, l.PublicationStatus }).Select(g => new { g.Key.LevelId, g.Key.PublicationStatus, Count = g.Count() }).ToListAsync(ct);
        var quizzes = await db.Assessments.AsNoTracking().Where(a => a.Kind == "LevelQuiz" && a.ScopeLevelId != null).Select(a => new { Level = a.ScopeLevelId!.Value, a.PublicationStatus, Questions = db.Questions.Count(q => q.AssessmentId == a.AssessmentId) }).ToListAsync(ct);
        var tasks = await db.CodingTasks.AsNoTracking().Where(t => t.PublicationStatus == "Published").Select(t => t.LevelId).Distinct().ToListAsync(ct);
        var enrollments = await db.Enrollments.AsNoTracking().Join(db.Users.Where(u => !u.Email.EndsWith(TestDomain)), e => e.StudentId, u => u.UserId, (e, u) => e.CourseId).ToListAsync(ct);
        return new
        {
            source = "sql-server",
            courses = courses.OrderBy(c => c.Language == "Python" ? 0 : c.Language == "JavaScript" ? 1 : 2).ThenBy(c => c.Language).Select(c =>
            {
                var lv = levels.Where(l => l.CourseId == c.CourseId).OrderBy(l => l.SortOrder).ToList();
                return new
                {
                    id = c.Slug, title = c.Title, description = c.Description, language = c.Language, languageId = c.LanguageSlug, status = c.PublicationStatus, readiness = c.Readiness,
                    createdAt = Iso(c.CreatedAtUtc), students = enrollments.Count(e => e == c.CourseId),
                    levelCount = lv.Count, lessonCount = lessons.Where(x => lv.Any(l => l.LevelId == x.LevelId) && x.PublicationStatus == "Published").Sum(x => x.Count),
                    codingTaskLevels = lv.Count(l => tasks.Contains(l.LevelId)),
                    levels = lv.Select(l => new
                    {
                        number = l.SortOrder, title = l.Title, status = l.PublicationStatus,
                        lessons = lessons.Where(x => x.LevelId == l.LevelId && x.PublicationStatus == "Published").Sum(x => x.Count),
                        quizQuestions = quizzes.Where(q => q.Level == l.LevelId && q.PublicationStatus == "Published").Sum(q => q.Questions),
                        hasCodingTasks = tasks.Contains(l.LevelId)
                    }).ToList()
                };
            }).ToList()
        };
    }
}
