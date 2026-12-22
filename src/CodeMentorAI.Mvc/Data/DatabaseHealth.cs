using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Data;

/// <summary>
/// Recognises "the database server cannot be reached" failures (LocalDB stopped or failed to start, network errors,
/// database offline) so they are reported as 503 database_unavailable with a clear message, not a generic 500.
/// </summary>
/// <summary>
/// LocalDB stops itself a few minutes after its last connection closes, and its next cold start can fail
/// ("SQL Server process failed to start"), which made every request fail. A tiny query every minute keeps it running.
/// </summary>
public sealed class DatabaseKeepAlive(IServiceScopeFactory scopes, ILogger<DatabaseKeepAlive> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        var failing = false;
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(60));
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                await db.Database.ExecuteSqlRawAsync("SELECT 1", stop);
                if (failing) log.LogInformation("Database is reachable again.");
                failing = false;
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { return; }
            catch (Exception e)
            {
                if (!failing) log.LogError("Database keep-alive failed: {Message}. Check that SQL Server (MSSQLSERVER) is running; with LocalDB run restart-localdb.cmd.", e.Message);
                failing = true;
            }
        } while (await timer.WaitForNextTickAsync(stop));
    }
}

public static class DatabaseHealth
{
    public const string UserMessage = "The database is not reachable right now, so nothing was loaded or saved. Please try again in a moment.";

    // Connection-level SQL errors: timeout, network, instance not found, cannot open database, database unavailable, transport errors.
    private static readonly HashSet<int> ConnectionErrors = [-2, -1, 2, 53, 233, 4060, 10053, 10054, 10060, 10061, 40613, 11001];

    public static bool IsUnreachable(Exception? e)
    {
        for (var x = e; x is not null; x = x.InnerException)
            if (x is SqlException s && (s.Class >= 20 || ConnectionErrors.Contains(s.Number))) return true;
        return false;
    }
}
