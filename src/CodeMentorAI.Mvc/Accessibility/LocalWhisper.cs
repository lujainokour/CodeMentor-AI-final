using System.Buffers.Binary;
using System.Text;
using CodeMentorAI.Mvc.Auth;
using Whisper.net;

namespace CodeMentorAI.Mvc.Accessibility;

/// <summary>On-device Whisper (whisper.cpp) transcription. Audio never leaves this server and is not stored.</summary>
public sealed class LocalWhisper(IConfiguration config, IWebHostEnvironment env, ILogger<LocalWhisper> log) : IDisposable
{
    public const int SampleRate = 16000;
    private readonly SemaphoreSlim gate = new(1, 1);
    private readonly Lazy<WhisperFactory> factory = new(() =>
    {
        // Speech:GpuDevice picks the Vulkan/CUDA adapter (laptops often list the integrated GPU first); Speech:UseGpu=false forces CPU.
        var options = new WhisperFactoryOptions { UseGpu = config.GetValue("Speech:UseGpu", true), GpuDevice = config.GetValue("Speech:GpuDevice", 0), UseFlashAttention = config.GetValue("Speech:FlashAttention", true) };
        var created = WhisperFactory.FromPath(ResolvePath(config, env), options);
        log.LogInformation("Local Whisper loaded {Model} on {Runtime} (GPU device {Device})", Path.GetFileName(ResolvePath(config, env)), Whisper.net.LibraryLoader.RuntimeOptions.LoadedLibrary, options.GpuDevice);
        return created;
    }, LazyThreadSafetyMode.ExecutionAndPublication);

    public static string ResolvePath(IConfiguration config, IWebHostEnvironment env) =>
        config["Speech:LocalModelPath"] is { Length: > 0 } configured ? Path.GetFullPath(configured, env.ContentRootPath)
            : Path.Combine(env.ContentRootPath, "AI", "whisper", "ggml-small-q5_1.bin");

    public bool Available => File.Exists(ResolvePath(config, env));

    /// <summary>Loads the model in the background at startup so the first student recording does not wait for it.</summary>
    public void WarmUp()
    {
        if (!Available) return;
        try
        {
            // One short decode compiles the GPU kernels; without it the first real recording takes several seconds longer.
            using var processor = factory.Value.CreateBuilder().WithLanguage("en").Build();
            var noise = new float[SampleRate]; var random = new Random(1);
            for (var i = 0; i < noise.Length; i++) noise[i] = (float)(random.NextDouble() - 0.5) * 0.01f;
            processor.Process(noise);
            log.LogInformation("Local Whisper warm-up finished");
        }
        catch (Exception ex) { log.LogWarning(ex, "Local Whisper warm-up failed; it will retry on first use"); }
    }

    /// <summary>Reads 16 kHz mono 16-bit PCM WAV, the format the browser converts recordings to for local transcription.</summary>
    public static float[] ReadPcm16Mono(byte[] wav)
    {
        static ApiException Bad() => new(400, "invalid_audio", "Local transcription needs 16 kHz mono 16-bit WAV audio.");
        if (wav.Length < 44 || !wav.AsSpan(0, 4).SequenceEqual("RIFF"u8) || !wav.AsSpan(8, 4).SequenceEqual("WAVE"u8)) throw Bad();
        var pos = 12; var formatOk = false;
        while (pos + 8 <= wav.Length)
        {
            var id = Encoding.ASCII.GetString(wav, pos, 4);
            var size = BinaryPrimitives.ReadInt32LittleEndian(wav.AsSpan(pos + 4, 4));
            var body = pos + 8;
            if (size < 0 || body + (long)size > wav.Length) { if (id == "data" && formatOk) size = wav.Length - body; else throw Bad(); }
            if (id == "fmt ")
            {
                if (size < 16) throw Bad();
                var f = wav.AsSpan(body, 16);
                formatOk = BinaryPrimitives.ReadInt16LittleEndian(f) == 1 && BinaryPrimitives.ReadInt16LittleEndian(f[2..]) == 1
                    && BinaryPrimitives.ReadInt32LittleEndian(f[4..]) == SampleRate && BinaryPrimitives.ReadInt16LittleEndian(f[14..]) == 16;
                if (!formatOk) throw Bad();
            }
            else if (id == "data")
            {
                if (!formatOk) throw Bad();
                var count = size / 2;
                if (count < SampleRate / 10) throw new ApiException(400, "invalid_audio", "The recording is too short.");
                if (count > SampleRate * 35) throw new ApiException(413, "audio_too_large", "Recordings are limited to 30 seconds.");
                var samples = new float[count];
                for (var i = 0; i < count; i++) samples[i] = BinaryPrimitives.ReadInt16LittleEndian(wav.AsSpan(body + i * 2, 2)) / 32768f;
                return samples;
            }
            pos = body + size + (size & 1);
        }
        throw Bad();
    }

    public static ApiException NoSpeech() => new(422, "no_speech", "No clear speech was detected. Check the microphone and speak closer.");

    /// <summary>Peak and RMS level, then gain-normalises quiet microphones. Near-silent audio is refused because Whisper hallucinates repeated phrases on it.</summary>
    public static (float Peak, float Rms) PrepareLevels(float[] samples)
    {
        float peak = 0; double sum = 0;
        foreach (var s in samples) { var a = Math.Abs(s); if (a > peak) peak = a; sum += s * s; }
        var rms = (float)Math.Sqrt(sum / Math.Max(1, samples.Length));
        if (peak < 0.01f || rms < 0.0015f) return (peak, rms);
        if (peak < 0.5f) { var gain = Math.Min(0.9f / peak, 20f); for (var i = 0; i < samples.Length; i++) samples[i] *= gain; }
        return (peak, rms);
    }

    /// <summary>True when the transcript is one short phrase repeated (Whisper's hallucination loop on noise/silence).</summary>
    public static bool IsRepetitionLoop(string text)
    {
        var words = text.Split([' ', '.', ',', '،', '!', '?', '؟', '\n', '\t'], StringSplitOptions.RemoveEmptyEntries);
        if (words.Length < 8) return false;
        var distinct = words.Select(w => w.ToLowerInvariant()).Distinct().Count();
        return distinct <= Math.Max(3, words.Length / 4);
    }

    public async Task<string> TranscribeAsync(float[] samples, string language, string programmingLanguage, CancellationToken ct)
    {
        if (!Available) throw new ApiException(503, "speech_unavailable", "The local speech model is not installed. Type your question.");
        var (peak, rms) = PrepareLevels(samples);
        log.LogInformation("Local STT audio {Seconds:F1}s peak {Peak:F3} rms {Rms:F4} lang {Language}", samples.Length / (double)SampleRate, peak, rms, language);
        if (peak < 0.01f || rms < 0.0015f) throw NoSpeech();
        if (!await gate.WaitAsync(TimeSpan.FromSeconds(20), ct)) throw new ApiException(503, "speech_busy", "Speech recognition is busy. Try again in a moment.");
        try
        {
            var prompt = (language, programmingLanguage) switch
            {
                ("ar", "python") => "اطبع النص في بايثون.",
                ("ar", _) => "اطبع النص باستخدام Console.WriteLine في سي شارب.",
                (_, "python") => "Print the variable in Python.",
                _ => "Use Console.WriteLine in C#."
            };
            var builder = factory.Value.CreateBuilder().WithLanguage(language).WithThreads(Math.Clamp(Environment.ProcessorCount - 2, 1, 8)).WithNoSpeechThreshold(0.6f);
            // A short natural sentence steers spelling (اطبع, WriteLine). Vocabulary lists were copied into transcripts (an unspoken "int"), so they are not used.
            if (config.GetValue("Speech:VocabularyPrompt", true)) builder = builder.WithPrompt(prompt);
            using var processor = builder.Build();
            var text = new StringBuilder();
            await foreach (var segment in processor.ProcessAsync(samples, ct)) text.Append(segment.Text);
            var result = text.ToString().Trim();
            if (IsRepetitionLoop(result)) { log.LogWarning("Local STT rejected a repetition loop ({Length} chars)", result.Length); throw NoSpeech(); }
            return result;
        }
        catch (Exception ex) when (ex is not ApiException and not OperationCanceledException)
        {
            log.LogError(ex, "Local Whisper transcription failed");
            throw new ApiException(502, "speech_provider_error", "Local transcription failed. Type your question.");
        }
        finally { gate.Release(); }
    }

    public void Dispose() { if (factory.IsValueCreated) factory.Value.Dispose(); gate.Dispose(); }
}
