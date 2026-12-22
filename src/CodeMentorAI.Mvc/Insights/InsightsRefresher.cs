namespace CodeMentorAI.Mvc.Insights;

/// <summary>Refreshes every student's insight snapshot in the background (Insights:RefreshMinutes, default 360; 0 turns it off).</summary>
public sealed class InsightsRefresher(IServiceScopeFactory scopes, IConfiguration config, ILogger<InsightsRefresher> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        var minutes = config.GetValue("Insights:RefreshMinutes", 360);
        if (minutes <= 0) return;
        try { await Task.Delay(TimeSpan.FromMinutes(1), stop); } catch (OperationCanceledException) { return; }
        while (!stop.IsCancellationRequested)
        {
            try
            {
                using var scope = scopes.CreateScope();
                var count = await scope.ServiceProvider.GetRequiredService<InsightsService>().RefreshAsync(null, stop);
                log.LogInformation("Student insights refreshed for {Count} students.", count);
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { return; }
            catch (Exception e) { log.LogWarning(e, "Student insights refresh failed; it will run again later."); }
            try { await Task.Delay(TimeSpan.FromMinutes(minutes), stop); } catch (OperationCanceledException) { return; }
        }
    }
}
