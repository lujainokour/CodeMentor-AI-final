using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeMentorAI.Mvc.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data;

// Seeds the placement banks (Python 10 questions over 3 assessed levels, JavaScript 12 questions) from Data/Sql/placement-seed.json,
// which tools/extract-placement-seed.cjs reads from the original js/placement-banks.js. Insert-only and repeatable; an existing bank is
// compared, never modified. The schema has no level column on Questions, so each question's topic row encodes its level in its code
// (placement-<language>-l<level>-<slug>), which is exactly the (level, topic) grouping the placement policy scores by.

public sealed class PlacementSeed { public List<PlacementBank> Banks { get; set; } = []; }
public sealed class PlacementBank { public string Language { get; set; } = ""; public int Version { get; set; } public int LevelCount { get; set; } public List<PlacementQuestion> Questions { get; set; } = []; }
public sealed class PlacementQuestion { public string Id { get; set; } = ""; public int Level { get; set; } public string Topic { get; set; } = ""; public string Prompt { get; set; } = ""; public string? Code { get; set; } public List<string> Options { get; set; } = []; public int Correct { get; set; } }

public static class PlacementSeeder
{
    public static PlacementSeed Load()
    {
        var asm = Assembly.GetExecutingAssembly();
        using var s = asm.GetManifestResourceStream(asm.GetManifestResourceNames().Single(n => n.EndsWith("placement-seed.json")))!;
        return JsonSerializer.Deserialize<PlacementSeed>(s, new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;
    }

    private static string Slug(string t) => Regex.Replace(t.ToLowerInvariant(), "[^a-z0-9]+", "-").Trim('-');

    public static async Task<(int Created, List<string> Mismatches)> SeedAsync(ApplicationDbContext db, CancellationToken ct = default)
    {
        int created = 0; var diffs = new List<string>();
        foreach (var bank in Load().Banks)
        {
            var course = await db.Courses.Include(c => c.Language).FirstOrDefaultAsync(c => c.Slug == bank.Language + "-core", ct);
            if (course is null) { diffs.Add($"placement {bank.Language}: its course is missing."); continue; }
            var code = bank.Language + "-placement";
            var existing = await db.Assessments.Include(a => a.Questions).ThenInclude(q => q.QuestionOptions).FirstOrDefaultAsync(a => a.LogicalCode == code && a.VersionNo == bank.Version, ct);
            if (existing is not null)
            {
                var qs = existing.Questions.OrderBy(q => q.SortOrder).ToList();
                if (qs.Count != bank.Questions.Count) { diffs.Add($"placement {bank.Language}: {qs.Count} questions in the database, {bank.Questions.Count} in the seed."); continue; }
                for (var i = 0; i < qs.Count; i++)
                {
                    var opts = qs[i].QuestionOptions.OrderBy(o => o.SortOrder).ToList();
                    if (qs[i].Prompt != bank.Questions[i].Prompt || !opts.Select(o => o.OptionText).SequenceEqual(bank.Questions[i].Options) || opts.FindIndex(o => o.IsCorrect) != bank.Questions[i].Correct) diffs.Add($"placement {bank.Language} question {i + 1}: differs from the seed.");
                }
                if (existing.PublicationStatus != "Published") diffs.Add($"placement {bank.Language}: not published.");
                continue;
            }
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var topics = new Dictionary<string, Topic>();
            foreach (var q in bank.Questions)
            {
                var topicCode = $"placement-{bank.Language}-l{q.Level}-{Slug(q.Topic)}";
                if (topics.ContainsKey(topicCode)) continue;
                var row = await db.Topics.FirstOrDefaultAsync(t => t.LanguageId == course.LanguageId && t.Code == topicCode, ct) ?? new Topic { LanguageId = course.LanguageId, Code = topicCode, Name = q.Topic.Length > 160 ? q.Topic[..160] : q.Topic };
                if (row.TopicId == 0) db.Topics.Add(row);
                topics[topicCode] = row;
            }
            await db.SaveChangesAsync(ct);
            var a = new Assessment { LogicalCode = code, VersionNo = (short)bank.Version, Kind = "Placement", ScopeCourseId = course.CourseId, Title = code, PassPercent = null, PublicationStatus = "Draft" };
            db.Assessments.Add(a); await db.SaveChangesAsync(ct);
            for (var i = 0; i < bank.Questions.Count; i++)
            {
                var q = bank.Questions[i];
                var qr = new Question { AssessmentId = a.AssessmentId, TopicId = topics[$"placement-{bank.Language}-l{q.Level}-{Slug(q.Topic)}"].TopicId, Prompt = q.Prompt, CodeSnippet = q.Code, SortOrder = (short)(i + 1) };
                for (var j = 0; j < q.Options.Count; j++) qr.QuestionOptions.Add(new QuestionOption { OptionText = q.Options[j], IsCorrect = j == q.Correct, SortOrder = (short)(j + 1) });
                db.Questions.Add(qr);
            }
            await db.SaveChangesAsync(ct);
            a.PublicationStatus = "Published"; await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct); created++;
        }
        return (created, diffs);
    }
}
