using CodeMentorAI.Mvc.Assistant;
using CodeMentorAI.Mvc.Auth;
using Microsoft.AspNetCore.Mvc;

namespace CodeMentorAI.Mvc.Controllers;

/// <summary>/api/assistant/*: same contract as the Node server. Requires a signed-in session; the role and owner come from the session.</summary>
[Route("api/assistant"), RequireSession]
public class ApiAssistantController(AssistantService assistant, AssistantTools tools, AssistantLiveData live, ImageText imageText, CurrentSession current) : ControllerBase
{
        [HttpGet("status")]
    public IActionResult Status() => Ok(new { available = assistant.Available, provider = assistant.Local ? "local" : "external", role = AuthService.ApiRole(current.User!.RoleCode), tools = AssistantTools.ToolsFor(AuthService.ApiRole(current.User!.RoleCode), assistant.Local) });

    // Limits follow the account, not the session: signing in again must not reset them. Model calls cost money.
    private void Throttle(RateLimiter limiter)
    {
        var id = current.User!.UserId;
        limiter.Hit("assistant:user:" + id, 30, TimeSpan.FromMinutes(15));
        limiter.Hit("assistant-day:user:" + id, 200, TimeSpan.FromHours(24));
    }

    [HttpPost("chat"), RequireCsrf, RequestSizeLimit(4_000_000)]   // room for one 2 MB screenshot in base64
    public async Task<IActionResult> Chat([FromBody] ChatRequest body, [FromServices] RateLimiter limiter, CancellationToken ct)
    {
        Throttle(limiter);
        try
        {
            var user = current.User!;
            var role = AuthService.ApiRole(user.RoleCode);
            body ??= new ChatRequest(null, null, null, null);
            // A screenshot: its text is read on this server (Windows OCR) and answered like a typed message.
            string? read = null, imageStatus = null;
            if (body.Image is not null && assistant.Local && AssistantService.Image(body.Image) is { } image)
            {
                var ocr = await imageText.ReadAsync(image, ct);
                if (ocr is { Text.Length: > 0 })
                {
                    read = ocr.Text;
                    var typed = body.Question?.Trim() ?? "";
                    // A screenshot of a whole page with no question: say which page it is and ask what to explain, instead of
                    // treating every menu item on it as the question.
                    if (typed.Length == 0 && ocr.IsPage) imageStatus = "page:" + ocr.Title;
                    var question = typed.Length == 0 ? (ocr.IsPage ? ocr.Title : ocr.Text) : typed + "\n\n" + ocr.Text;
                    body = body with { Question = question.Length > 2000 ? question[..2000] : question, Image = null, Lang = typed.Length == 0 && ocr.Language == "ar" ? "ar" : body.Lang };
                }
                else imageStatus = ocr is null ? "ocr-unavailable" : "no-text";
            }
            // Questions about the account's own data are answered from SQL Server now, scoped to this user and role.
            var data = body.Question is { Length: > 0 and <= 2000 } q && body.Image is null
                ? await live.AnswerAsync(user.UserId, role, q, body.Lang == "ar" || q.Any(c => c >= '؀' && c <= 'ۿ'), ct) : null;
            var result = await assistant.ChatAsync((current.PublicId ?? Guid.Empty).ToString(), role, body, ct, data?.ToJson(), imageStatus);
            return Ok(new { text = result.Text, sources = result.Sources, conversationId = result.ConversationId, mode = result.Mode, imageText = read });
        }
        catch (AssistantException e) { throw new ApiException(e.Status, e.Code, e.Message); }
    }

    [HttpPost("tool"), RequireCsrf]
    public async Task<IActionResult> Tool([FromBody] System.Text.Json.Nodes.JsonObject body, [FromServices] RateLimiter limiter, CancellationToken ct)
    {
        Throttle(limiter);
        try { return Ok(await tools.RunAsync(new ToolUser(current.User!.UserId, AuthService.ApiRole(current.User.RoleCode)), body ?? new(), ct)); }
        catch (AssistantException e) { throw new ApiException(e.Status, e.Code, e.Message); }
    }
}
