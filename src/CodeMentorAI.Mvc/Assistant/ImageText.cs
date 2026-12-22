using System.Diagnostics;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace CodeMentorAI.Mvc.Assistant;

/// <summary>
/// Reads the text in a screenshot or photo (code, error messages, exercise text, Arabic or English) with the OCR engine built into
/// Windows (Windows.Media.Ocr, run by AI/windows-ocr.ps1). Nothing is downloaded and nothing leaves the server. The text then goes
/// through the normal assistant pipeline (error model, lessons, knowledge base, live data, generative model).
/// On a server without Windows OCR, <see cref="ReadAsync"/> returns null and the assistant explains that it reads text only.
/// </summary>
public sealed partial class ImageText(IWebHostEnvironment env, ILogger<ImageText> log)
{
    /// <summary>Title = the biggest line of text (usually the page heading); Lines = number of text lines found.</summary>
    public sealed record Result(string Text, string Language, string Title = "", int Lines = 0)
    {
        /// <summary>A screenshot of a whole page (menus, cards, many short lines) rather than one piece of code, an error or a question.</summary>
        public bool IsPage => Lines >= 15 && Text.Length / (double)Lines < 40;
    }
    private static readonly SemaphoreSlim Gate = new(2, 2);
    private string Script => Path.Combine(env.ContentRootPath, "AI", "windows-ocr.ps1");
    public bool Available => OperatingSystem.IsWindows() && File.Exists(Script);

    /// <summary>The text in the image (at most 1,500 characters), an empty text when there is none, or null when OCR is not available or failed.</summary>
    public async Task<Result?> ReadAsync(ModelImage image, CancellationToken ct)
    {
        if (!Available) return null;
        var ext = image.MimeType switch { "image/jpeg" => ".jpg", "image/webp" => ".webp", _ => ".png" };
        var file = Path.Combine(Path.GetTempPath(), "cm-ocr-" + Guid.NewGuid().ToString("N") + ext);
        if (!await Gate.WaitAsync(TimeSpan.FromSeconds(20), ct)) return null;
        try
        {
            await File.WriteAllBytesAsync(file, image.Bytes, ct);
            var psi = new ProcessStartInfo("powershell.exe") { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false, CreateNoWindow = true, StandardOutputEncoding = Encoding.UTF8 };
            foreach (var a in new[] { "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", Script, "-Path", file }) psi.ArgumentList.Add(a);
            var sw = Stopwatch.StartNew();
            using var p = Process.Start(psi)!;
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct); timeout.CancelAfter(TimeSpan.FromSeconds(20));
            var output = p.StandardOutput.ReadToEndAsync(timeout.Token);
            var errors = p.StandardError.ReadToEndAsync(timeout.Token);
            try { await p.WaitForExitAsync(timeout.Token); }
            catch (OperationCanceledException) { try { p.Kill(true); } catch { } log.LogWarning("OCR timed out"); return null; }
            if (p.ExitCode != 0) { var e = await errors; log.LogWarning("OCR failed: {Error}", e.Length > 300 ? e[..300] : e); return null; }
            var json = JsonNode.Parse((await output).Trim().TrimStart('﻿'))!.AsObject();
            var result = Choose(json["en"]?.GetValue<string>() ?? "", json["ar"]?.GetValue<string>() ?? "");
            var k = result.Language;
            result = result with { Title = json[k + "Title"]?.GetValue<string>() ?? "", Lines = json[k + "Lines"]?.GetValue<int>() ?? 0 };
            log.LogInformation("OCR: {Chars} characters ({Language}) in {Ms} ms", result.Text.Length, result.Language, sw.ElapsedMilliseconds);
            return result;
        }
        catch (Exception ex) when (ex is not OperationCanceledException) { log.LogWarning(ex, "OCR failed"); return null; }
        finally { Gate.Release(); try { File.Delete(file); } catch { } }
    }

    [GeneratedRegex("[ء-ي]")] private static partial Regex ArabicLetter();
    [GeneratedRegex(@"\p{L}")] private static partial Regex Letter();

    /// <summary>
    /// Picks the English or the Arabic reading. The Arabic engine returns the words of an Arabic line in visual (left-to-right)
    /// order, so those lines are put back in reading order. Mostly-Arabic images use the Arabic reading, all others the English one.
    /// </summary>
    public static Result Choose(string en, string ar)
    {
        var arabic = ArabicLetter().Matches(ar).Count; var letters = Math.Max(1, Letter().Matches(ar).Count);
        if (arabic >= 3 && arabic >= 0.3 * letters)
        {
            var lines = ar.Split('\n').Select(l => ArabicLetter().IsMatch(l) ? string.Join(' ', l.Split(' ', StringSplitOptions.RemoveEmptyEntries).Reverse()) : l);
            return new(Clip(string.Join('\n', lines)), "ar");
        }
        return new(Clip(en), "en");
    }

    private static string Clip(string text)
    {
        text = text.Replace("\r", "").Trim();
        return text.Length <= 1500 ? text : text[..1500] + "…";
    }
}
