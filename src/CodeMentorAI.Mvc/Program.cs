using CodeMentorAI.Mvc.Assistant;
using CodeMentorAI.Mvc.Auth;
using CodeMentorAI.Mvc.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

builder.Logging.AddSimpleConsole(o => { o.TimestampFormat = "HH:mm:ss "; o.UseUtcTimestamp = true; });   // timestamps make the log usable for diagnosing sign-in problems
builder.Services.AddHostedService<DatabaseKeepAlive>();   // keeps the connection pool warm and logs when the database becomes unreachable (also stops LocalDB idling out)
builder.Services.AddControllersWithViews(o => o.Filters.Add<ApiModelStateFilter>());
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

// Authentication (cookie session stored in SQL Server, CSRF token, same-origin API checks).
builder.Services.Configure<AuthOptions>(builder.Configuration.GetSection("Auth"));
builder.Services.Configure<FeatureOptions>(builder.Configuration.GetSection("Features"));   // Features:Preview=false hides the browser-only prototype areas
builder.Services.AddSingleton(sp => sp.GetRequiredService<IOptions<AuthOptions>>().Value);
builder.Services.AddSingleton<RateLimiter>();
builder.Services.AddScoped<CurrentSession>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Accessibility.AccessibilityService>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Accessibility.AccessibilityUsageService>();
builder.Services.AddSingleton<CodeMentorAI.Mvc.Accessibility.LocalWhisper>();
builder.Services.AddSingleton<CodeMentorAI.Mvc.Accessibility.RealtimeVoice>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Accessibility.SpeechService>();
builder.Services.AddHttpClient("speech", client => client.Timeout = TimeSpan.FromSeconds(45))
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.Configure<CodeMentorAI.Mvc.Coding.CSharpExecutionOptions>(builder.Configuration.GetSection("Execution:CSharp"));
builder.Services.AddSingleton<CodeMentorAI.Mvc.Coding.RemoteCodeRunner>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Coding.CSharpExecutionService>();
builder.Services.AddHttpClient("code-execution", client => client.Timeout = TimeSpan.FromSeconds(10))
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
// The mailbox and the PayPal Sandbox keys are set up with setup-email.cmd and setup-paypal.cmd, which save them outside the project. Picked up without a restart.
if (builder.Environment.IsDevelopment())
{
    var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".codementor");
    Directory.CreateDirectory(folder);
    var files = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(folder);
    builder.Configuration.AddJsonFile(files, "email.json", optional: true, reloadOnChange: true).AddJsonFile(files, "paypal.json", optional: true, reloadOnChange: true);
}
builder.Services.Configure<EmailOptions>(builder.Configuration.GetSection("Email"));
builder.Services.AddSingleton<IEmailSender, SmtpEmailSender>();
builder.Services.AddScoped<PasswordResetService>();

// AI assistant: the provider key comes from server configuration (environment variable GEMINI_API_KEY or user-secrets), never from the browser.
builder.Services.AddHttpClient("model").ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
// Ask CodeMentor: the CodeMentor model (AI/assistant_*.onnx, trained in training/assistant) answers by default, on this server.
// Gemini/OpenAI stay in the code for comparison only: set Assistant:Provider = "gemini" to use them.
// "local-llm" (default): classifiers + retrieval + the fine-tuned CodeMentor LLM (AI/llm) writing the answer; "local": classifiers + retrieval only.
var assistantProvider = builder.Configuration["Assistant:Provider"] ?? "local-llm";
if (assistantProvider.Equals("gemini", StringComparison.OrdinalIgnoreCase)) builder.Services.AddSingleton<IModelClient, ModelClient>();
else
{
    builder.Services.AddSingleton<LocalModels>();
    if (assistantProvider.Equals("local-llm", StringComparison.OrdinalIgnoreCase))
    {
        builder.Services.AddSingleton<LocalLlm>();
        builder.Services.AddSingleton<IModelClient>(sp => new LocalModelClient(sp.GetRequiredService<LocalModels>(), sp.GetRequiredService<LocalLlm>(), sp.GetRequiredService<ILogger<LocalModelClient>>()));
    }
    else builder.Services.AddSingleton<IModelClient>(sp => new LocalModelClient(sp.GetRequiredService<LocalModels>()));
}
builder.Services.AddSingleton<AssistantService>();
builder.Services.AddScoped<AssistantTools>();
builder.Services.AddScoped<AssistantLiveData>();
builder.Services.AddSingleton<ImageText>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Mentoring.MentoringService>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Teaching.PlatformService>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Services.ServicesService>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Companies.CompanyService>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Admin.AdminService>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Student.InternshipLedger>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Student.PlacementLedger>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Student.LearningLedger>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Student.StudentRecordsService>();

// Learning insights: ONNX risk model + BKT topic mastery (Insights/), study time and study plans. See docs/ai-model.md.
builder.Services.AddSingleton<CodeMentorAI.Mvc.Insights.RiskModel>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Insights.InsightsService>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Insights.StudyService>();
// CliQ payments through the JoPACC Open Banking sandbox (see docs/payments.md). Off when JoPacc:Enabled is false.
builder.Services.Configure<CodeMentorAI.Mvc.Payments.JoPaccOptions>(builder.Configuration.GetSection("JoPacc"));
builder.Services.AddHttpClient<CodeMentorAI.Mvc.Payments.IPaymentGateway, CodeMentorAI.Mvc.Payments.JoPaccGateway>((sp, client) =>
{
    var o = sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<CodeMentorAI.Mvc.Payments.JoPaccOptions>>().Value;
    if (Uri.TryCreate(o.BaseUrl, UriKind.Absolute, out var baseUrl) && baseUrl.Scheme == Uri.UriSchemeHttps) client.BaseAddress = baseUrl;
    client.Timeout = TimeSpan.FromSeconds(Math.Clamp(o.TimeoutSeconds, 5, 120));
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddScoped<CodeMentorAI.Mvc.Payments.PaymentService>();
// PayPal Sandbox. Off until PayPal:ClientId and PayPal:Secret are set.
builder.Services.Configure<CodeMentorAI.Mvc.Payments.PayPalOptions>(builder.Configuration.GetSection("PayPal"));
builder.Services.AddHttpClient<CodeMentorAI.Mvc.Payments.IPayPalGateway, CodeMentorAI.Mvc.Payments.PayPalGateway>(client =>
{
    client.BaseAddress = new Uri(CodeMentorAI.Mvc.Payments.PayPalGateway.SandboxUrl);
    client.Timeout = TimeSpan.FromSeconds(30);
});
builder.Services.AddScoped<CodeMentorAI.Mvc.Payments.PayPalPayments>();
builder.Services.AddScoped<CodeMentorAI.Mvc.Notifications.NotificationService>();
builder.Services.AddHostedService<CodeMentorAI.Mvc.Insights.InsightsRefresher>();

var app = builder.Build();
// Say once at startup whether Ask CodeMentor can answer (the key itself is never logged).
if (app.Services.GetRequiredService<IModelClient>() is LocalModelClient)
    app.Logger.LogInformation("Ask CodeMentor is ON: CodeMentor model (local ONNX, version {Version}){Llm}. No internet or API key needed.", app.Services.GetRequiredService<LocalModels>().Version,
        app.Services.GetRequiredService<IModelClient>() is LocalModelClient { Generative: true } ? " + fine-tuned CodeMentor LLM (AI/llm, loads on the first question)"
        : assistantProvider.Equals("local-llm", StringComparison.OrdinalIgnoreCase) ? " (LLM files not found in AI/llm: run training/assistant/llm/train_llm.cmd and export_llm.cmd; retrieval answers are used)" : "");
else if (app.Services.GetRequiredService<IModelClient>() is ModelClient aiModel)
{
    var described = aiModel.Describe();
    if (described.Length > 0) app.Logger.LogInformation("Ask CodeMentor is ON: {Model}.", described);
    else app.Logger.LogWarning("Ask CodeMentor is OFF: no Gemini:ApiKey (or GEMINI_API_KEY / OPENAI_API_KEY + OPENAI_MODEL) found. User secrets are read only when ASPNETCORE_ENVIRONMENT=Development.");
}

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler(errorApp => errorApp.Run(async context =>
    {
        var error = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>()?.Error;
        var unreachable = DatabaseHealth.IsUnreachable(error);
        context.Response.StatusCode = unreachable ? StatusCodes.Status503ServiceUnavailable : StatusCodes.Status500InternalServerError;
        await context.Response.WriteAsync(unreachable ? DatabaseHealth.UserMessage : "Something went wrong on the server. Please try again.");
    }));
    app.UseHsts();
}

app.UseHttpsRedirection();
app.UseMiddleware<LegacyHtmlUrls>();   // /x.html -> /x
app.UseRouting();
app.UseMiddleware<ApiSecurityMiddleware>();
app.UseMiddleware<SessionMiddleware>();
app.UseAuthorization();

app.MapStaticAssets();
app.MapControllers();

// Account tools (command line only, never a web endpoint): create the first Admin, or dry-run/import legacy accounts. See Auth/AccountTools.cs.
if (args.Contains("--create-admin")) return await AccountTools.CreateAdminAsync(app.Services, args);
if (args.Contains("--import-legacy-accounts")) return await AccountTools.ImportLegacyAsync(app.Services, args);

// Curriculum seed: insert-only and repeatable (see Data/CurriculumSeeder.cs). Runs at startup in Development, or on demand with --seed-curriculum.
if (args.Contains("--seed-curriculum") || app.Configuration.GetValue("Curriculum:SeedOnStartup", app.Environment.IsDevelopment()))
{
    using var scope = app.Services.CreateScope();
    var seedDb = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    SeedReport report;
    try { report = await CurriculumSeeder.SeedAsync(seedDb); }
    catch (Exception e) when (DatabaseHealth.IsUnreachable(e))
    {
        app.Logger.LogCritical("The database cannot be reached, so the app cannot start. Check that the SQL Server service (MSSQLSERVER) is running (services.msc), or if you use LocalDB run restart-localdb.cmd, then start the app again. Details: {Message}", e.Message);
        return 3;
    }
    var placement = await PlacementSeeder.SeedAsync(seedDb);
    report.Mismatches.AddRange(placement.Mismatches);
    app.Logger.LogInformation("Placement seed: {Created} bank(s) created.", placement.Created);
    app.Logger.LogInformation("Curriculum seed: {Created} course(s) created, {Verified} already present and compared, {LevelsAdded} new level(s) added to existing courses, {Mismatches} mismatch(es).", report.CoursesCreated, report.CoursesVerified, report.LevelsAdded, report.Mismatches.Count);
    foreach (var m in report.Mismatches) app.Logger.LogWarning("Curriculum mismatch: {Mismatch}", m);
    if (args.Contains("--seed-curriculum")) return report.Mismatches.Count == 0 ? 0 : 2;
}

// Controlled import of the browser records already stored in StudentRecords into the relational learning tables (insert-only, see Student/StudentImport.cs).
if (args.Contains("--import-student-records"))
{
    var (lines, problems) = await CodeMentorAI.Mvc.Student.StudentImport.RunAsync(app.Services);
    foreach (var l in lines) Console.WriteLine($"IMPORT {l.Email} [{l.Language}] claimed lessons/attempts/tasks {l.ClaimedLessons}/{l.ClaimedAttempts}/{l.ClaimedTasks} -> added lessons {l.Lessons}, quizzes {l.Quizzes}, tasks {l.Tasks}, skipped {l.Skipped}");
    foreach (var l in lines) foreach (var s in l.Skips) Console.WriteLine($"SKIP   {l.Email} [{l.Language}] {s}");
    foreach (var pr in problems) Console.WriteLine($"PROBLEM {pr}");
    return problems.Count == 0 ? 0 : 3;
}

if (!app.Environment.IsEnvironment("Testing") && app.Configuration.GetValue("Speech:WarmUp", true))
{
    _ = Task.Run(() => app.Services.GetRequiredService<CodeMentorAI.Mvc.Accessibility.LocalWhisper>().WarmUp());
    if (app.Services.GetService<LocalLlm>() is { UsesOllama: true } llm) _ = Task.Run(llm.WarmUpAsync);
}

app.Run();
return 0;

public partial class Program { }   // lets the test project start the app with WebApplicationFactory
