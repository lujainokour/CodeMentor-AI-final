using System.Diagnostics;
using System.Text;
using Microsoft.ML.OnnxRuntimeGenAI;

namespace CodeMentorAI.Mvc.Assistant;

/// <summary>
/// The CodeMentor generative model: Qwen2.5-1.5B-Instruct fine-tuned with LoRA on CodeMentor data (training/assistant/llm),
/// exported to ONNX int4 and run inside this server with ONNX Runtime GenAI. No Ollama, no external process, no API.
/// Files: AI/llm/ (genai_config.json, model.onnx, tokenizer, system_prompt.txt). Loaded once, on first use; one generation at a time.
/// When the files are missing, loading fails or a reply is too slow, <see cref="Generate"/> returns null and the caller uses the
/// retrieval answer instead.
/// </summary>
public sealed class LocalLlm : IDisposable
{
    private readonly string _dir;
    private readonly ILogger<LocalLlm> _log;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly Lazy<(Model Model, Tokenizer Tokenizer)?> _loaded;
    public string SystemPrompt { get; }
    public int MaxNewTokens { get; init; } = 380;
    public TimeSpan Timeout { get; init; } = TimeSpan.FromSeconds(40);

    /// <summary>
    /// Optional faster writer: Assistant:Llm:Backend = "ollama" sends the same system prompt and retrieval prompt to a local Ollama model on the
    /// GPU (Assistant:Llm:OllamaModel, default qwen2.5:latest). Only a loopback Ollama URL is accepted, so student data never leaves this machine.
    /// Classifiers, retrieval, grounding checks and the retrieval fallback stay exactly the same.
    /// </summary>
    private readonly Uri? _ollama;
    private readonly string _ollamaModel = "qwen2.5:latest";
    private readonly IHttpClientFactory? _http;
    public bool UsesOllama => _ollama is not null;

    public LocalLlm(IWebHostEnvironment env, ILogger<LocalLlm> log, IConfiguration config, IHttpClientFactory http) : this(Path.Combine(env.ContentRootPath, "AI", "llm"), log)
    {
        if (!string.Equals(config["Assistant:Llm:Backend"], "ollama", StringComparison.OrdinalIgnoreCase)) return;
        var url = new Uri(config["Assistant:Llm:OllamaUrl"] ?? "http://127.0.0.1:11434");
        if (!url.IsLoopback) { log.LogWarning("Assistant:Llm:OllamaUrl must be a loopback address; the ONNX model is used instead"); return; }
        _ollama = url; _http = http; _ollamaModel = config["Assistant:Llm:OllamaModel"] ?? _ollamaModel;
        log.LogInformation("CodeMentor LLM writer: Ollama {Model} at {Url}", _ollamaModel, url);
    }

    /// <summary>Loads the Ollama model into GPU memory at startup so the first question is answered quickly.</summary>
    public async Task WarmUpAsync()
    {
        if (_ollama is null) return;
        try
        {
            using var client = _http!.CreateClient("ollama"); client.Timeout = TimeSpan.FromSeconds(120);
            using var r = await client.PostAsJsonAsync(new Uri(_ollama, "/api/generate"), new { model = _ollamaModel, keep_alive = "60m" });
            _log.LogInformation("Ollama {Model} warm-up: {Status}", _ollamaModel, (int)r.StatusCode);
        }
        catch (Exception ex) { _log.LogWarning(ex, "Ollama warm-up failed; answers fall back to retrieval until it is reachable"); }
    }

    private async Task<string?> GenerateOllama(string user, CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct); timeout.CancelAfter(Timeout);
        var sw = Stopwatch.StartNew();
        try
        {
            using var client = _http!.CreateClient("ollama"); client.Timeout = Timeout + TimeSpan.FromSeconds(5);
            var request = new
            {
                model = _ollamaModel, stream = false, keep_alive = "60m",
                // Greedy decoding, as with the ONNX model: the same question gets the same answer.
                options = new { temperature = 0, num_predict = MaxNewTokens, repeat_penalty = 1.05 },
                messages = new object[] { new { role = "system", content = SystemPrompt }, new { role = "user", content = user } }
            };
            using var response = await client.PostAsJsonAsync(new Uri(_ollama!, "/api/chat"), request, timeout.Token);
            if (!response.IsSuccessStatusCode) { _log.LogWarning("Ollama returned {Status}", (int)response.StatusCode); return null; }
            using var body = await System.Text.Json.JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(timeout.Token), cancellationToken: timeout.Token);
            var text = body.RootElement.GetProperty("message").GetProperty("content").GetString() ?? "";
            _log.LogInformation("CodeMentor LLM (Ollama {Model}): {Tokens} tokens in {Ms} ms", _ollamaModel, body.RootElement.TryGetProperty("eval_count", out var n) ? n.GetInt32() : -1, sw.ElapsedMilliseconds);
            return Trim(text);
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException or System.Text.Json.JsonException or KeyNotFoundException or InvalidOperationException)
        {
            _log.LogWarning("Ollama generation failed after {Ms} ms: {Error}", sw.ElapsedMilliseconds, ex.Message);
            return null;
        }
    }

    public LocalLlm(string dir, ILogger<LocalLlm> log)
    {
        _dir = dir; _log = log;
        var prompt = Path.Combine(dir, "system_prompt.txt");
        SystemPrompt = File.Exists(prompt) ? File.ReadAllText(prompt).Trim() : "";
        _loaded = new(Load, LazyThreadSafetyMode.ExecutionAndPublication);
    }

    /// <summary>The exported model is present (it is not part of git: run training/assistant/llm/train_llm.cmd and export_llm.cmd).</summary>
    public bool Installed => _ollama is not null ? SystemPrompt.Length > 0 : File.Exists(Path.Combine(_dir, "genai_config.json"));
    public bool Loaded => _loaded.IsValueCreated && _loaded.Value is not null;

    private (Model, Tokenizer)? Load()
    {
        if (!Installed) return null;
        try
        {
            var sw = Stopwatch.StartNew();
            var model = new Model(_dir);
            var tokenizer = new Tokenizer(model);
            _log.LogInformation("CodeMentor LLM loaded from {Dir} in {Ms} ms", _dir, sw.ElapsedMilliseconds);
            return (model, tokenizer);
        }
        catch (Exception ex) { _log.LogWarning(ex, "CodeMentor LLM could not be loaded from {Dir}", _dir); return null; }
    }

    /// <summary>Qwen2.5 chat format, the same one the model was fine-tuned with (tokenizer chat template).</summary>
    public static string ChatPrompt(string system, string user) =>
        $"<|im_start|>system\n{system}<|im_end|>\n<|im_start|>user\n{user}<|im_end|>\n<|im_start|>assistant\n";

    /// <summary>Generates an answer, or returns null (not installed, busy for more than 20 s, failed or timed out).</summary>
    public async Task<string?> Generate(string user, CancellationToken ct, Action<string>? onToken = null)
    {
        if (!Installed) return null;
        if (!await _gate.WaitAsync(TimeSpan.FromSeconds(20), ct)) return null;
        try
        {
            if (_ollama is not null) return await GenerateOllama(user, ct);
            return await Task.Run(() =>
            {
                if (_loaded.Value is not var (model, tokenizer)) return null;
                var sw = Stopwatch.StartNew();
                using var tokens = tokenizer.Encode(ChatPrompt(SystemPrompt, user));
                using var p = new GeneratorParams(model);
                p.SetSearchOption("max_length", Math.Min(4096, tokens[0].Length + MaxNewTokens));
                p.SetSearchOption("repetition_penalty", 1.05);
                // Greedy decoding: the most likely answer every time. Sampling (temperature 0.7 in genai_config.json) gave a
                // different answer to the same question on each run, sometimes a wrong one; a tutor should be consistent.
                p.SetSearchOption("do_sample", false);
                using var generator = new Generator(model, p);
                generator.AppendTokenSequences(tokens);
                using var stream = tokenizer.CreateStream();
                var sb = new StringBuilder(); var n = 0;
                while (!generator.IsDone())
                {
                    if (ct.IsCancellationRequested || sw.Elapsed > Timeout) { _log.LogInformation("CodeMentor LLM stopped after {Tokens} tokens ({Ms} ms)", n, sw.ElapsedMilliseconds); return n > 40 ? Trim(sb.ToString()) : null; }
                    generator.GenerateNextToken();
                    var seq = generator.GetSequence(0);
                    var piece = stream.Decode(seq[^1]);
                    sb.Append(piece); n++;
                    onToken?.Invoke(piece);
                }
                _log.LogInformation("CodeMentor LLM: {Tokens} tokens in {Ms} ms", n, sw.ElapsedMilliseconds);
                return Trim(sb.ToString());
            }, CancellationToken.None);
        }
        catch (Exception ex) { _log.LogWarning(ex, "CodeMentor LLM generation failed"); return null; }
        finally { _gate.Release(); }
    }

    /// <summary>A reply cut by the token limit ends at its last full sentence or line.</summary>
    private static string? Trim(string text)
    {
        text = text.Replace("<|im_end|>", "").Trim();
        if (text.EndsWith(").", StringComparison.Ordinal) && text.Count(c => c == ')') > text.Count(c => c == '(')) text = text[..^2].TrimEnd('.') + ".";   // stray ")." at the end
        text = System.Text.RegularExpressions.Regex.Replace(text, @"(?<![.])([.?!؟])\1$", "$1");   // doubled end mark ("..", "??"), keeps "..."
        if (text.Length == 0) return null;
        if (text.Count(c => c == '`') % 6 != 0 && text.Split("```").Length % 2 == 0) text += "\n```";   // close an open code fence
        return text;
    }

    public void Dispose()
    {
        if (_loaded.IsValueCreated && _loaded.Value is var (m, t)) { t.Dispose(); m.Dispose(); }
        _gate.Dispose();
    }
}
