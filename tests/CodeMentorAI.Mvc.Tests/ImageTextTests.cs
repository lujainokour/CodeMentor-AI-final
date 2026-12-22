using System.Net;
using CodeMentorAI.Mvc.Assistant;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>Screenshots: the text is read on the server with Windows OCR (AI/windows-ocr.ps1) and answered like a typed message.</summary>
public sealed class ImageTextChooseTests
{
    [Fact]
    public void Arabic_lines_are_put_back_in_reading_order()
    {
        var r = ImageText.Choose("f 09-tkl tuple s list", "ببايثون؟ tuple و list بين الفرق شو");
        Assert.Equal("ar", r.Language);
        Assert.Equal("شو الفرق بين list و tuple ببايثون؟", r.Text);
    }

    [Fact]
    public void Code_and_english_screenshots_use_the_english_reading()
    {
        var r = ImageText.Choose("IndexError: list index out of range", ":IndexError list index out of range");
        Assert.Equal("en", r.Language);
        Assert.Equal("IndexError: list index out of range", r.Text);
        Assert.Equal("", ImageText.Choose("", "").Text);
    }
}

public sealed class TypoTests
{
    [Theory]
    [InlineData("total = 0\nfor i in range(5):\n    total += i\nprint(totl)", "totl", "total", 4)]
    [InlineData("int count = 0;\ncount++;\nConsole.WriteLine(cuont);", "cuont", "count", 3)]
    [InlineData("name = input()\nprint(\"hi \" + nmae)", "nmae", "name", 2)]
    public void A_name_one_letter_away_from_an_assigned_name_is_a_typo(string code, string typo, string intended, int line) =>
        Assert.Equal((typo, intended, line), LocalModelClient.Typo(code));

    [Theory]
    [InlineData("total = 0\nfor i in range(5):\n    total += i\nprint(total)")]
    [InlineData("what is the difference between list and tuple")]
    [InlineData("Traceback (most recent call last):\n  File \"main.py\", line 4\n    print(nums[5])\nIndexError: list index out of range")]
    [InlineData("x = 1\ny = x + 1\nprint(y)")]
    public void Correct_code_and_plain_questions_have_no_typo(string text) => Assert.Null(LocalModelClient.Typo(text));
}

[Collection("app")]
public sealed class ImageTextApiTests(AppFactory app)
{
    private static string Png(string name) => "data:image/png;base64," + Convert.ToBase64String(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "ocr", name + ".png")));

    private async Task<Client> Student()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = app.NewClient();
        Assert.Equal(HttpStatusCode.OK, (await c.LoginAsync(email)).Status);
        return c;
    }

    private static async Task<(string Text, string? Read)> Send(Client c, string image, string question = "")
    {
        var r = await c.PostAsync("/api/assistant/chat", new { question, image = new { data = image } }, withCsrf: true);
        Assert.Equal(HttpStatusCode.OK, r.Status);
        return (r.Body!["text"]!.GetValue<string>(), r.Body["imageText"]?.GetValue<string>());
    }

    [Fact]
    public async Task A_traceback_screenshot_is_read_and_explained()
    {
        if (!OperatingSystem.IsWindows()) return;
        var c = await Student();
        var (text, read) = await Send(c, Png("py-traceback"));
        Assert.Contains("IndexError: list index out of range", read);
        Assert.DoesNotContain("cannot read images", text);
        Assert.Contains("index", text, StringComparison.OrdinalIgnoreCase);
        await Task.Delay(1100);                                                          // one message per second per conversation
        var (ar, arRead) = await Send(c, Png("arabic-question"));
        Assert.Equal("شو الفرق بين list و tuple ببايثون؟", arRead);
        Assert.Matches("[ء-ي]", ar);                                                      // answered in Arabic
    }

    [Fact]
    public async Task A_picture_without_text_gets_a_helpful_reply()
    {
        if (!OperatingSystem.IsWindows()) return;
        var (text, read) = await Send(await Student(), Png("photo"));
        Assert.Null(read);
        Assert.Contains("couldn't find any text", text);
        Assert.Contains("Tell me in words", text);
    }

    [Fact]
    public async Task Code_with_a_typo_in_a_screenshot_gets_pointed_at_the_name()
    {
        if (!OperatingSystem.IsWindows()) return;
        var (text, read) = await Send(await Student(), Png("code"), "why is this wrong?");
        Assert.Contains("print(totl)", read);
        Assert.Contains("`totl` on line 4", text);   // the line inside the code, not counting the typed question
        Assert.Contains("`total`", text);
    }
}
