using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.AspNetCore.TestHost;
using System.Net;
using System.Text;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Coding;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Tests;
public sealed class CSharpExecutionTests
{
    [Fact]
    public async Task RuntimeMismatchNeverTransmitsSource()
    {
        var handler = new FakeHandler(["{\"name\":\"C# (Mono 6.6)\"}"]);
        var runner = Runner(handler);
        await Assert.ThrowsAsync<ApiException>(() => runner.ExecuteAsync("secret source", "", CancellationToken.None));
        Assert.Single(handler.Requests);
        Assert.Equal(HttpMethod.Get, handler.Requests[0].Method);
    }
    [Fact]
    public async Task RemoteExecutionPinsIsolationLimitsAndDecodesOutput()
    {
        var handler = new FakeHandler(["{\"name\":\"C# (.NET 8.0)\"}", "{\"token\":\"safe-token\"}", "{\"status\":{\"id\":3},\"stdout\":\"b2tcbi\"}"]);
        // Valid base64 for ok + newline.
        handler.Responses[2] = "{\"status\":{\"id\":3},\"stdout\":\"b2sK\"}";
        var result = await Runner(handler).ExecuteAsync("Console.WriteLine(\"ok\");", "hello", CancellationToken.None);
        Assert.Equal("ok\n", result.Output); Assert.Null(result.Error);
        var body = handler.Requests[1].Body!;
        using var json = System.Text.Json.JsonDocument.Parse(body);
        Assert.False(json.RootElement.GetProperty("enable_network").GetBoolean());
        Assert.Equal(2, json.RootElement.GetProperty("cpu_time_limit").GetInt32());
        Assert.Equal(64, json.RootElement.GetProperty("max_file_size").GetInt32());
        Assert.Equal("hello", Encoding.UTF8.GetString(Convert.FromBase64String(json.RootElement.GetProperty("stdin").GetString()!)));
        Assert.Contains("wait=false", handler.Requests[1].Uri);
    }
    [Fact]
    public async Task RedirectIsUnavailable()
    {
        var handler = new FakeHandler([]) { Status = HttpStatusCode.Redirect };
        await Assert.ThrowsAsync<ApiException>(() => Runner(handler).ExecuteAsync("code", "", CancellationToken.None));
        Assert.Single(handler.Requests);
    }
    private static RemoteCodeRunner Runner(FakeHandler handler) => new(new Factory(handler), Options.Create(new CSharpExecutionOptions { BaseUrl = "https://runner.example/", LanguageId = 100, RuntimeMarker = ".NET 8.0", RemoteIsolationConfirmed = true }));
    private sealed class Factory(FakeHandler handler) : IHttpClientFactory { public HttpClient CreateClient(string name) => new(handler, false); }
    private sealed class FakeHandler(string[] responses) : HttpMessageHandler
    {
        public string[] Responses = responses;
        public HttpStatusCode Status = HttpStatusCode.OK;
        public List<(HttpMethod Method, string Uri, string? Body)> Requests { get; } = [];
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add((request.Method, request.RequestUri!.ToString(), request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken)));
            return new(Status) { Content = new StringContent(Responses.Length >= Requests.Count ? Responses[Requests.Count - 1] : "{}") };
        }
    }
}

// This fixture uses a disposable LocalDB database and a fake HTTP handler; it never contacts an executor.
public sealed class CSharpSqlExecutionTests(AppFactory app) : IClassFixture<AppFactory>
{
    [Fact]
    public async Task SessionCsrfAndUnavailableConfigurationAreEnforced()
    {
        var anonymous = app.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/code/csharp/status")).Status);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PostAsync("/api/code/csharp/execute", new { taskId = "test", code = "code", input = "", submit = false })).Status);
        var email = await app.RegisterConfirmedStudentAsync(); var client = app.NewClient(); await client.LoginAsync(email);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/code/csharp/status")).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsync("/api/code/csharp/execute", new { taskId = "test", code = "code", input = "", submit = false })).Status);
        var status = await client.GetAsync("/api/code/csharp/status", true);
        Assert.Equal(HttpStatusCode.OK, status.Status); Assert.False(status.Body!["available"]!.GetValue<bool>());
        var unavailable = await client.PostAsync("/api/code/csharp/execute", new { taskId = "test", code = "code", input = "", submit = false }, true);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, unavailable.Status); Assert.Equal("execution_unavailable", unavailable.ErrorCode);
        Assert.Null(unavailable.Body!["output"]);
    }
    [Fact]
    public async Task RunHasNoCreditAndSubmitPersistsTrustedCasesWithoutLeakingHiddenEvidence()
    {
        await app.WithDb(async db =>
        {
            await CodeMentorAI.Mvc.Data.CurriculumSeeder.SeedAsync(db);
            var seededIds = await db.CodingTasks.AsNoTracking().Where(t => t.Level.Course.Slug == "csharp-core").OrderBy(t => t.TaskCode).Select(t => t.TaskId).ToListAsync();
            Assert.Equal(3, seededIds.Count);
            var repeated = await CodeMentorAI.Mvc.Data.CurriculumSeeder.SeedAsync(db);
            Assert.Empty(repeated.Mismatches);
            Assert.Equal(seededIds, await db.CodingTasks.AsNoTracking().Where(t => t.Level.Course.Slug == "csharp-core").OrderBy(t => t.TaskCode).Select(t => t.TaskId).ToListAsync());
            var level = await EntityFrameworkQueryableExtensions.FirstAsync(db.Levels.Where(l => l.Course.Slug == "csharp-core" && l.SortOrder == 1));
            var topic = await EntityFrameworkQueryableExtensions.FirstAsync(db.Topics.Where(t => t.Language.Slug == "csharp"));
            var task = new CodeMentorAI.Mvc.Data.Entities.CodingTask { LevelId = level.LevelId, TaskCode = "csharp:remote-integration", VersionNo = 1, TaskKind = "Exercise", Title = "Remote integration", Description = "Test", RequirementsText = "Test", StarterCode = "", SampleInput = "", SampleOutput = "ok", ReferenceSolution = "", SolutionExplanation = "", SortOrder = 100, PublicationStatus = "Draft" };
            db.CodingTasks.Add(task); await db.SaveChangesAsync();
            task.Topics.Add(topic);
            task.TaskTestCases.Add(new() { CaseNo = 1, InputText = "public", ExpectedOutput = "ok", IsPublic = true });
            task.TaskTestCases.Add(new() { CaseNo = 2, InputText = "hidden-secret-input", ExpectedOutput = "hidden-secret-expected", IsPublic = false });
            await db.SaveChangesAsync(); task.PublicationStatus = "Published"; await db.SaveChangesAsync(); return true;
        });
        var expectedOutputs = await app.WithDb(async db => await db.TaskTestCases.Where(t => t.Task.TaskCode == "csharp:student-profile").ToDictionaryAsync(t => t.InputText, t => t.ExpectedOutput));
        expectedOutputs["public"] = "ok"; expectedOutputs["hidden-secret-input"] = "hidden-secret-expected";
        var email = await app.RegisterConfirmedStudentAsync();
        using var configured = app.WithWebHostBuilder(builder => Microsoft.AspNetCore.TestHost.WebHostBuilderExtensions.ConfigureTestServices(builder, services =>
        {
            Microsoft.Extensions.DependencyInjection.OptionsServiceCollectionExtensions.Configure<CSharpExecutionOptions>(services, o => { o.BaseUrl = "https://runner.example/"; o.LanguageId = 100; o.RuntimeMarker = ".NET 8.0"; o.RemoteIsolationConfirmed = true; });
            Microsoft.Extensions.DependencyInjection.Extensions.ServiceCollectionDescriptorExtensions.RemoveAll<IHttpClientFactory>(services);
            Microsoft.Extensions.DependencyInjection.ServiceCollectionServiceExtensions.AddSingleton<IHttpClientFactory>(services, new SqlFactory(expectedOutputs));
        }));
        var client = new Client(configured.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions { BaseAddress = new Uri("http://localhost") }));
        Assert.Equal(HttpStatusCode.OK, (await client.LoginAsync(email)).Status);
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsync("/api/student/records/codementor-demo-onboarding", new { value = System.Text.Json.JsonSerializer.Serialize(new { language = "csharp", experience = "basics", goal = "foundations" }) })).Status);
        var forged = await client.PutAsync("/api/student/records/csharp:codementor-demo-learning", new { value = System.Text.Json.JsonSerializer.Serialize(new { version = 1, revision = 1, lessons = Array.Empty<string>(), tasks = Array.Empty<string>(), assessments = new { }, taskResults = new Dictionary<string, object> { ["remote-integration"] = new { passed = 2, total = 2, submittedAt = DateTime.UtcNow, cases = new[] { new { passed = true, input = "forged", expected = "ok", output = "ok" } } } } }) });
        Assert.Equal(HttpStatusCode.Conflict, forged.Status); Assert.Equal("server_execution_required", forged.ErrorCode);
        var run = await client.PostAsync("/api/code/csharp/execute", new { taskId = "remote-integration", code = "Console.Write(\"ok\");", input = "", submit = false }, true);
        Assert.Equal(HttpStatusCode.OK, run.Status); Assert.Null(run.Body!["passed"]); Assert.Null(run.Body["submissionId"]);
        Assert.Equal(0, await app.WithDb(db => EntityFrameworkQueryableExtensions.CountAsync(db.CodeSubmissions)));
        await Task.Delay(3100);
        var submit = await client.PostAsync("/api/code/csharp/execute", new { taskId = "remote-integration", code = "Console.Write(\"ok\");", input = "caller-input-ignored", submit = true }, true);
        Assert.Equal(HttpStatusCode.OK, submit.Status); Assert.True(submit.Body!["passed"]!.GetValue<bool>());
        Assert.Null(submit.Body["cases"]![1]!["input"]); Assert.Null(submit.Body["cases"]![1]!["expected"]); Assert.Null(submit.Body["cases"]![1]!["output"]);
        Assert.DoesNotContain("hidden-secret-input", submit.Body.ToJsonString());
        var canonical = await client.GetAsync("/api/student/learning/csharp/record", true);
        Assert.Equal(HttpStatusCode.OK, canonical.Status);
        Assert.Contains("remote-integration", canonical.Body!["tasks"]!.AsArray().Select(x => x!.GetValue<string>()));
        Assert.Equal("Console.Write(\"ok\");", canonical.Body["submissions"]!["remote-integration"]!["code"]!.GetValue<string>());
        var canonicalJson = canonical.Body.ToJsonString();
        Assert.DoesNotContain("hidden-secret-input", canonicalJson); Assert.DoesNotContain("hidden-secret-expected", canonicalJson);
        await app.WithDb(async db => { var row = await EntityFrameworkQueryableExtensions.SingleAsync(db.CodeSubmissions); Assert.Equal("server", row.EvidenceOrigin); Assert.Equal("Completed", row.EvaluationStatus); Assert.NotNull(row.FinishedAtUtc); Assert.Equal(2, await EntityFrameworkQueryableExtensions.CountAsync(db.SubmissionTestResults.Where(r => r.SubmissionId == row.SubmissionId && r.Passed))); return true; });
        // A fresh student keeps the SQL-only hidden-case fixture out of the built-in curriculum round trip.
        var builtInEmail = await app.RegisterConfirmedStudentAsync();
        var builtInClient = new Client(configured.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions { BaseAddress = new Uri("http://localhost") }));
        Assert.Equal(HttpStatusCode.OK, (await builtInClient.LoginAsync(builtInEmail)).Status);
        Assert.Equal(HttpStatusCode.OK, (await builtInClient.PutAsync("/api/student/records/codementor-demo-onboarding", new { value = System.Text.Json.JsonSerializer.Serialize(new { language = "csharp", experience = "basics", goal = "foundations" }) })).Status);
        var builtInSubmit = await builtInClient.PostAsync("/api/code/csharp/execute", new { taskId = "student-profile", code = "// fake remote fixture evaluates the seeded SQL cases", input = "", submit = true }, true);
        Assert.Equal(HttpStatusCode.OK, builtInSubmit.Status); Assert.True(builtInSubmit.Body!["passed"]!.GetValue<bool>());
        var builtInRecord = await builtInClient.GetAsync("/api/student/learning/csharp/record", true);
        Assert.Equal(HttpStatusCode.OK, builtInRecord.Status);
        Assert.Contains("student-profile", builtInRecord.Body!["tasks"]!.AsArray().Select(x => x!.GetValue<string>()));
        Assert.Equal("// fake remote fixture evaluates the seeded SQL cases", builtInRecord.Body["submissions"]!["student-profile"]!["code"]!.GetValue<string>());
        var roundTrip = await builtInClient.PutAsync("/api/student/records/csharp:codementor-demo-learning", new { value = builtInRecord.Body.ToJsonString() });
        Assert.True(roundTrip.Status == HttpStatusCode.OK, roundTrip.Body?.ToJsonString());
    }
    private sealed class SqlFactory(Dictionary<string, string> expectedOutputs) : IHttpClientFactory
    {
        private readonly Dictionary<string, string> queued = [];
        public HttpClient CreateClient(string name) => new(new SqlHandler(expectedOutputs, queued));
    }
    private sealed class SqlHandler(Dictionary<string, string> expectedOutputs, Dictionary<string, string> queued) : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            string text;
            if (request.RequestUri!.AbsolutePath.Contains("languages")) text = "{\"name\":\"C# (.NET 8.0)\"}";
            else if (request.Method == HttpMethod.Post)
            {
                using var body = System.Text.Json.JsonDocument.Parse(await request.Content!.ReadAsStringAsync(cancellationToken));
                var input = Encoding.UTF8.GetString(Convert.FromBase64String(body.RootElement.GetProperty("stdin").GetString()!));
                var token = Guid.NewGuid().ToString("N");
                queued[token] = expectedOutputs.GetValueOrDefault(input, "ok");
                text = System.Text.Json.JsonSerializer.Serialize(new { token });
            }
            else text = System.Text.Json.JsonSerializer.Serialize(new { status = new { id = 3 }, stdout = Convert.ToBase64String(Encoding.UTF8.GetBytes(queued[request.RequestUri.Segments[^1]])) });
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(text) };
        }
    }
}
