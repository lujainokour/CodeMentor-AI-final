using CodeMentorAI.Mvc.Assistant;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>The optional Ollama writer stays on this machine.</summary>
public class LiveVoiceTests
{
    private sealed class Env(string root) : IWebHostEnvironment
    {
        public string WebRootPath { get; set; } = root;
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string ApplicationName { get; set; } = "test";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        public string ContentRootPath { get; set; } = root;
        public string EnvironmentName { get; set; } = "Testing";
    }
    private sealed class Clients : IHttpClientFactory { public HttpClient CreateClient(string name) => new(); }

    private static LocalLlm Llm(params (string Key, string Value)[] settings)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(settings.Select(s => new KeyValuePair<string, string?>(s.Key, s.Value))).Build();
        return new LocalLlm(new Env(Path.GetTempPath()), NullLogger<LocalLlm>.Instance, config, new Clients());
    }

    [Fact]
    public void Ollama_is_used_only_when_configured_and_only_on_loopback()
    {
        using var none = Llm();
        Assert.False(none.UsesOllama);
        using var local = Llm(("Assistant:Llm:Backend", "ollama"));
        Assert.True(local.UsesOllama);
        using var remote = Llm(("Assistant:Llm:Backend", "ollama"), ("Assistant:Llm:OllamaUrl", "http://example.com:11434"));
        Assert.False(remote.UsesOllama);
    }
}
