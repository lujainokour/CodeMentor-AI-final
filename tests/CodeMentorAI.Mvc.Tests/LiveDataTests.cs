using CodeMentorAI.Mvc.Assistant;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>Which questions get live numbers from the database (AssistantLiveData.Detect), per role.</summary>
public sealed class LiveDataDetectionTests
{
    [Theory]
    [InlineData("خبرني عن عدد الطلاب الي بحاجه ل اهتمام ؟", "attention")]
    [InlineData("كم طالب بحاجة لاهتمام؟", "attention")]
    [InlineData("مين الطلاب المتعثرين؟", "attention")]
    [InlineData("how many students are at risk?", "attention")]
    [InlineData("which students need attention", "attention")]
    [InlineData("show me struggling students", "attention")]
    [InlineData("كم طالب نشط اليوم؟", "activity")]
    [InlineData("how many students were active this week", "activity")]
    [InlineData("كم عدد الطلاب على الموقع؟", "users")]
    [InlineData("how many companies are registered", "users")]
    [InlineData("شو متوسط الاتقان عند الطلاب؟", "mastery")]
    [InlineData("what are the weakest topics", "mastery")]
    [InlineData("كم حجز في؟", "bookings")]
    [InlineData("how many bookings are pending", "bookings")]
    [InlineData("كم الارباح هالشهر؟", "payments")]
    [InlineData("total revenue", "payments")]
    [InlineData("كم تقديم على الوظائف؟", "jobs")]
    public void Admin_data_questions(string q, string topic) => Assert.Equal(topic, AssistantLiveData.Detect("admin", q));

    [Theory]
    [InlineData("كيف وضعي؟", "progress")]
    [InlineData("شو مستواي؟", "progress")]
    [InlineData("وين وصلت؟", "progress")]
    [InlineData("how am I doing?", "progress")]
    [InlineData("what is my level", "progress")]
    [InlineData("show my progress", "progress")]
    [InlineData("what are my weak topics", "progress")]
    [InlineData("كم حجز عندي؟", "bookings")]
    [InlineData("show my bookings", "bookings")]
    [InlineData("شو صار بطلباتي على الوظائف؟", "jobs")]
    [InlineData("did my job applications get accepted", "jobs")]
    [InlineData("كم دفعت؟ دفعاتي", "payments")]
    public void Student_own_data_questions(string q, string topic) => Assert.Equal(topic, AssistantLiveData.Detect("student", q));

    [Theory]
    [InlineData("كم متقدم عندي على الوظائف؟", "jobs")]
    [InlineData("how many applicants do I have", "jobs")]
    [InlineData("show my job posts", "jobs")]
    [InlineData("كم فرصة نشرت؟ شو وضع الفرص", "jobs")]
    [InlineData("how many applications this week", "jobs")]
    [InlineData("list my candidates", "jobs")]
    [InlineData("كم تسليم بستنى مراجعة؟", "reviews")]
    [InlineData("any submissions to review?", "reviews")]
    [InlineData("كم رسالة عندي؟", "messages")]
    [InlineData("do I have new messages", "messages")]
    public void Company_own_data_questions(string q, string topic) => Assert.Equal(topic, AssistantLiveData.Detect("company", q));

    [Theory]
    [InlineData("admin", "how do I confirm a booking")]
    [InlineData("student", "كيف احجز جلسة؟")]
    [InlineData("student", "what payment methods do you accept")]
    [InlineData("student", "what is a variable in python")]
    [InlineData("student", "how many students need attention")]     // admin-only numbers
    [InlineData("company", "how do I post a job")]
    [InlineData("admin", "احكيلي عن الشخص الي صمم هاد الموقع؟")]
    [InlineData("student", "IndexError: list index out of range")]
    public void Other_questions_are_not_data_questions(string role, string q) => Assert.Null(AssistantLiveData.Detect(role, q));
}

/// <summary>End to end: data questions are answered with numbers read from the database now, scoped to the signed-in account.</summary>
[Collection("app")]
public sealed class LiveDataApiTests(AppFactory app)
{
    private async Task<Client> SignIn(string role)
    {
        var email = AppFactory.NewEmail(role); await app.CreateAccountAsync(email, role[..1].ToUpperInvariant() + role[1..]);
        var c = app.NewClient();
        Assert.Equal(System.Net.HttpStatusCode.OK, (await c.LoginAsync(email, role: role)).Status);
        return c;
    }

    private static async Task<(string Text, string[] Links)> Ask(Client c, string q)
    {
        var r = await c.PostAsync("/api/assistant/chat", new { question = q, lang = q.Any(ch => ch >= '؀' && ch <= 'ۿ') ? "ar" : "en" }, withCsrf: true);
        Assert.Equal(System.Net.HttpStatusCode.OK, r.Status);
        return (r.Body!["text"]!.GetValue<string>(), r.Body["sources"]!.AsArray().Select(s => s!["url"]!.GetValue<string>()).ToArray());
    }

    [Fact]
    public async Task Admin_gets_live_numbers_for_students_who_need_attention()
    {
        var admin = await SignIn("admin");
        var (text, links) = await Ask(admin, "خبرني عن عدد الطلاب الي بحاجه ل اهتمام ؟");
        Assert.Matches(@"\d", text);
        Assert.Contains("pages/admin/admin-insights.html", links);
        Assert.DoesNotContain("ما عندي جواب أكيد", text);
        var (en, _) = await Ask(admin, "how many companies are registered?");
        Assert.Contains("compan", en, StringComparison.OrdinalIgnoreCase);
        Assert.Matches(@"\d", en);
    }

    [Fact]
    public async Task Students_and_companies_see_only_their_own_numbers()
    {
        var student = await SignIn("student");
        var (mine, links) = await Ask(student, "how am I doing?");
        Assert.Contains("pages/student/progress.html", links);
        Assert.Contains("Lessons completed: 0", mine);                           // a new account: its own (empty) record
        var (other, otherLinks) = await Ask(student, "how many students need attention?");
        Assert.DoesNotContain("pages/admin/admin-insights.html", otherLinks);    // admin numbers are never given to a student
        Assert.DoesNotContain("according to the risk model", other);
        var company = await SignIn("company");
        var (apps, appLinks) = await Ask(company, "how many applicants do I have?");
        Assert.Contains("pages/company/company-applications.html", appLinks);
        Assert.Contains("0", apps);                                              // a new company: no applications of its own
    }
}
