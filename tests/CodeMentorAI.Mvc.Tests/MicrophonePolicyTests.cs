namespace CodeMentorAI.Mvc.Tests;

[Collection("app")]
public sealed class MicrophonePolicyTests(AppFactory app)
{
    [Theory]
    [InlineData("/")]
    [InlineData("/pages/student/dashboard.html")]
    [InlineData("/pages/student/onboarding.html")]
    public async Task Shared_assistant_can_request_same_origin_microphone_permission(string path)
    {
        using var client = app.CreateClient(new() { AllowAutoRedirect = false });
        using var response = await client.GetAsync(path);
        var policy = Assert.Single(response.Headers.GetValues("Permissions-Policy"));
        Assert.Contains("microphone=(self)", policy);
        Assert.Contains("camera=()", policy);
        Assert.Contains("geolocation=()", policy);
    }
}
