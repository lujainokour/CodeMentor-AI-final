using CodeMentorAI.Mvc.Assistant;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>Page context and screenshot validation for the context-aware assistant.</summary>
public sealed class AssistantContextTests
{
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0];

    [Fact]
    public void Page_context_is_clipped_and_unknown_kinds_become_page()
    {
        var page = AssistantService.PageData(new PageContext("/pages/student/lesson.html", "Lesson", "python", "hack", "variables", "Variables", new string('x', 9000), new string('c', 9000), "Traceback: NameError"))!;
        Assert.Equal("page", page["kind"]!.GetValue<string>());
        Assert.True(page["excerpt"]!.GetValue<string>().Length <= 2501);
        Assert.True(page["code"]!.GetValue<string>().Length <= 4001);
        Assert.Equal("Traceback: NameError", page["lastError"]!.GetValue<string>());
        Assert.Null(AssistantService.PageData(null));
        Assert.Null(AssistantService.PageData(new PageContext(null, null, null, "lesson", null, null, null, null, null)));   // nothing useful
    }

    [Fact]
    public void Images_are_checked_by_content_and_size()
    {
        var ok = AssistantService.Image(new ChatImage("image/png", "data:image/png;base64," + Convert.ToBase64String(Png)))!;
        Assert.Equal("image/png", ok.MimeType);
        var jpeg = AssistantService.Image(new ChatImage("image/png", Convert.ToBase64String([0xFF, 0xD8, 0xFF, 0xE0, 1, 2])))!;
        Assert.Equal("image/jpeg", jpeg.MimeType);   // the declared type is ignored; the bytes decide
        Assert.Equal("bad_image", Assert.Throws<AssistantException>(() => AssistantService.Image(new ChatImage("image/png", Convert.ToBase64String("<svg onload=x>"u8.ToArray())))).Code);
        Assert.Equal("bad_image", Assert.Throws<AssistantException>(() => AssistantService.Image(new ChatImage("image/png", "not base64!!"))).Code);
        var big = new byte[2 * 1024 * 1024 + 10]; Png.CopyTo(big, 0);
        Assert.Equal("image_too_large", Assert.Throws<AssistantException>(() => AssistantService.Image(new ChatImage("image/png", Convert.ToBase64String(big)))).Code);
        Assert.Null(AssistantService.Image(null));
    }
}
