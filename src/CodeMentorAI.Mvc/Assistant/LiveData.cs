using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Insights;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Assistant;

/// <summary>
/// Live answers for questions about the account's own data ("how many students need attention?", "how am I doing?",
/// "how many applicants do I have?"). The question is matched to a data topic for the user's role, the numbers are read
/// from SQL Server now (read-only queries), and the assistant phrases them (fine-tuned model, checked number by number) or
/// shows them as written here.
/// Scope: an admin sees platform totals only (no names or emails in chat; the linked admin page has the list);
/// a student and a company see only their own records. The role and user id come from the signed-in session.
/// </summary>
public sealed partial class AssistantLiveData(ApplicationDbContext db, InsightsService insights)
{
    public sealed record Answer(string Topic, string Title, List<string> Lines, List<(string Title, string Url)> Links)
    {
        public string Text => Title + "\n" + string.Join("\n", Lines.Select(l => "• " + l));
        public JsonObject ToJson() => new()
        {
            ["topic"] = Topic, ["title"] = Title, ["lines"] = new JsonArray(Lines.Select(l => (JsonNode)l).ToArray()),
            ["links"] = new JsonArray(Links.Select(l => (JsonNode)new JsonObject { ["title"] = l.Title, ["url"] = l.Url }).ToArray())
        };
    }

    // ------------------------------------------------------------------ question → data topic
    // Matched on TextNorm.Normalize output (lower case, Arabic letters unified: ة→ه, ى→ي, أإآ→ا, no diacritics).
    private static readonly (string Topic, string[] Roles, Regex Words)[] Topics =
    [
        ("attention", ["admin"], new(@"اهتمام|متابعه|خطر|متعثر|متاخر|متراجع|ضعاف|بحاجه|محتاج|need(s|ing)? (attention|help)|at risk|risk|struggl|falling behind|behind|flagged|inactive students")),
        ("activity", ["admin"], new(@"نشط|نشيط|نشطين|فعال|فعالين|اونلاين|دخلوا|بيدرسوا|active|online|logged in|studying (today|this week)")),
        ("users", ["admin"], new(@"عدد (الطلاب|المستخدمين|الشركات|الحسابات)|كم (طالب|شركه|مستخدم|حساب)|المستخدمين|الحسابات|how many (students|users|companies|accounts)|total (students|users|companies)|registered|new (students|users|accounts)|سجلوا")),
        ("mastery", ["admin"], new(@"(متوسط|معدل) (الاتقان|المستوى)|مستوى الطلاب|مستويات|المواضيع الضعيفه|weak(est)? topics|average mastery|mastery|levels? of (the )?students|student levels")),
        ("bookings", ["admin", "student"], new(@"حجوزات|حجز|الجلسات المحجوزه|booking|bookings|booked|sessions? (booked|requested)")),
        ("payments", ["admin", "student"], new(@"مدفوعات|دفعات|الدفع|فلوس|ارباح|ايرادات|دخل|revenue|payments?|paid|income|earn|money")),
        ("jobs", ["admin", "company", "student"], new(@"وظائف|وظايف|فرص|تقديمات|طلبات التوظيف|متقدمين|المتقدمين|تقدموا|قدمت|jobs?|opportunit|vacanc|applications?|applicants?|applied|candidates")),
        ("reviews", ["company"], new(@"مراجعه|تسليمات|سلموا|submissions?|to review|pending review|reviews?")),
        ("messages", ["company"], new(@"رسائل|رساله|محادثات|messages?|threads?|chats?")),
        ("progress", ["student"], new(@"تقدمي|مستواي|وضعي|اتقاني|نقاط ضعفي|ضعفي|قوتي|my (progress|level|mastery|weak|strong)|how am i doing|how i am doing|am i doing (well|ok)|where am i|كيف وضعي|شو مستواي|وين وصلت")),
    ];

    /// <summary>A how-to question ("how do I book a session") is for the knowledge base, not for live numbers.</summary>
    [GeneratedRegex(@"\b(how (do|can|to|should)|where (do|can) i|what (is|are) the (steps|methods|ways)|methods?|options)\b|كيف (ب|ا|ن)|طريقه|طرق|خطوات|بقدر (ا|اعمل)")] private static partial Regex HowTo();
    [GeneratedRegex(@"\b(how many|how much|number|count|total|show|list|who|which|what|whats|tell me|give me|summary|stats|statistics|status|overview|report|what about|any)\b|كم|قديش|عدد|اعطيني|عطيني|خبرني|احكيلي|ورجيني|فرجيني|ملخص|احصائيات|احصائيه|تقرير|شو|وين|مين|في (حدا|اشي)|اليوم|هالاسبوع")] private static partial Regex Asks();
    [GeneratedRegex(@"\b(my|mine|i have|i've|do i|am i|me)\b|عندي|تبعي|تبعتي|الي عملتها|حجوزاتي|دفعاتي|طلباتي|تقديماتي|مستواي|تقدمي|وضعي|اتقاني|ضعفي|قوتي|وصلت")] private static partial Regex Own();

    /// <summary>The data topic the question asks about for this role, or null (then the normal assistant answers).</summary>
    public static string? Detect(string role, string question)
    {
        var norm = TextNorm.Normalize(question);
        if (norm.Length == 0 || norm.Length > 300) return null;
        var asksNumber = Regex.IsMatch(norm, @"\b(how many|how much)\b|كم|قديش|عدد");
        if (HowTo().IsMatch(norm) && !asksNumber) return null;
        var topic = Topics.FirstOrDefault(t => t.Roles.Contains(role) && t.Words.IsMatch(norm)).Topic;
        if (topic is null) return null;
        if (role == "student") return topic == "progress" || Own().IsMatch(norm) ? topic : null;   // a student asks about their own records
        return Asks().IsMatch(norm) || Own().IsMatch(norm) ? topic : null;
    }

    public async Task<Answer?> AnswerAsync(int userId, string role, string question, bool ar, CancellationToken ct)
    {
        var topic = Detect(role, question);
        if (topic is null) return null;
        return (role, topic) switch
        {
            ("admin", "attention") => await AdminAttention(ar, ct),
            ("admin", "activity") => await AdminActivity(ar, ct),
            ("admin", "users") => await AdminUsers(ar, ct),
            ("admin", "mastery") => await AdminMastery(ar, ct),
            ("admin", "bookings") => await Bookings(null, ar, ct),
            ("admin", "payments") => await Payments(null, ar, ct),
            ("admin", "jobs") => await Jobs(null, null, ar, ct),
            ("student", "progress") => await StudentProgress(userId, ar, ct),
            ("student", "bookings") => await Bookings(userId, ar, ct),
            ("student", "payments") => await Payments(userId, ar, ct),
            ("student", "jobs") => await Jobs(null, userId, ar, ct),
            ("company", "jobs") => await Jobs(userId, null, ar, ct),
            ("company", "reviews") => await CompanyReviews(userId, ar, ct),
            ("company", "messages") => await CompanyMessages(userId, ar, ct),
            _ => null
        };
    }

    // ------------------------------------------------------------------ helpers
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static string N(decimal v) => v.ToString("0.##", CultureInfo.InvariantCulture);
    private static string Now(bool ar) => (ar ? "الأرقام من قاعدة البيانات هلّق، " : "Live numbers from the database, ") + DateTime.UtcNow.AddHours(3).ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture) + (ar ? " (توقيت عمّان)." : " (Amman time).");
    private static string Counts(IEnumerable<(string Key, int Count)> groups, bool ar) =>
        groups.Any() ? string.Join(ar ? "، " : ", ", groups.OrderByDescending(g => g.Count).Select(g => $"{g.Key}: {g.Count}")) : (ar ? "ولا وحدة" : "none");

    private IQueryable<Data.Entities.User> RealStudents(bool includeTest) =>
        db.Users.AsNoTracking().Where(u => u.RoleCode == "Student" && u.Email != CurriculumSeeder.OwnerEmail && (includeTest || !u.Email.EndsWith(Admin.AdminService.TestDomain)));

    /// <summary>Test accounts are left out of admin numbers, as on the admin pages; on a server with only test accounts they are counted and the answer says so.</summary>
    private async Task<(bool IncludeTest, string? Note)> TestScope(bool ar, CancellationToken ct)
    {
        if (await RealStudents(false).AnyAsync(ct)) return (false, ar ? "حسابات الاختبار (@example.test) مش محسوبة." : "Test accounts (@example.test) are not counted.");
        return (true, ar ? "ما في طلاب حقيقيين لسا، فالأرقام من حسابات الاختبار." : "There are no real students yet, so these numbers come from the test accounts.");
    }

    // ------------------------------------------------------------------ admin (totals only)
    private async Task<Answer> AdminAttention(bool ar, CancellationToken ct)
    {
        await insights.EnsureFreshAsync(null, ct);
        var (test, note) = await TestScope(ar, ct);
        var rows = await (from u in RealStudents(test) join i in db.StudentInsights.AsNoTracking() on u.UserId equals i.UserId
                          select new { i.AtRisk, i.Level, i.MasteryJson, i.ReasonsJson }).ToListAsync(ct);
        var flagged = rows.Where(r => r.AtRisk).ToList();
        var byLevel = flagged.GroupBy(r => r.Level).Select(g => (g.Key, g.Count()));
        var weak = flagged.SelectMany(r => (JsonSerializer.Deserialize<List<TopicMastery>>(r.MasteryJson, Json) ?? []).Where(t => t.Answers >= 2 && t.Mastery < 60).Select(t => t.Topic))
            .GroupBy(t => t).OrderByDescending(g => g.Count()).Take(3).Select(g => $"{g.Key} ({g.Count()})").ToList();
        var reasons = flagged.SelectMany(r => (JsonSerializer.Deserialize<List<Reason>>(r.ReasonsJson, Json) ?? []).Take(2).Select(x => x.Text))
            .GroupBy(t => t).OrderByDescending(g => g.Count()).Take(2).Select(g => g.Key).ToList();
        var lines = new List<string>
        {
            ar ? $"{flagged.Count} من أصل {rows.Count} طالب بحاجة لاهتمام حسب موديل الخطر." : $"{flagged.Count} of {rows.Count} students need attention according to the risk model.",
            (ar ? "حسب المستوى: " : "By level: ") + Counts(byLevel, ar)
        };
        if (weak.Count > 0) lines.Add((ar ? "أضعف المواضيع عندهم: " : "Their weakest topics: ") + string.Join(ar ? "، " : ", ", weak));
        if (reasons.Count > 0) lines.Add((ar ? "أكثر الأسباب: " : "Most common reasons: ") + string.Join("; ", reasons));
        lines.Add(note!); lines.Add(Now(ar));
        return new("attention", ar ? "الطلاب اللي بحاجة لاهتمام:" : "Students who need attention:", lines,
            [(ar ? "رؤى الطلاب (AI): الأسماء والتفاصيل" : "Student insights (AI): names and details", "pages/admin/admin-insights.html")]);
    }

    private async Task<Answer> AdminActivity(bool ar, CancellationToken ct)
    {
        var (test, note) = await TestScope(ar, ct);
        var ids = RealStudents(test).Select(u => u.UserId);
        var today = DateOnly.FromDateTime(DateTime.UtcNow); var week = today.AddDays(-6);
        var days = await db.StudyActivity.AsNoTracking().Where(d => ids.Contains(d.UserId) && d.DayUtc >= week).Select(d => new { d.UserId, d.DayUtc, d.ActiveSeconds }).ToListAsync(ct);
        var since = DateTime.UtcNow.AddDays(-7);
        var signedIn = await db.UserSessions.AsNoTracking().Where(s => ids.Contains(s.UserId) && s.LastSeenAtUtc >= since).Select(s => s.UserId).Distinct().CountAsync(ct);
        var total = await ids.CountAsync(ct);
        return new("activity", ar ? "نشاط الطلاب:" : "Student activity:",
        [
            ar ? $"درسوا اليوم: {days.Where(d => d.DayUtc == today).Select(d => d.UserId).Distinct().Count()} طالب." : $"Studied today: {days.Where(d => d.DayUtc == today).Select(d => d.UserId).Distinct().Count()} students.",
            ar ? $"درسوا آخر 7 أيام: {days.Select(d => d.UserId).Distinct().Count()} من أصل {total} طالب، بمجموع {days.Sum(d => d.ActiveSeconds) / 60} دقيقة." : $"Studied in the last 7 days: {days.Select(d => d.UserId).Distinct().Count()} of {total} students, {days.Sum(d => d.ActiveSeconds) / 60} minutes in total.",
            ar ? $"دخلوا على الموقع آخر 7 أيام: {signedIn} طالب." : $"Signed in during the last 7 days: {signedIn} students.",
            note!, Now(ar)
        ], [(ar ? "التحليلات" : "Analytics", "pages/admin/admin-analytics.html")]);
    }

    private async Task<Answer> AdminUsers(bool ar, CancellationToken ct)
    {
        var users = db.Users.AsNoTracking().Where(u => u.Email != CurriculumSeeder.OwnerEmail && !u.Email.EndsWith(Admin.AdminService.TestDomain));
        var roles = await users.GroupBy(u => u.RoleCode).Select(g => new { g.Key, C = g.Count() }).ToListAsync(ct);
        var weekAgo = DateTime.UtcNow.AddDays(-7);
        var newStudents = await users.CountAsync(u => u.RoleCode == "Student" && u.CreatedAtUtc >= weekAgo, ct);
        var suspended = await users.CountAsync(u => u.AccountStatus == "Suspended", ct);
        var tests = await db.Users.AsNoTracking().CountAsync(u => u.Email.EndsWith(Admin.AdminService.TestDomain), ct);
        int R(string r) => roles.FirstOrDefault(x => x.Key == r)?.C ?? 0;
        return new("users", ar ? "الحسابات على CodeMentor:" : "Accounts on CodeMentor:",
        [
            ar ? $"طلاب: {R("Student")}، شركات: {R("Company")}، أدمن: {R("Admin")}." : $"Students: {R("Student")}, companies: {R("Company")}, admins: {R("Admin")}.",
            ar ? $"طلاب جدد آخر 7 أيام: {newStudents}." : $"New students in the last 7 days: {newStudents}.",
            ar ? $"حسابات موقوفة: {suspended}." : $"Suspended accounts: {suspended}.",
            ar ? $"وفي كمان {tests} حساب اختبار (@example.test) مش محسوبين فوق." : $"There are also {tests} test accounts (@example.test), not counted above.",
            Now(ar)
        ], [(ar ? "الطلاب" : "Students", "pages/admin/admin-students.html"), (ar ? "الشركات" : "Companies", "pages/admin/admin-companies.html")]);
    }

    private async Task<Answer> AdminMastery(bool ar, CancellationToken ct)
    {
        await insights.EnsureFreshAsync(null, ct);
        var (test, note) = await TestScope(ar, ct);
        var rows = await (from u in RealStudents(test) join i in db.StudentInsights.AsNoTracking() on u.UserId equals i.UserId select new { i.Level, i.OverallMastery, i.MasteryJson }).ToListAsync(ct);
        var withMastery = rows.Where(r => r.OverallMastery is not null).ToList();
        var topics = rows.SelectMany(r => JsonSerializer.Deserialize<List<TopicMastery>>(r.MasteryJson, Json) ?? []).Where(t => t.Answers >= 2)
            .GroupBy(t => t.Topic).Where(g => g.Count() >= 1).Select(g => (Topic: g.Key, Avg: (int)Math.Round(g.Average(t => t.Mastery)), Students: g.Count())).OrderBy(t => t.Avg).Take(3).ToList();
        var lines = new List<string>
        {
            withMastery.Count > 0 ? (ar ? $"متوسط الإتقان: {(int)Math.Round(withMastery.Average(r => (double)r.OverallMastery!.Value))}/100 عند {withMastery.Count} طالب." : $"Average mastery: {(int)Math.Round(withMastery.Average(r => (double)r.OverallMastery!.Value))}/100 across {withMastery.Count} students.")
                                  : (ar ? "لسا ما في إجابات كافية لحساب الإتقان." : "There are not enough answers yet to compute mastery."),
            (ar ? "حسب المستوى: " : "By level: ") + Counts(rows.GroupBy(r => r.Level).Select(g => (g.Key, g.Count())), ar)
        };
        if (topics.Count > 0) lines.Add((ar ? "أضعف المواضيع: " : "Weakest topics: ") + string.Join(ar ? "، " : ", ", topics.Select(t => $"{t.Topic} {t.Avg}/100")));
        lines.Add(note!); lines.Add(Now(ar));
        return new("mastery", ar ? "مستوى الطلاب:" : "Student levels and mastery:", lines, [(ar ? "رؤى الطلاب (AI)" : "Student insights (AI)", "pages/admin/admin-insights.html")]);
    }

    private async Task<Answer> Bookings(int? studentId, bool ar, CancellationToken ct)
    {
        var platform = db.PlatformBookings.AsNoTracking().Where(b => studentId == null || b.StudentUserId == studentId);
        var mentor = db.MentorBookings.AsNoTracking().Where(b => studentId == null || b.StudentUserId == studentId);
        var p = (await platform.GroupBy(b => b.Status).Select(g => new { g.Key, C = g.Count() }).ToListAsync(ct)).Select(x => (x.Key, x.C));
        var m = (await mentor.GroupBy(b => b.Status).Select(g => new { g.Key, C = g.Count() }).ToListAsync(ct)).Select(x => (x.Key, x.C));
        var now = DateTime.UtcNow;
        var next = (await platform.Where(b => b.StartsAtUtc > now && b.Status != "Cancelled").OrderBy(b => b.StartsAtUtc).Select(b => new { b.SessionTitle, At = b.StartsAtUtc }).Take(1).ToListAsync(ct))
            .Concat(await mentor.Where(b => b.StartAtUtc > now && b.Status != "Cancelled").OrderBy(b => b.StartAtUtc).Select(b => new { SessionTitle = b.Title, At = b.StartAtUtc }).Take(1).ToListAsync(ct))
            .OrderBy(b => b.At).FirstOrDefault();
        var lines = new List<string>
        {
            (ar ? $"جلسات المنصة ({p.Sum(x => x.C)}): " : $"Platform sessions ({p.Sum(x => x.C)}): ") + Counts(p, ar),
            (ar ? $"جلسات الإرشاد بين الطلاب ({m.Sum(x => x.C)}): " : $"Peer mentoring ({m.Sum(x => x.C)}): ") + Counts(m, ar)
        };
        if (studentId is not null && next is not null) lines.Add(ar ? $"جلستك الجاية: {next.SessionTitle}، {next.At.AddHours(3):yyyy-MM-dd HH:mm}." : $"Your next session: {next.SessionTitle}, {next.At.AddHours(3):yyyy-MM-dd HH:mm}.");
        lines.Add(Now(ar));
        return new("bookings", studentId is null ? (ar ? "الحجوزات على المنصة:" : "Bookings on the platform:") : (ar ? "حجوزاتك:" : "Your bookings:"), lines,
            [studentId is null ? (ar ? "حجوزات المنصة" : "Platform bookings", "pages/admin/admin-bookings.html") : (ar ? "طلباتي" : "My requests", "pages/student/requests.html")]);
    }

    private async Task<Answer> Payments(int? userId, bool ar, CancellationToken ct)
    {
        var q = db.Payments.AsNoTracking().Where(x => userId == null || x.UserId == userId);
        var byStatus = (await q.GroupBy(x => x.Status).Select(g => new { g.Key, C = g.Count() }).ToListAsync(ct)).Select(x => (x.Key, x.C)).ToList();
        var paid = await q.Where(x => x.PaidAtUtc != null).GroupBy(x => x.Currency).Select(g => new { g.Key, Sum = g.Sum(x => x.Amount), C = g.Count() }).ToListAsync(ct);
        var monthStart = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var month = await q.Where(x => x.PaidAtUtc >= monthStart).GroupBy(x => x.Currency).Select(g => new { g.Key, Sum = g.Sum(x => x.Amount) }).ToListAsync(ct);
        var lines = new List<string>
        {
            (ar ? $"كل الدفعات ({byStatus.Sum(x => x.C)}): " : $"All payments ({byStatus.Sum(x => x.C)}): ") + Counts(byStatus, ar),
            paid.Count > 0 ? (ar ? "المدفوع فعلاً: " : "Paid: ") + string.Join(ar ? "، " : ", ", paid.Select(x => $"{N(x.Sum)} {x.Key} ({x.C})")) : (ar ? "ما في دفعات مكتملة لسا." : "No completed payments yet."),
        };
        if (month.Count > 0) lines.Add((ar ? "هالشهر: " : "This month: ") + string.Join(ar ? "، " : ", ", month.Select(x => $"{N(x.Sum)} {x.Key}")));
        lines.Add(Now(ar));
        return new("payments", userId is null ? (ar ? "الدفعات على المنصة:" : "Payments on the platform:") : (ar ? "دفعاتك:" : "Your payments:"), lines,
            [userId is null ? (ar ? "الدفعات" : "Payments", "pages/admin/admin-payments.html") : (ar ? "الاشتراك والدفع" : "Subscription and payments", "pages/student/subscription.html")]);
    }

    private async Task<Answer> Jobs(int? companyId, int? studentId, bool ar, CancellationToken ct)
    {
        var apps = db.CompanyApplications.AsNoTracking().Where(a => (companyId == null || a.CompanyUserId == companyId) && (studentId == null || a.StudentUserId == studentId));
        var byStatus = (await apps.GroupBy(a => a.Status).Select(g => new { g.Key, C = g.Count() }).ToListAsync(ct)).Select(x => (x.Key, x.C)).ToList();
        var lines = new List<string>();
        if (studentId is null)
        {
            var opps = (await db.CompanyOpportunities.AsNoTracking().Where(o => companyId == null || o.CompanyUserId == companyId).GroupBy(o => o.Status).Select(g => new { g.Key, C = g.Count() }).ToListAsync(ct)).Select(x => (x.Key, x.C)).ToList();
            lines.Add((ar ? $"الفرص والوظائف ({opps.Sum(x => x.C)}): " : $"Opportunities and jobs ({opps.Sum(x => x.C)}): ") + Counts(opps, ar));
            var top = await apps.Where(a => a.OpportunityTitle != "").GroupBy(a => a.OpportunityTitle).Select(g => new { g.Key, C = g.Count() }).OrderByDescending(g => g.C).Take(3).ToListAsync(ct);
            if (top.Count > 0) lines.Add((ar ? "أكثر الفرص عليها تقديمات: " : "Most applications: ") + string.Join(ar ? "، " : ", ", top.Select(t => $"{t.Key} ({t.C})")));
        }
        lines.Insert(studentId is null ? 1 : 0, (ar ? $"التقديمات ({byStatus.Sum(x => x.C)}): " : $"Applications ({byStatus.Sum(x => x.C)}): ") + Counts(byStatus, ar));
        var weekAgo = DateTime.UtcNow.AddDays(-7);
        var recent = await apps.CountAsync(a => a.AppliedAtUtc >= weekAgo, ct);
        lines.Add(ar ? $"تقديمات جديدة آخر 7 أيام: {recent}." : $"New applications in the last 7 days: {recent}.");
        lines.Add(Now(ar));
        var (title, link) = companyId is not null ? (ar ? "فرصك والمتقدمين عليها:" : "Your opportunities and applicants:", (ar ? "التقديمات" : "Applications", "pages/company/company-applications.html"))
            : studentId is not null ? (ar ? "تقديماتك:" : "Your applications:", (ar ? "الوظائف والتدريب" : "Jobs and training", "pages/student/career.html"))
            : (ar ? "الوظائف والتقديمات على المنصة:" : "Jobs and applications on the platform:", (ar ? "الشركات" : "Companies", "pages/admin/admin-companies.html"));
        return new("jobs", title, lines, [link]);
    }

    // ------------------------------------------------------------------ student (own records only)
    private async Task<Answer> StudentProgress(int userId, bool ar, CancellationToken ct)
    {
        await insights.EnsureCurrentAsync(userId, ct);
        var i = await db.StudentInsights.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == userId, ct);
        var week = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-6));
        var minutes = await db.StudyActivity.AsNoTracking().Where(d => d.UserId == userId && d.DayUtc >= week).SumAsync(d => d.ActiveSeconds, ct) / 60;
        var lessons = await (from c in db.LessonCompletions.AsNoTracking() join e in db.Enrollments on c.EnrollmentId equals e.EnrollmentId
                             where e.StudentId == userId && c.CompletedAtUtc != null select c.LessonId).CountAsync(ct);
        var lines = new List<string>();
        if (i is null) lines.Add(ar ? "لسا ما في بيانات كافية عن تعلّمك. خلّصي درس واختبار قصير وبيبيّن مستواكِ." : "There is not enough learning data yet. Finish a lesson and its check, and your level will show here.");
        else
        {
            var topics = JsonSerializer.Deserialize<List<TopicMastery>>(i.MasteryJson, Json) ?? [];
            lines.Add(ar ? $"مستواكِ: {i.Level}" + (i.OverallMastery is null ? "." : $"، والإتقان {i.OverallMastery}/100.") : $"Your level: {i.Level}" + (i.OverallMastery is null ? "." : $", mastery {i.OverallMastery}/100."));
            var strong = topics.Where(t => t.Answers >= 2).OrderByDescending(t => t.Mastery).Take(2).Select(t => $"{t.Topic} {t.Mastery}/100").ToList();
            var focus = topics.Where(t => t.Answers >= 1 && t.Mastery < 60).OrderBy(t => t.Mastery).Take(2).Select(t => $"{t.Topic} {t.Mastery}/100").ToList();
            if (strong.Count > 0) lines.Add((ar ? "أقوى مواضيعك: " : "Your strongest topics: ") + string.Join(ar ? "، " : ", ", strong));
            lines.Add(focus.Count > 0 ? (ar ? "ركّزي على: " : "Focus on: ") + string.Join(ar ? "، " : ", ", focus)
                : topics.Count > 0 ? (ar ? "ما في موضوع ضعيف هلّق: كل مواضيعك فوق 60/100." : "No weak topics right now: all your topics are above 60/100.") : (ar ? "لسا ما في إجابات كافية لتحديد نقاط الضعف." : "Not enough answers yet to find weak topics."));
            if (InsightsService.SlowedDown(i)) lines.Add(ar ? "إيقاع دراستك خفّ شوي. جلسة قصيرة اليوم بتساعدك تكمّلي." : "Your study rhythm slowed down a little. A short session today will help you keep going.");
        }
        lines.Add(ar ? $"دروس مكتملة: {lessons}. وقت الدراسة آخر 7 أيام: {minutes} دقيقة." : $"Lessons completed: {lessons}. Study time in the last 7 days: {minutes} minutes.");
        lines.Add(Now(ar));
        return new("progress", ar ? "وضعك هلّق:" : "Where you are now:", lines,
            [(ar ? "تقدّمي" : "My progress", "pages/student/progress.html"), (ar ? "خطتي الدراسية" : "My study plan", "pages/student/study-plan.html")]);
    }

    // ------------------------------------------------------------------ company (own records only)
    private async Task<Answer> CompanyReviews(int companyId, bool ar, CancellationToken ct)
    {
        var apps = db.CompanyApplications.AsNoTracking().Where(a => a.CompanyUserId == companyId);
        var waiting = await apps.CountAsync(a => a.SubmittedAtUtc != null && a.ReviewedAtUtc == null, ct);
        var reviewed = await apps.CountAsync(a => a.ReviewedAtUtc != null, ct);
        var interviews = await apps.CountAsync(a => a.InterviewDate != null && a.InterviewDate != "", ct);
        return new("reviews", ar ? "التسليمات والمراجعات:" : "Submissions and reviews:",
        [
            ar ? $"تسليمات بتستنى مراجعتك: {waiting}." : $"Submissions waiting for your review: {waiting}.",
            ar ? $"تسليمات تمّت مراجعتها: {reviewed}." : $"Submissions reviewed: {reviewed}.",
            ar ? $"مقابلات محددة: {interviews}." : $"Interviews scheduled: {interviews}.",
            Now(ar)
        ], [(ar ? "التقديمات" : "Applications", "pages/company/company-applications.html")]);
    }

    private async Task<Answer> CompanyMessages(int companyId, bool ar, CancellationToken ct)
    {
        var threads = db.CompanyThreads.AsNoTracking().Where(t => t.CompanyUserId == companyId);
        var weekAgo = DateTime.UtcNow.AddDays(-7);
        var count = await threads.CountAsync(ct);
        var recent = await threads.CountAsync(t => t.LastUpdatedUtc >= weekAgo, ct);
        var fromStudents = await db.CompanyMessages.AsNoTracking().CountAsync(m => threads.Select(t => t.ThreadId).Contains(m.ThreadId) && m.Sender != "company" && m.TimeUtc >= weekAgo, ct);
        return new("messages", ar ? "رسائلك:" : "Your messages:",
        [
            ar ? $"محادثات مع الطلاب: {count}، منها {recent} فيها نشاط آخر 7 أيام." : $"Conversations with students: {count}, {recent} active in the last 7 days.",
            ar ? $"رسائل من الطلاب آخر 7 أيام: {fromStudents}." : $"Messages from students in the last 7 days: {fromStudents}.",
            Now(ar)
        ], [(ar ? "الرسائل" : "Messages", "pages/company/company-messages.html")]);
    }
}
