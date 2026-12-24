using CodeMentorAI.Mvc.Accessibility;
using CodeMentorAI.Mvc.Auth;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>Live voice agent (Gemini Live over WebSocket). The API key stays on the server; the browser gets a single-use token.</summary>
[Route("api/accessibility/voice"), RequireSession("student"), RequireCsrf]
public sealed class ApiVoiceController(RealtimeVoice voice, CurrentSession current, RateLimiter limits) : ControllerBase
{
    [HttpGet("status")]
    public IActionResult Status() => Ok(new { provider = voice.Available ? "gemini" : "local", model = voice.Available ? voice.Model : null });

    /// <summary>Counts one use of the accessible tools for the admin overview (kind and error type only, no content).</summary>
    [HttpPost("usage"), RequestSizeLimit(2000)]
    public async Task<IActionResult> Usage([FromBody] UsageInput input, [FromServices] AccessibilityUsageService usage, CancellationToken ct)
    {
        limits.Hit("voice-usage:user:" + current.User!.UserId, 300, TimeSpan.FromHours(1));
        await usage.RecordAsync(current.User!.UserId, input, ct);
        return Ok(new { recorded = true });
    }

    [HttpPost("session"), RequestSizeLimit(64000)]
    public async Task<IActionResult> Session([FromBody] VoiceSessionRequest input, CancellationToken ct)
    {
        if (input?.Consent != true) throw new ApiException(400, "consent_required", "Consent to voice processing is required.");
        var page = input.Page ?? new VoicePage(null, null, null, null, null, null);
        // Free tier: about 20 sessions a day per key, so a stuck page must not mint tokens in a loop.
        limits.Hit("voice:user:" + current.User!.UserId, 40, TimeSpan.FromHours(1));
        limits.Hit("voice:global", 300, TimeSpan.FromHours(1));
        var (token, expiresAt) = await voice.CreateTokenAsync(ct);
        return Ok(new { token, expiresAt, model = "models/" + voice.Model, instructions = RealtimeVoice.Instructions(input.InteractionLanguage == "ar", page, input.Sighted == true) });
    }
}
