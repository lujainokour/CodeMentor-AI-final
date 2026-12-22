using System.Text.Json;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using CodeMentorAI.Mvc.Data.Entities;
using CodeMentorAI.Mvc.Student;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Coding;
public sealed record CSharpExecuteRequest(string TaskId, string Code, string? Input, bool Submit);
public sealed record CSharpCaseResult(bool Passed, string? Input, string? Expected, string? Output, string? Error);
public sealed record CSharpExecuteResult(string Output, string? Error, bool? Passed, int? SubmissionId, IReadOnlyList<CSharpCaseResult> Cases, string Runtime);

public sealed class CSharpExecutionService(ApplicationDbContext db, LearningLedger ledger, RemoteCodeRunner runner)
{
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<int, DateTime> Recent = new();
    private static readonly SemaphoreSlim Capacity = new(4, 4);
    public async Task<CSharpExecuteResult> ExecuteAsync(int userId, CSharpExecuteRequest request, CancellationToken ct)
    {
        if (request is null || string.IsNullOrWhiteSpace(request.TaskId) || request.TaskId.Length > 73 || string.IsNullOrWhiteSpace(request.Code) || request.Code.Length > 100000 || (request.Input?.Length ?? 0) > 20000)
            throw new ApiException(400, "invalid_code", "Provide a task, code and bounded input.");
        if (!runner.IsConfigured) throw RemoteCodeRunner.Unavailable();
        var now = DateTime.UtcNow;
        // Atomically reserve a per-student interval, including concurrent requests.
        while (true)
        {
            if (Recent.TryGetValue(userId, out var previous))
            {
                if (now - previous < TimeSpan.FromSeconds(3)) throw new ApiException(429, "execution_rate_limit", "Wait before executing again.");
                if (Recent.TryUpdate(userId, now, previous)) break;
            }
            else if (Recent.TryAdd(userId, now)) break;
        }
        if (Recent.Count > 10000) foreach (var old in Recent.Where(x => now - x.Value > TimeSpan.FromMinutes(10))) Recent.TryRemove(old);
        if (!await Capacity.WaitAsync(0, ct)) throw new ApiException(429, "execution_busy", "The runner is busy.");
        try { return await ExecuteOwnedAsync(userId, request, ct); }
        finally { Capacity.Release(); }
    }
    private async Task<CSharpExecuteResult> ExecuteOwnedAsync(int userId, CSharpExecuteRequest request, CancellationToken ct)
    {
        var task = await db.CodingTasks.AsNoTracking().Include(t => t.TaskTestCases).Include(t => t.Level).ThenInclude(l => l.Course)
            .SingleOrDefaultAsync(t => t.TaskCode == "csharp:" + request.TaskId && t.PublicationStatus == "Published" && t.Level.PublicationStatus == "Published" && t.Level.Course.PublicationStatus == "Published" && t.Level.Course.Slug == "csharp-core", ct)
            ?? throw new ApiException(404, "unknown_task", "The C# task is unavailable.");
        var snapshot = await ledger.SnapshotAsync(userId, "csharp", ct);
        if (snapshot?["levels"]?.AsArray().Any(l => l?["id"]?.GetValue<int>() == task.Level.SortOrder && l?["available"]?.GetValue<bool>() == true) != true)
            throw new ApiException(403, "level_locked", "Complete earlier levels first.");
        if (!await db.StudentProfiles.AnyAsync(p => p.UserId == userId, ct)) throw new ApiException(409, "onboarding_required", "Choose your learning preferences first.");
        await ledger.SaveDraftAsync(userId, "csharp", request.TaskId, JsonSerializer.Serialize(new { version = 1, taskId = request.TaskId, code = request.Code, input = request.Input ?? "", updatedAt = DateTime.UtcNow }), ct);
        var enrollment = await db.Enrollments.SingleAsync(e => e.StudentId == userId && e.CourseId == task.Level.CourseId, ct);
        if (enrollment.ParticipationStatus != "Active") throw new ApiException(403, "enrollment_inactive", "An active enrollment is required.");
        if (!request.Submit)
        {
            var run = await runner.ExecuteAsync(request.Code, request.Input ?? "", ct);
            return new(run.Output, run.Error, null, null, [], run.Runtime);
        }
        var tests = task.TaskTestCases.OrderBy(t => t.CaseNo).ToList();
        if (tests.Count is < 1 or > 8) throw new ApiException(503, "execution_unavailable", "This task needs between one and eight server test cases.");
        var runtime = await runner.VerifyAsync(ct);
        var submission = new CodeSubmission { EnrollmentId = enrollment.EnrollmentId, TaskId = task.TaskId, CodeText = request.Code, SubmittedAtUtc = DateTime.UtcNow, EvaluationStatus = "Pending", ExecutionEnvironment = "remote-isolated-judge0", RuntimeVersion = runtime[..Math.Min(80, runtime.Length)], EvaluatorVersion = "csharp-server-v1", EvidenceOrigin = "server" };
        db.CodeSubmissions.Add(submission); await db.SaveChangesAsync(ct);
        submission.EvaluationStatus = "Running"; await db.SaveChangesAsync(ct);
        var cases = new List<CSharpCaseResult>(); string? error = null; var output = "";
        try
        {
            foreach (var test in tests)
            {
                var result = await runner.ExecuteAsync(request.Code, test.InputText, ct);
                var passed = result.Error is null && result.Output == test.ExpectedOutput;
                db.SubmissionTestResults.Add(new SubmissionTestResult { SubmissionId = submission.SubmissionId, TaskId = task.TaskId, TestCaseId = test.TestCaseId, Passed = passed, ActualOutput = result.Output, ErrorText = result.Error, ExecutionStatus = result.Error is null ? "Success" : result.TimedOut ? "Timeout" : "RuntimeError" });
                await db.SaveChangesAsync(ct);
                cases.Add(new(passed, test.IsPublic ? test.InputText : null, test.IsPublic ? test.ExpectedOutput : null, test.IsPublic ? result.Output : null, test.IsPublic ? result.Error : null));
                if (test.IsPublic) output = result.Output;
                error ??= result.Error is null ? null : "C# compilation or execution failed.";
            }
            submission.EvaluationStatus = error is null ? "Completed" : "Error";
            submission.EvaluationError = error; submission.FinishedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
        }
        catch
        {
            // Preserve the SQL lifecycle even when the client disconnects; never run anything locally.
            submission.EvaluationStatus = "Error"; submission.EvaluationError = "Remote execution interrupted or unavailable."; submission.FinishedAtUtc = DateTime.UtcNow;
            using var cleanup = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            await db.SaveChangesAsync(cleanup.Token);
            throw;
        }
        return new(output, error, cases.All(c => c.Passed), submission.SubmissionId, cases, runtime);
    }
}

