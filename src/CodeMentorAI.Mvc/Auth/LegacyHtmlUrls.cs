using System.Text.RegularExpressions;

namespace CodeMentorAI.Mvc.Auth;

/// <summary>Old page addresses ended in .html. They redirect to the clean route (/pages/auth/login.html -> /pages/auth/login), so saved links keep working.</summary>
public sealed partial class LegacyHtmlUrls(RequestDelegate next)
{
    // Plain segments only, so the target always stays on this site.
    [GeneratedRegex(@"^((?:/[A-Za-z0-9-]+)+)\.html$")] private static partial Regex OldAddress();

    public Task InvokeAsync(HttpContext http)
    {
        var req = http.Request;
        if ((HttpMethods.IsGet(req.Method) || HttpMethods.IsHead(req.Method)) && OldAddress().Match(req.Path.Value ?? "") is { Success: true } m)
        {
            var path = m.Groups[1].Value;
            http.Response.Redirect(req.PathBase + (path == "/index" ? "/" : path) + req.QueryString);   // temporary: the browser does not remember it
            return Task.CompletedTask;
        }
        return next(http);
    }
}
