using CodeMentorAI.Mvc.Coding;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Tests;
public sealed class RemoteCodeRunnerTests
{
    [Theory]
    [InlineData("http://runner.example/")]
    [InlineData("https://localhost/")]
    [InlineData("https://127.0.0.1/")]
    [InlineData("https://[::1]/")]
    public void UnsafeEndpointsAreUnavailable(string url)
    {
        var runner = new RemoteCodeRunner(new Factory(), Options.Create(new CSharpExecutionOptions { BaseUrl = url, LanguageId = 51, RuntimeMarker = "8.0", RemoteIsolationConfirmed = true }));
        Assert.False(runner.IsConfigured);
    }
    [Fact]
    public void UnconfiguredRunnerIsUnavailable() => Assert.False(new RemoteCodeRunner(new Factory(), Options.Create(new CSharpExecutionOptions())).IsConfigured);
    private sealed class Factory : IHttpClientFactory { public HttpClient CreateClient(string name) => throw new InvalidOperationException("No request allowed"); }
}
