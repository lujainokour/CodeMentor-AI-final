using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data;

// Seeds the COMPLETE existing curriculum (6 Python + 3 JavaScript levels: lessons, lesson checks, level quizzes, answer keys,
// coding tasks, test cases, hints) into the relational tables, from Data/Sql/curriculum-seed.json which tools/extract-curriculum-seed.cjs
// builds directly from the original project's own curriculum files.
// Safe and repeatable: it only INSERTS what is missing. A course that already exists is never modified; it is compared with the seed
// and every difference is returned as a mismatch (never "fixed" by guessing).

public sealed class SeedFile { public List<SeedLanguage> Languages { get; set; } = []; public List<SeedCourse> Courses { get; set; } = []; }
public sealed class SeedLanguage { public string Slug { get; set; } = ""; public string Name { get; set; } = ""; public string Description { get; set; } = ""; public bool Ready { get; set; } }
public sealed class SeedCourse { public string Language { get; set; } = ""; public string Slug { get; set; } = ""; public string Title { get; set; } = ""; public string Description { get; set; } = ""; public string? ProjectTask { get; set; } public List<SeedLevel> Levels { get; set; } = []; }
public sealed class SeedLevel { public int Id { get; set; } public string Title { get; set; } = ""; public string Description { get; set; } = ""; public List<string> Objectives { get; set; } = []; public List<SeedLesson> Lessons { get; set; } = []; public List<SeedQuestion> Quiz { get; set; } = []; public List<SeedTask> Tasks { get; set; } = []; }
public sealed class SeedLesson { public string Id { get; set; } = ""; public string Title { get; set; } = ""; public string Summary { get; set; } = ""; public string Body { get; set; } = ""; public string ExampleCode { get; set; } = ""; public string PreparedOutput { get; set; } = ""; public int Minutes { get; set; } public string ConceptTitle { get; set; } = ""; public SeedQuestion Check { get; set; } = new(); }
public sealed class SeedQuestion { public string Prompt { get; set; } = ""; public string? Code { get; set; } public List<string> Options { get; set; } = []; public int Correct { get; set; } public string? Explanation { get; set; } public string? Topic { get; set; } }
public sealed class SeedTask { public string Id { get; set; } = ""; public string Code { get; set; } = ""; public string Kind { get; set; } = ""; public int Order { get; set; } public string Title { get; set; } = ""; public string Description { get; set; } = ""; public string Requirements { get; set; } = ""; public string Input { get; set; } = ""; public string Output { get; set; } = ""; public string Starter { get; set; } = ""; public string Solution { get; set; } = ""; public string Explanation { get; set; } = ""; public string? Verify { get; set; } public List<SeedCase> Tests { get; set; } = []; public List<string> Hints { get; set; } = []; public List<string> Topics { get; set; } = []; }
public sealed class SeedCase { public string Input { get; set; } = ""; public string Output { get; set; } = ""; }

public sealed record SeedReport(int CoursesCreated, int CoursesVerified, List<string> Mismatches, int LevelsAdded = 0);

public static class CurriculumSeeder
{
    public const string OwnerEmail = "curriculum-owner@example.invalid";

    public static SeedFile Load()
    {
        var asm = Assembly.GetExecutingAssembly();
        using var s = asm.GetManifestResourceStream(asm.GetManifestResourceNames().Single(n => n.EndsWith("curriculum-seed.json")))!;
        return JsonSerializer.Deserialize<SeedFile>(s, new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;
    }

    public static string LessonCheckCode(string language, string lessonId) => $"{language}-lesson-{lessonId}";
    public static string LevelQuizCode(string language, int levelId) => $"{language}-level-{levelId}";

    public static async Task<SeedReport> SeedAsync(ApplicationDbContext db, CancellationToken ct = default)
    {
        var seed = Load(); var mismatches = new List<string>(); int created = 0, verified = 0, levelsAdded = 0;
        await using var tx = await db.Database.BeginTransactionAsync(ct);

        // owner of the courses: a system account that has no credentials and can never sign in
        var owner = await db.Users.FirstOrDefaultAsync(u => u.Email == OwnerEmail, ct);
        if (owner is null) { owner = new User { Email = OwnerEmail, FullName = "Curriculum owner (system)", RoleCode = "Admin", AccountStatus = "Enabled", CreatedAtUtc = DateTime.UtcNow }; db.Users.Add(owner); await db.SaveChangesAsync(ct); }

        var known = await db.Languages.ToDictionaryAsync(l => l.Slug, ct);
        foreach (var l in seed.Languages.Where(l => !known.ContainsKey(l.Slug)))
        {
            var row = new Language { Slug = l.Slug, Name = l.Name, Description = l.Description, ContentReadinessCode = l.Ready ? "Ready" : "ComingSoon" };
            db.Languages.Add(row); known[l.Slug] = row;
        }
        foreach (var l in seed.Languages.Where(l => l.Ready && known[l.Slug].ContentReadinessCode == "ComingSoon")) known[l.Slug].ContentReadinessCode = "Ready";   // a language whose path was published later
        await db.SaveChangesAsync(ct);
        foreach (var l in seed.Languages) { var row = known[l.Slug]; if (row.Name != l.Name || (row.ContentReadinessCode == "Ready") != l.Ready) mismatches.Add($"Language {l.Slug}: database differs from the seed."); }

        foreach (var course in seed.Courses)
        {
            var language = known[course.Language];
            var existing = await db.Courses.Include(c => c.Levels).FirstOrDefaultAsync(c => c.Slug == course.Slug, ct);
            if (existing is not null)
            {
                // A published path can grow: levels that exist in the seed but not yet in the database are INSERTED (never changed or removed),
                // but only when every existing level matches the seed, so a course that drifted is reported instead of extended.
                var present = existing.Levels.Select(l => (int)l.SortOrder).ToHashSet();
                var missing = course.Levels.Where(l => !present.Contains(l.Id)).ToList();
                if (missing.Count > 0)
                {
                    var before = await VerifyCourseAsync(db, new SeedCourse { Language = course.Language, Slug = course.Slug, Levels = course.Levels.Where(l => present.Contains(l.Id)).ToList() }, ct);
                    if (before.Count == 0 && missing.Min(l => l.Id) == present.DefaultIfEmpty(0).Max() + 1) { await InsertLevelsAsync(db, course, existing.CourseId, language, missing, ct); levelsAdded += missing.Count; }
                    else mismatches.Add($"{course.Slug}: {missing.Count} new level(s) in the seed were not added because the existing levels differ from the seed or are not consecutive.");
                }
                // Add the new C# practice to existing matching lessons without changing any published lesson or assessment IDs.
                if (course.Language == "csharp" && (await VerifyCourseAsync(db, course, ct, verifyTasks: false)).Count == 0)
                {
                    var levelRows = existing.Levels.ToDictionary(l => (int)l.SortOrder);
                    var topics = await db.Topics.Where(t => t.LanguageId == language.LanguageId).ToDictionaryAsync(t => t.Code, ct);
                    await InsertTasksAsync(db, course.Levels, levelRows, topics, ct);
                }
                verified++; mismatches.AddRange(await VerifyCourseAsync(db, course, ct)); continue;
            }

            var courseRow = new Course { LanguageId = language.LanguageId, Slug = course.Slug, Title = course.Title, Description = course.Description, PublicationStatus = "Published", CreatedByUserId = owner.UserId, CreatedAtUtc = DateTime.UtcNow };
            db.Courses.Add(courseRow); await db.SaveChangesAsync(ct);
            await InsertLevelsAsync(db, course, courseRow.CourseId, language, course.Levels, ct);
            created++;
        }
        await tx.CommitAsync(ct);
        return new SeedReport(created, verified, mismatches, levelsAdded);
    }


    /// <summary>Inserts the given levels (lessons, objectives, lesson checks, level quiz, answer keys, coding tasks) into one course. Insert-only.</summary>
    private static async Task InsertLevelsAsync(ApplicationDbContext db, SeedCourse course, int courseId, Language language, List<SeedLevel> levels, CancellationToken ct)
    {
        var topics = new Dictionary<string, Topic>();
        foreach (var lesson in levels.SelectMany(l => l.Lessons))
        {
            var topic = await db.Topics.FirstOrDefaultAsync(t => t.LanguageId == language.LanguageId && t.Code == lesson.Id, ct) ?? new Topic { LanguageId = language.LanguageId, Code = lesson.Id, Name = lesson.Title };
            if (topic.TopicId == 0) db.Topics.Add(topic);
            topics[lesson.Id] = topic;
        }
        await db.SaveChangesAsync(ct);
        var levelRows = new Dictionary<int, Level>(); var lessonRows = new Dictionary<string, Lesson>();
        foreach (var level in levels)
        {
            var lr = new Level { CourseId = courseId, Title = level.Title, Description = level.Description, SortOrder = (short)level.Id, PublicationStatus = "Published", CreatedAtUtc = DateTime.UtcNow };
            db.Levels.Add(lr); levelRows[level.Id] = lr;
        }
        await db.SaveChangesAsync(ct);
        foreach (var level in levels)
        {
            var lr = levelRows[level.Id];
            for (var i = 0; i < level.Objectives.Count; i++) db.LevelObjectives.Add(new LevelObjective { LevelId = lr.LevelId, ObjectiveNo = (short)(i + 1), ObjectiveText = level.Objectives[i] });
            for (var i = 0; i < level.Lessons.Count; i++)
            {
                var ls = level.Lessons[i];
                var row = new Lesson { LevelId = lr.LevelId, TopicId = topics[ls.Id].TopicId, Slug = ls.Id, Title = ls.Title, Summary = ls.Summary, Body = ls.Body, ExampleCode = ls.ExampleCode, PreparedOutput = ls.PreparedOutput, EstimatedMinutes = (short)ls.Minutes, SortOrder = (short)(i + 1), PublicationStatus = "Published", UpdatedAtUtc = DateTime.UtcNow };
                db.Lessons.Add(row); lessonRows[level.Id + "/" + ls.Id] = row;
            }
        }
        await db.SaveChangesAsync(ct);

        // assessments (inserted as Draft, published once their questions and keys exist)
        var assessments = new List<Assessment>();
        foreach (var level in levels)
        {
            var quiz = new Assessment { LogicalCode = LevelQuizCode(course.Language, level.Id), VersionNo = 1, Kind = "LevelQuiz", ScopeLevelId = levelRows[level.Id].LevelId, Title = LevelQuizCode(course.Language, level.Id), PassPercent = 70, PublicationStatus = "Draft" };
            db.Assessments.Add(quiz); assessments.Add(quiz);
            foreach (var ls in level.Lessons)
            {
                var check = new Assessment { LogicalCode = LessonCheckCode(course.Language, ls.Id), VersionNo = 1, Kind = "LessonCheck", ScopeLessonId = lessonRows[level.Id + "/" + ls.Id].LessonId, Title = LessonCheckCode(course.Language, ls.Id), PassPercent = 100, PublicationStatus = "Draft" };
                db.Assessments.Add(check); assessments.Add(check);
            }
        }
        await db.SaveChangesAsync(ct);
        var byCode = assessments.ToDictionary(a => a.LogicalCode);
        void AddQuestion(Assessment a, SeedQuestion q, int order)
        {
            var qr = new Question { AssessmentId = a.AssessmentId, TopicId = topics[q.Topic!].TopicId, Prompt = q.Prompt, CodeSnippet = q.Code, Explanation = q.Explanation, SortOrder = (short)order };
            for (var j = 0; j < q.Options.Count; j++) qr.QuestionOptions.Add(new QuestionOption { OptionText = q.Options[j], IsCorrect = j == q.Correct, SortOrder = (short)(j + 1) });
            db.Questions.Add(qr);
        }
        foreach (var level in levels)
        {
            for (var i = 0; i < level.Quiz.Count; i++) AddQuestion(byCode[LevelQuizCode(course.Language, level.Id)], level.Quiz[i], i + 1);
            foreach (var ls in level.Lessons) { ls.Check.Topic = ls.Id; AddQuestion(byCode[LessonCheckCode(course.Language, ls.Id)], ls.Check, 1); }
        }
        await db.SaveChangesAsync(ct);
        foreach (var a in assessments) a.PublicationStatus = "Published";
        await db.SaveChangesAsync(ct);

        await InsertTasksAsync(db, levels, levelRows, topics, ct);
    }

    private static async Task InsertTasksAsync(ApplicationDbContext db, List<SeedLevel> levels, Dictionary<int, Level> levelRows, Dictionary<string, Topic> topics, CancellationToken ct)
    {
        // Draft until tests and concept links exist; never update an existing published task.
        var tasks = new List<CodingTask>();
        foreach (var level in levels)
            foreach (var t in level.Tasks)
            {
                if (await db.CodingTasks.AnyAsync(x => x.TaskCode == t.Code && x.VersionNo == 1, ct)) continue;
                var tr = new CodingTask { LevelId = levelRows[level.Id].LevelId, TaskCode = t.Code, VersionNo = 1, TaskKind = t.Kind, Title = t.Title, Description = t.Description, RequirementsText = t.Requirements, StarterCode = t.Starter, SampleInput = t.Input, SampleOutput = t.Output, ReferenceSolution = t.Solution, SolutionExplanation = t.Explanation, VerificationCode = t.Verify, SortOrder = (short)t.Order, PublicationStatus = "Draft" };
                foreach (var topic in t.Topics) tr.Topics.Add(topics[topic]);
                for (var j = 0; j < t.Tests.Count; j++) tr.TaskTestCases.Add(new TaskTestCase { CaseNo = (short)(j + 1), InputText = t.Tests[j].Input, ExpectedOutput = t.Tests[j].Output, IsPublic = true });
                for (var j = 0; j < t.Hints.Count; j++) tr.TaskHints.Add(new TaskHint { HintNo = (short)(j + 1), HintText = t.Hints[j] });
                db.CodingTasks.Add(tr); tasks.Add(tr);
            }
        await db.SaveChangesAsync(ct);
        foreach (var t in tasks) t.PublicationStatus = "Published";
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Compares one existing course with the seed (counts, titles, order, keys, tests). Read-only.</summary>
    public static async Task<List<string>> VerifyCourseAsync(ApplicationDbContext db, SeedCourse course, CancellationToken ct = default, bool verifyTasks = true)
    {
        var diffs = new List<string>(); string at = course.Slug;
        var courseRow = await db.Courses.Include(c => c.Levels).ThenInclude(l => l.Lessons).FirstAsync(c => c.Slug == course.Slug, ct);
        if (courseRow.Levels.Count != course.Levels.Count) diffs.Add($"{at}: {courseRow.Levels.Count} levels in the database, {course.Levels.Count} in the seed.");
        foreach (var level in course.Levels)
        {
            var lr = courseRow.Levels.FirstOrDefault(l => l.SortOrder == level.Id);
            if (lr is null) { diffs.Add($"{at}: level {level.Id} is missing."); continue; }
            if (lr.Title != level.Title) diffs.Add($"{at} level {level.Id}: title differs.");
            var dbLessons = lr.Lessons.OrderBy(l => l.SortOrder).Select(l => l.Slug).ToList();
            if (!dbLessons.SequenceEqual(level.Lessons.Select(l => l.Id))) diffs.Add($"{at} level {level.Id}: lessons or their order differ.");
            foreach (var ls in level.Lessons)
            {
                var lessonRow = lr.Lessons.FirstOrDefault(l => l.Slug == ls.Id);
                if (lessonRow is not null && (lessonRow.Title != ls.Title || lessonRow.Body != ls.Body)) diffs.Add($"{at}/{ls.Id}: lesson text differs.");
                diffs.AddRange(await VerifyKeys(db, LessonCheckCode(course.Language, ls.Id), [ls.Check], $"{at}/{ls.Id} check", ct));
            }
            diffs.AddRange(await VerifyKeys(db, LevelQuizCode(course.Language, level.Id), level.Quiz, $"{at} level {level.Id} quiz", ct));
            if (!verifyTasks) continue;
            foreach (var t in level.Tasks)
            {
                var tr = await db.CodingTasks.Include(x => x.TaskTestCases).Include(x => x.TaskHints).FirstOrDefaultAsync(x => x.TaskCode == t.Code && x.VersionNo == 1, ct);
                if (tr is null) { diffs.Add($"{at}/{t.Id}: coding task is missing."); continue; }
                if (tr.TaskTestCases.Count != t.Tests.Count || !tr.TaskTestCases.OrderBy(c => c.CaseNo).Select(c => c.ExpectedOutput).SequenceEqual(t.Tests.Select(c => c.Output))) diffs.Add($"{at}/{t.Id}: test cases differ.");
                if (tr.ReferenceSolution != t.Solution || tr.StarterCode != t.Starter || tr.TaskKind != t.Kind) diffs.Add($"{at}/{t.Id}: task content differs.");
                if (tr.TaskHints.Count != t.Hints.Count) diffs.Add($"{at}/{t.Id}: hints differ.");
            }
        }
        return diffs;
    }

    private static async Task<List<string>> VerifyKeys(ApplicationDbContext db, string code, List<SeedQuestion> questions, string label, CancellationToken ct)
    {
        var diffs = new List<string>();
        var a = await db.Assessments.Include(x => x.Questions).ThenInclude(q => q.QuestionOptions).FirstOrDefaultAsync(x => x.LogicalCode == code && x.VersionNo == 1, ct);
        if (a is null) { diffs.Add($"{label}: assessment is missing."); return diffs; }
        var qs = a.Questions.OrderBy(q => q.SortOrder).ToList();
        if (qs.Count != questions.Count) { diffs.Add($"{label}: {qs.Count} questions in the database, {questions.Count} in the seed."); return diffs; }
        for (var i = 0; i < qs.Count; i++)
        {
            var opts = qs[i].QuestionOptions.OrderBy(o => o.SortOrder).ToList();
            var correct = opts.FindIndex(o => o.IsCorrect);
            if (qs[i].Prompt != questions[i].Prompt || !opts.Select(o => o.OptionText).SequenceEqual(questions[i].Options) || correct != questions[i].Correct) diffs.Add($"{label} question {i + 1}: prompt, options or answer key differ.");
        }
        if (a.PublicationStatus != "Published") diffs.Add($"{label}: not published.");
        return diffs;
    }
}
