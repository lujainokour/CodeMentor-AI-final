using System.Net.Http.Headers;
using System.Text.Json;
using CodeMentorAI.Mvc.Auth;

namespace CodeMentorAI.Mvc.Accessibility;

public sealed record TranscriptionRequest(string? Audio, string? MimeType, string? Language, string? ProgrammingLanguage, bool Consent);

/// <summary>One pretrained transcription provider for both programming languages. Audio is used for this request only.</summary>
public sealed class SpeechService(IConfiguration config, IHttpClientFactory clients, LocalWhisper? local = null)
{
    private string? Key => config["Speech:ApiKey"] ?? config["OPENAI_API_KEY"];
    /// <summary>"local" (on-device Whisper, default, no key) or "openai" (used when chosen, or when only an API key is configured).</summary>
    public string Provider => config["Speech:Provider"]?.Trim().ToLowerInvariant() is { Length: > 0 } chosen ? chosen : string.IsNullOrWhiteSpace(Key) ? "local" : "openai";
    public bool UsesLocal => Provider == "local";
    public bool TranscriptionAvailable => UsesLocal ? local?.Available == true : Provider == "openai" && !string.IsNullOrWhiteSpace(Key);
    /// <summary>The upload format the browser must send; local Whisper takes 16 kHz mono WAV so no server-side decoder is needed.</summary>
    public string? RequiredMimeType => UsesLocal ? "audio/wav" : null;
    public static byte[] Decode(TranscriptionRequest? request)
    {
        if (request is null || !request.Consent || request.Language is not ("en" or "ar") || request.ProgrammingLanguage is not ("python" or "csharp"))
            throw new ApiException(400, "invalid_speech_request", "Consent and supported interaction/programming languages are required.");
        if (request.Audio is null || request.Audio.Length is 0 or > 2800000) throw new ApiException(413, "audio_too_large", "Audio must be at most 2 MB.");
        var mime = request.MimeType?.Split(';')[0].Trim().ToLowerInvariant();
        if (mime is not ("audio/webm" or "audio/ogg" or "audio/mp4" or "audio/wav")) throw new ApiException(400, "invalid_audio", "Use WebM, Ogg, MP4 or WAV audio.");
        byte[] audio; try { audio = Convert.FromBase64String(request.Audio); } catch (FormatException) { throw new ApiException(400, "invalid_audio", "The recording is invalid."); }
        if (audio.Length is < 16 or > 2097152) throw new ApiException(413, "audio_too_large", "Audio must be at most 2 MB and contain a recording.");
        bool Starts(params byte[] prefix) => audio.AsSpan(0, prefix.Length).SequenceEqual(prefix);
        var valid = mime switch
        {
            "audio/webm" => Starts(0x1a, 0x45, 0xdf, 0xa3),
            "audio/ogg" => Starts(0x4f, 0x67, 0x67, 0x53),
            "audio/wav" => Starts(0x52, 0x49, 0x46, 0x46) && audio.AsSpan(8, 4).SequenceEqual("WAVE"u8),
            "audio/mp4" => audio.AsSpan(4, 4).SequenceEqual("ftyp"u8),
            _ => false
        };
        if (!valid) throw new ApiException(400, "invalid_audio", "The recording does not match its audio format.");
        return audio;
    }

    public async Task<string> TranscribeAsync(TranscriptionRequest request, byte[] audio, CancellationToken ct)
    {
        if (!TranscriptionAvailable) throw new ApiException(503, "speech_unavailable", "Server transcription is not configured. Use typing or a supported browser recognition service.");
        if (UsesLocal)
        {
            if (request.MimeType?.Split(';')[0].Trim().ToLowerInvariant() != "audio/wav") throw new ApiException(400, "invalid_audio", "Local transcription needs WAV audio.");
            var samples = LocalWhisper.ReadPcm16Mono(audio);
            using var localTimeout = CancellationTokenSource.CreateLinkedTokenSource(ct); localTimeout.CancelAfter(TimeSpan.FromSeconds(90));
            try { return await local!.TranscribeAsync(samples, request.Language!, request.ProgrammingLanguage!, localTimeout.Token); }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new ApiException(504, "speech_timeout", "Transcription timed out. Try a shorter recording."); }
            finally { Array.Clear(samples); }
        }
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct); timeout.CancelAfter(TimeSpan.FromSeconds(45));
        using var message = new HttpRequestMessage(HttpMethod.Post, "https://api.openai.com/v1/audio/transcriptions");
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Key);
        var mime = request.MimeType!.Split(';')[0].Trim().ToLowerInvariant();
        var extension = mime switch { "audio/ogg" => "ogg", "audio/mp4" => "m4a", "audio/wav" => "wav", _ => "webm" };
        var form = new MultipartFormDataContent(); var bytes = new ByteArrayContent(audio); bytes.Headers.ContentType = new MediaTypeHeaderValue(mime);
        form.Add(bytes, "file", "recording." + extension);
        var model = config["Speech:TranscriptionModel"] ?? "gpt-transcribe";
        form.Add(new StringContent(model), "model");
        form.Add(new StringContent(request.Language!), model.StartsWith("gpt-transcribe", StringComparison.Ordinal) ? "languages[]" : "language");
        form.Add(new StringContent(request.ProgrammingLanguage == "python" ? "Python programming: def, print, range, indentation, colon, variable, traceback." : "C# programming: Console.WriteLine, int, string, semicolon, braces, compiler error."), "prompt");
        message.Content = form;
        try
        {
            using var client = clients.CreateClient("speech");
            using var response = await client.SendAsync(message, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
            if (!response.IsSuccessStatusCode) throw new ApiException(502, "speech_provider_error", "The transcription provider is unavailable. Your recording was not saved.");
            await using var stream = await response.Content.ReadAsStreamAsync(timeout.Token);
            var buffer = new byte[65537]; var length = 0;
            while (length < buffer.Length) { var read = await stream.ReadAsync(buffer.AsMemory(length), timeout.Token); if (read == 0) break; length += read; }
            if (length == buffer.Length) throw new ApiException(502, "speech_provider_error", "The transcription response exceeded its limit.");
            using var body = JsonDocument.Parse(buffer.AsMemory(0, length));
            var text = body.RootElement.GetProperty("text").GetString() ?? "";
            if (text.Length > 12000) throw new ApiException(502, "speech_provider_error", "The transcript exceeded its limit.");
            return text;
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new ApiException(504, "speech_timeout", "Transcription timed out. Try a shorter recording."); }
        catch (HttpRequestException) { throw new ApiException(502, "speech_provider_error", "Transcription could not connect. Try again later."); }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException) { throw new ApiException(502, "speech_provider_error", "The provider did not return a usable transcript."); }
    }
}
