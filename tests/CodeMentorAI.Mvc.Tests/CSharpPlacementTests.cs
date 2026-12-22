using System.Net;
using System.Text.Json;
using CodeMentorAI.Mvc.Data;

namespace CodeMentorAI.Mvc.Tests;

// A separate disposable database keeps curriculum fixtures out of the existing shared regression fixture.
public sealed class CSharpPlacementTests(AppFactory app) : IClassFixture<AppFactory>
{
    [Fact]
    public async Task Csharp_placement_is_server_graded_and_mode_switching_preserves_its_records()
    {
        await app.WithDb(async db =>
        {
            var curriculum = await CurriculumSeeder.SeedAsync(db);
            Assert.Empty(curriculum.Mismatches);
            var placement = await PlacementSeeder.SeedAsync(db);
            Assert.Empty(placement.Mismatches);
            var repeat = await PlacementSeeder.SeedAsync(db);
            Assert.Equal(0, repeat.Created);
            Assert.Empty(repeat.Mismatches);
            return true;
        });
        var email = await app.RegisterConfirmedStudentAsync(); var client = app.NewClient();
        Assert.Equal(HttpStatusCode.OK, (await client.LoginAsync(email)).Status);
        async Task<Reply> Put(string key, object value) => await client.PutAsync("/api/student/records/" + key, new { value = JsonSerializer.Serialize(value) });
        Assert.Equal(HttpStatusCode.OK, (await Put("codementor-demo-onboarding", new { language = "csharp", experience = "basics", goal = "foundations" })).Status);
        var bank = PlacementSeeder.Load().Banks.Single(x => x.Language == "csharp");
        var id = "placement-" + Guid.NewGuid();
        Assert.Equal(HttpStatusCode.OK, (await Put("csharp:codementor-demo-placement", new
        {
            version = 1, id, revision = 1, languageId = "csharp", bankVersion = bank.Version,
            status = "submitted", currentQuestion = 8, answers = bank.Questions.Select(x => x.Correct).ToArray(),
            startedAt = DateTime.UtcNow.AddMinutes(-5), submittedAt = DateTime.UtcNow
        })).Status);
        Assert.Equal(HttpStatusCode.OK, (await Put("csharp:codementor-demo-placement-choice", new
        {
            version = 1, ruleVersion = 1, languageId = "csharp", bankVersion = bank.Version,
            startLevel = 3, mode = "recommended", attemptId = id, selectedAt = DateTime.UtcNow
        })).Status);
        var before = (await client.GetAsync("/api/student/records")).Body!.ToJsonString();
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsync("/api/accessibility/preferences", new
        {
            learningMode = "accessible", interactionLanguage = "ar", narrationEnabled = false,
            speechRate = 1, symbolVerbosity = "detailed", revision = 0
        })).Status);
        Assert.Equal(before, (await client.GetAsync("/api/student/records")).Body!.ToJsonString());
        var progress = (await client.GetAsync("/api/student/learning/csharp/progress")).Body!;
        Assert.Equal(2, progress["levels"]!.AsArray().Count(x => x!["placedOut"]!.GetValue<bool>()));
        Assert.False(progress["pathCompleted"]!.GetValue<bool>());
    }
}
