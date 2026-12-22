using Microsoft.Extensions.Configuration;
using System.Net;
using CodeMentorAI.Mvc.Accessibility;

namespace CodeMentorAI.Mvc.Tests;

public sealed class SpeechValidationTests
{
    [Fact]
    public void Null_audio_request_is_rejected() => Assert.Throws<CodeMentorAI.Mvc.Auth.ApiException>(() => SpeechService.Decode(null));
    [Theory]
    [InlineData("python", "en")]
    [InlineData("csharp", "ar")]
    public void Shared_audio_validation_preserves_language_and_requires_consent(string programmingLanguage, string language)
    {
        var audio = new byte[32]; audio[0] = 0x1a; audio[1] = 0x45; audio[2] = 0xdf; audio[3] = 0xa3;
        var request = new TranscriptionRequest(Convert.ToBase64String(audio), "audio/webm;codecs=opus", language, programmingLanguage, true);
        Assert.Equal(audio, SpeechService.Decode(request));
        Assert.Throws<CodeMentorAI.Mvc.Auth.ApiException>(() => SpeechService.Decode(request with { Consent = false }));
        Assert.Throws<CodeMentorAI.Mvc.Auth.ApiException>(() => SpeechService.Decode(request with { ProgrammingLanguage = "javascript" }));
        Assert.Throws<CodeMentorAI.Mvc.Auth.ApiException>(() => SpeechService.Decode(request with { MimeType = "image/png" }));
        Assert.Throws<CodeMentorAI.Mvc.Auth.ApiException>(() => SpeechService.Decode(request with { Audio = "invalid" }));
    }
}

[Collection("app")]
public sealed class SpeechEndpointTests(AppFactory app)
{
    [Fact]
    public async Task Speech_uses_existing_student_session_and_csrf()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await app.NewClient().GetAsync("/api/accessibility/speech/status")).Status);
        var email = await app.RegisterConfirmedStudentAsync(); var client = app.NewClient(); await client.LoginAsync(email);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/accessibility/speech/status")).Status);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/accessibility/speech/status", withCsrf:true)).Status);
        var reply = await client.PostAsync("/api/accessibility/speech/transcribe", new { audio = "AAAA", mimeType = "audio/webm", language = "en", programmingLanguage = "python", consent = false }, withCsrf:true);
        Assert.Equal(HttpStatusCode.BadRequest, reply.Status);
    }
}

public sealed class LocalWhisperTests
{
    private static byte[] Wav(int rate, short channels, int samples, short bits = 16)
    {
        var data = samples * channels * (bits / 8); var wav = new byte[44 + data]; var s = new MemoryStream(wav); var w = new BinaryWriter(s);
        w.Write("RIFF"u8); w.Write(36 + data); w.Write("WAVE"u8); w.Write("fmt "u8); w.Write(16); w.Write((short)1); w.Write(channels); w.Write(rate);
        w.Write(rate * channels * bits / 8); w.Write((short)(channels * bits / 8)); w.Write(bits); w.Write("data"u8); w.Write(data);
        for (var i = 0; i < samples * channels; i++) { if (bits == 16) w.Write((short)(i % 2 == 0 ? 16384 : -16384)); else w.Write((byte)(i % 2 == 0 ? 192 : 64)); }
        return wav;
    }
    [Fact]
    public void Reads_16k_mono_pcm_as_normalized_samples()
    {
        var samples = LocalWhisper.ReadPcm16Mono(Wav(16000, 1, 8000));
        Assert.Equal(8000, samples.Length); Assert.Equal(0.5f, samples[0]); Assert.Equal(-0.5f, samples[1]);
    }
    [Theory]
    [InlineData(44100, 1, 16)]
    [InlineData(16000, 2, 16)]
    [InlineData(16000, 1, 8)]
    public void Rejects_formats_whisper_cannot_take_without_resampling(int rate, short channels, short bits) =>
        Assert.Throws<CodeMentorAI.Mvc.Auth.ApiException>(() => LocalWhisper.ReadPcm16Mono(Wav(rate, channels, 8000, bits)));
    [Fact]
    public void Rejects_empty_and_over_long_recordings()
    {
        Assert.Throws<CodeMentorAI.Mvc.Auth.ApiException>(() => LocalWhisper.ReadPcm16Mono(Wav(16000, 1, 100)));
        Assert.Equal(413, Assert.Throws<CodeMentorAI.Mvc.Auth.ApiException>(() => LocalWhisper.ReadPcm16Mono(Wav(16000, 1, 16000 * 36))).Status);
    }
    [Fact]
    public void Whisper_repetition_loops_are_detected_but_real_sentences_are_kept()
    {
        Assert.True(LocalWhisper.IsRepetitionLoop("وقال بقية، قلوبة، وقال بقية. وقال بقية، قلوبة، وقال بقية. وقال بقية، قلوبة، وقال بقية"));
        Assert.False(LocalWhisper.IsRepetitionLoop("اطبع رقم واحد."));
        Assert.False(LocalWhisper.IsRepetitionLoop("Print open parenthesis 1 close parenthesis."));
        Assert.False(LocalWhisper.IsRepetitionLoop("How do I print a variable and then add one to it inside a for loop in Python?"));
    }
    [Fact]
    public void Silent_audio_is_left_unamplified_and_quiet_speech_is_normalised()
    {
        var silent = new float[16000]; silent[5] = 0.002f;
        var (peak, _) = LocalWhisper.PrepareLevels(silent);
        Assert.True(peak < 0.01f); Assert.Equal(0.002f, silent[5]);
        var quiet = Enumerable.Range(0, 16000).Select(i => 0.05f * MathF.Sin(i / 10f)).ToArray();
        LocalWhisper.PrepareLevels(quiet);
        Assert.InRange(quiet.Max(Math.Abs), 0.85f, 0.91f);
    }
    [Theory]
    [InlineData(null, null, "local")]
    [InlineData(null, "key", "openai")]
    [InlineData("local", "key", "local")]
    [InlineData("OpenAI", "key", "openai")]
    public void Local_whisper_is_the_default_provider_and_needs_no_key(string? provider, string? key, string expected)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["Speech:Provider"]=provider, ["Speech:ApiKey"]=key }).Build();
        var service = new SpeechService(config, null!);
        Assert.Equal(expected, service.Provider);
        Assert.Equal(expected == "local" ? "audio/wav" : null, service.RequiredMimeType);
        if (expected == "local") Assert.False(service.TranscriptionAvailable); // no LocalWhisper/model supplied here
    }
}

public sealed class SpeechProviderContractTests
{
    [Theory]
    [InlineData("gpt-transcribe", "languages[]")]
    [InlineData("whisper-1", "language")]
    public async Task Provider_receives_the_language_field_supported_by_its_model(string model, string languageField)
    {
        var handler = new Capture();
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["Speech:ApiKey"]="test-key", ["Speech:TranscriptionModel"]=model }).Build();
        var service = new SpeechService(config, new Factory(handler));
        Assert.Equal("test transcript", await service.TranscribeAsync(new TranscriptionRequest(null,"audio/wav","ar","csharp",true), new byte[32], CancellationToken.None));
        Assert.Equal("ar", handler.Fields[languageField]);
        Assert.False(handler.Fields.ContainsKey(languageField == "language" ? "languages[]" : "language"));
    }
    private sealed class Factory(HttpMessageHandler handler) : IHttpClientFactory { public HttpClient CreateClient(string name) => new(handler, false); }
    private sealed class Capture : HttpMessageHandler
    {
        public Dictionary<string,string> Fields { get; } = [];
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            foreach(var part in (MultipartFormDataContent)request.Content!)
                Fields[part.Headers.ContentDisposition!.Name!.Trim('"')] = await part.ReadAsStringAsync(ct);
            return new(HttpStatusCode.OK) { Content = new StringContent("{\"text\":\"test transcript\"}") };
        }
    }
}
