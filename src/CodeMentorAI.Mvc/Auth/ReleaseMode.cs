using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Options;

namespace CodeMentorAI.Mvc.Auth;

/// <summary>
/// Release switch. Preview = the browser-only prototype areas (admin console, company portal, teacher area, peer mentoring,
/// community, freelance services, local portfolio, virtual internship, demo tour...). They keep sample data in the browser and
/// do not reach other users, so a public release leaves them off. Turn on with Features:Preview=true (set in Development).
/// </summary>
public sealed class FeatureOptions
{
    public bool Preview { get; set; }
}

/// <summary>Answers 404 (page) or a JSON 404 (/api) when the preview areas are switched off. Runs before sign-in checks, so a closed area does not even reveal that it exists.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class PreviewOnlyAttribute : Attribute, IResourceFilter
{
    public void OnResourceExecuting(ResourceExecutingContext ctx)
    {
        if (ctx.HttpContext.RequestServices.GetRequiredService<IOptions<FeatureOptions>>().Value.Preview) return;
        ctx.Result = ctx.HttpContext.Request.Path.StartsWithSegments("/api")
            ? new ObjectResult(new { error = new { code = "not_found", message = "Not found." } }) { StatusCode = 404 }
            : new NotFoundResult();
    }
    public void OnResourceExecuted(ResourceExecutedContext ctx) { }
}

/// <summary>/js/release-mode.js: tells the pages which areas are closed and hides every link to them (also links that scripts add later).</summary>
[ApiExplorerSettings(IgnoreApi = true)]
public sealed class ReleaseModeController(IOptions<FeatureOptions> features) : Controller
{
    // Page addresses have no extension. The scripts name pages by their file name ("login.html"), so cmPath() gives them that form.
    private const string UrlScript = """
(() => {
    const page = /^([^?#]*\/[a-z0-9-]+)(?=[?#]|$)/i, old = /\.html(?=[?#]|$)/;
    window.cmPath = () => location.pathname.endsWith("/") ? location.pathname + "index.html" : location.pathname.replace(page, "$1.html");
    window.cmCleanUrl = url => String(url).replace(old, "");
    window.cmNext = () => { const next = new URLSearchParams(location.search).get("next"); return next && next.replace(page, "$1.html"); };
    // Links show and open the clean address directly instead of going through the redirect.
    const clean = event => {
        const a = event.target.closest?.("a[href]"), raw = a?.getAttribute("href");
        if (!raw || !old.test(raw) || a.origin !== location.origin) return;
        const target = new URL(cmCleanUrl(a.href)); if (target.pathname === "/index") target.pathname = "/";
        a.href = target.href;
    };
    ["pointerover", "focusin", "click"].forEach(type => document.addEventListener(type, clean, true));
})();
""";

    private const string HideScript = """
(() => {
    if (window.cmRelease.preview) return;
    const closed = /(^|\/)(admin-[a-z-]+|teacher-[a-z-]+|company-[a-z-]+|community|freelance-services|peer-mentoring|mentoring-details|service-details|service-draft|showcase|student-public-profile|career|local-portfolio|mentor-studio|messages|requests|virtual-internship|subscription|demo)\.html$/i;
    const style = document.createElement("style");
    style.textContent = "[data-release-closed],[data-preview-only]{display:none !important}";
    (document.head || document.documentElement).append(style);
    const wrapperOf = a => {
        const w = a.closest("li, .nav-item, .sidebar-link, .footer-link");
        if (w && w.querySelectorAll("a[href]").length === 1) return w;
        const p = a.closest("p");   // "Hiring talent? Company login" style sentences: hide the whole line, not just the link
        return p && p.tagName === "P" && p.querySelectorAll("a[href]").length === 1 && p.textContent.length < 90 ? p : a;
    };
    function sweep(root) {
        (root.querySelectorAll ? root : document).querySelectorAll("a[href]").forEach(a => {
            if (a.hasAttribute("data-release-closed")) return;
            const raw = a.getAttribute("href");
            if (raw.startsWith("#") && raw.length > 1) { const t = document.getElementById(raw.slice(1)); if (t && t.hasAttribute("data-preview-only")) { wrapperOf(a).setAttribute("data-release-closed", ""); a.setAttribute("tabindex", "-1"); } return; }
            let path; try { path = new URL(raw, location.href).pathname; } catch { return; }
            if (closed.test(path)) { wrapperOf(a).setAttribute("data-release-closed", ""); a.setAttribute("tabindex", "-1"); }
        });
    }
    const start = () => { sweep(document); new MutationObserver(() => sweep(document)).observe(document.body, { childList: true, subtree: true }); };
    document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
})();
""";

    [HttpGet("/js/release-mode.js")]
    public IActionResult Script()
    {
        Response.Headers.CacheControl = "no-cache";
        return Content($"window.cmRelease = {{ preview: {(features.Value.Preview ? "true" : "false")} }};\n{UrlScript}\n{HideScript}", "text/javascript");
    }
}
