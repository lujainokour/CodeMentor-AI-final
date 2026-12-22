using System.Net;
using CodeMentorAI.Mvc.Accessibility;
using Microsoft.EntityFrameworkCore;

namespace CodeMentorAI.Mvc.Tests;

[Collection("app")]
public sealed class AccessibilityPreferencesTests(AppFactory app)
{
    private const string Path = "/api/accessibility/preferences";
    private static object Values(string mode = "accessible", string language = "ar", int revision = 0) =>
        new { learningMode = mode, interactionLanguage = language, narrationEnabled = false, speechRate = 1.0, symbolVerbosity = "detailed", revision };

    private async Task<(Client Client, string Email)> Student()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var client = app.NewClient();
        Assert.Equal(HttpStatusCode.OK, (await client.LoginAsync(email)).Status);
        return (client, email);
    }

    [Fact]
    public async Task Preferences_require_a_session()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await app.NewClient().GetAsync(Path, withCsrf: true)).Status);
    }

    [Fact]
    public async Task Defaults_are_standard_and_reads_do_not_create_rows()
    {
        var (client, email) = await Student();
        var first = await client.GetAsync(Path, withCsrf: true);
        Assert.Equal(HttpStatusCode.OK, first.Status);
        Assert.Equal("standard", first.Body!["learningMode"]!.GetValue<string>());
        Assert.Equal("en", first.Body["interactionLanguage"]!.GetValue<string>());
        Assert.False(first.Body["narrationEnabled"]!.GetValue<bool>());
        Assert.Equal(0, first.Body["revision"]!.GetValue<int>());
        Assert.Equal(0, (await client.GetAsync(Path, withCsrf: true)).Body!["revision"]!.GetValue<int>());
        Assert.False(await app.WithDb(db => db.Set<AccessibilityPreferences>().AnyAsync(x => x.UserId == db.Users.Where(u => u.Email == email).Select(u => u.UserId).Single())));
    }

    [Fact]
    public async Task Modes_persist_across_login_without_touching_learning_records_or_role()
    {
        var (client, email) = await Student();
        var before = (await client.GetAsync("/api/student/records")).Body!.ToJsonString();
        var saved = await client.PutAsync(Path, Values());
        Assert.Equal(HttpStatusCode.OK, saved.Status);
        Assert.Equal(1, saved.Body!["revision"]!.GetValue<int>());
        var fresh = app.NewClient();
        Assert.Equal(HttpStatusCode.OK, (await fresh.LoginAsync(email)).Status);
        Assert.Equal("accessible", (await fresh.GetAsync(Path, withCsrf: true)).Body!["learningMode"]!.GetValue<string>());
        Assert.Equal(HttpStatusCode.OK, (await fresh.PutAsync(Path, Values("standard", "ar", 1))).Status);
        Assert.Equal(before, (await fresh.GetAsync("/api/student/records")).Body!.ToJsonString());
        Assert.Equal("student", (await fresh.GetAsync("/api/auth/status")).Body!["user"]!["role"]!.GetValue<string>());
    }

    [Fact]
    public async Task Settings_are_private_and_reject_stale_updates()
    {
        var (owner, _) = await Student(); var (other, _) = await Student();
        Assert.Equal(HttpStatusCode.OK, (await owner.PutAsync(Path, Values())).Status);
        Assert.Equal("standard", (await other.GetAsync(Path, withCsrf: true)).Body!["learningMode"]!.GetValue<string>());
        Assert.Equal(HttpStatusCode.Conflict, (await owner.PutAsync(Path, Values("standard"))).Status);
        Assert.Equal("accessible", (await owner.GetAsync(Path, withCsrf: true)).Body!["learningMode"]!.GetValue<string>());
    }

    [Fact]
    public async Task Writes_require_csrf()
    {
        var (client, _) = await Student();
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsync(Path, Values(), withCsrf: false)).Status);
    }

    [Fact]
    public async Task Reads_require_the_current_session_csrf_to_prevent_account_switch_races()
    {
        var (client, _) = await Student();
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(Path)).Status);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(Path, withCsrf: true)).Status);
    }

    [Fact]
    public async Task Concurrent_writers_cannot_silently_overwrite_each_other()
    {
        var (client, _) = await Student();
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsync(Path, Values())).Status);
        var replies = await Task.WhenAll(client.PutAsync(Path, Values("standard", "en", 1)), client.PutAsync(Path, Values("accessible", "ar", 1)));
        Assert.Single(replies, r => r.Status == HttpStatusCode.OK);
        Assert.Single(replies, r => r.Status == HttpStatusCode.Conflict);
        Assert.Equal(2, (await client.GetAsync(Path, withCsrf: true)).Body!["revision"]!.GetValue<int>());
    }

    [Theory]
    [InlineData(0.25, 0)]
    [InlineData(2.1, 0)]
    [InlineData(1, -1)]
    [InlineData(1, int.MaxValue)]
    public async Task Invalid_rates_and_revisions_are_rejected(double rate, int revision)
    {
        var (client, _) = await Student();
        var reply = await client.PutAsync(Path, new { learningMode = "accessible", interactionLanguage = "ar", narrationEnabled = false, speechRate = rate, symbolVerbosity = "detailed", revision });
        Assert.Equal(HttpStatusCode.BadRequest, reply.Status);
    }

    [Theory]
    [InlineData("blind-student", "en")]
    [InlineData("accessible", "fr")]
    public async Task Unsupported_values_are_rejected(string mode, string language)
    {
        var (client, _) = await Student();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsync(Path, Values(mode, language))).Status);
    }

    [Theory]
    [InlineData("Company", "company")]
    [InlineData("Admin", "admin")]
    public async Task Other_roles_can_save_accessibility_preferences_but_not_student_mode(string role, string apiRole)
    {
        var email = AppFactory.NewEmail(); await app.CreateAccountAsync(email, role);
        var client = app.NewClient(); Assert.Equal(HttpStatusCode.OK, (await client.LoginAsync(email, role: apiRole)).Status);
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsync(Path, Values("standard"))).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsync(Path, Values(revision: 1))).Status);
    }
}
