using CodeMentorAI.Mvc.Accessibility;
using CodeMentorAI.Mvc.Auth;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

[Route("api/accessibility/speech"), RequireSession("student"), RequireCsrf]
public sealed class ApiSpeechController(SpeechService speech, CurrentSession current, RateLimiter limits) : ControllerBase
{
    [HttpGet("status")]
    public IActionResult Status() => Ok(new { transcriptionAvailable = speech.TranscriptionAvailable, provider = speech.Provider, requiredMimeType = speech.RequiredMimeType, languages = new[] { "en", "ar" }, programmingLanguages = new[] { "python", "csharp" }, maxAudioBytes = 2097152 });

    [HttpPost("transcribe"), RequestSizeLimit(3000000)]
    public async Task<IActionResult> Transcribe([FromBody] TranscriptionRequest input, CancellationToken ct)
    {
        var audio = SpeechService.Decode(input);
        // A paid external provider keeps the tight limits. Local Whisper costs nothing per call, and the live voice mode
        // sends one short utterance at a time, so a conversation needs room for many requests.
        if (speech.UsesLocal)
        {
            limits.Hit("speech:user:" + current.User!.UserId, 120, TimeSpan.FromMinutes(15));
            limits.Hit("speech:global", 3000, TimeSpan.FromHours(1));
        }
        else
        {
            limits.Hit("speech:user:" + current.User!.UserId, 10, TimeSpan.FromMinutes(15));
            limits.Hit("speech:global", 100, TimeSpan.FromHours(1));
        }
        try { return Ok(new { text = await speech.TranscribeAsync(input, audio, ct), language = input.Language, programmingLanguage = input.ProgrammingLanguage }); }
        finally { Array.Clear(audio); }
    }
}
