using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>With Features:Preview=false (the production default) the browser-only prototype areas must not exist.</summary>
[Collection("app")]
public sealed class ReleaseModeTests(AppFactory app)
{
    private Client Closed(bool follow = true)
    {
        var f = app.WithWebHostBuilder(b => b.UseSetting("Features:Preview", "false"));
        return new Client(f.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = follow, BaseAddress = new Uri("http://localhost") }));
    }

    [Theory]
    [InlineData("/pages/admin/admin-dashboard.html")]
    [InlineData("/pages/teacher/teacher-students.html")]
    [InlineData("/pages/company/company-jobs.html")]
    [InlineData("/pages/services/showcase.html")]
    [InlineData("/pages/services/peer-mentoring.html")]
    [InlineData("/pages/student/virtual-internship.html")]
    [InlineData("/pages/student/local-portfolio.html")]
    [InlineData("/pages/student/messages.html")]
    [InlineData("/pages/public/demo.html")]
    [InlineData("/company-dashboard.html")]
    [InlineData("/teacher-dashboard.html")]
    [InlineData("/pages/auth/admin-login.html")]
    [InlineData("/pages/auth/company-login.html")]
    [InlineData("/pages/auth/company-signup.html")]
    [InlineData("/pages/auth/teacher-login.html")]
    public async Task Preview_pages_do_not_exist(string page)
    {
        var r = await Closed(follow: false).GetAsync(page);
        Assert.Equal(HttpStatusCode.NotFound, r.Status);
    }

    [Theory]
    [InlineData("/api/company/state")]
    [InlineData("/api/mentoring/state")]
    [InlineData("/api/services/draft")]
    [InlineData("/api/admin/analytics")]
    public async Task Preview_apis_do_not_exist_even_for_signed_out_callers(string api)
    {
        var r = await Closed().GetAsync(api);   // 404 and not 401: a closed area does not reveal itself
        Assert.Equal(HttpStatusCode.NotFound, r.Status);
        Assert.Equal("not_found", r.ErrorCode);
    }

    [Fact]
    public async Task Core_pages_stay_available()
    {
        var c = Closed(follow: false);
        foreach (var p in new[] { "/", "/pages/auth/login.html", "/pages/auth/signup.html", "/pages/auth/forgot-password.html", "/pages/student/dashboard.html", "/pages/student/workspace.html", "/pages/public/languages.html" })
            Assert.Equal(HttpStatusCode.OK, (await c.GetAsync(p)).Status);
    }

    [Fact]
    public async Task Company_accounts_cannot_be_created_while_the_portal_is_closed()
    {
        var r = await Closed().PostAsync("/api/auth/signup", new { role = "company", email = AppFactory.NewEmail("co"), name = "Some Company", password = AppFactory.Password });
        Assert.Equal(HttpStatusCode.BadRequest, r.Status);
        Assert.Equal("invalid_role", r.ErrorCode);
    }

    [Fact]
    public async Task Release_script_reports_the_switch()
    {
        var closed = await Closed().GetAsync("/js/release-mode.js");
        Assert.Equal(HttpStatusCode.OK, closed.Status);
        Assert.Contains("preview: false", await closed.Raw.Content.ReadAsStringAsync());
        var open = await app.NewClient().GetAsync("/js/release-mode.js");
        Assert.Contains("preview: true", await open.Raw.Content.ReadAsStringAsync());
    }
}
