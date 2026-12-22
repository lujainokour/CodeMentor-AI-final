using System.Net;
using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Assistant;
using Microsoft.AspNetCore.Mvc.Testing;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>The CodeMentor assistant model (AI/assistant_*.onnx + assistant_index.json), trained in training/assistant.</summary>
public sealed class LocalAssistantTests
{
    private static readonly LocalModels Models = new();
    private static readonly LocalModelClient Client = new(Models);

    private static JsonObject Ask(string question, string lang = "English", JsonObject? page = null)
    {
        var data = new JsonObject { ["language"] = lang, ["role"] = "student", ["question"] = question, ["history"] = new JsonArray(), ["references"] = new JsonArray() };
        if (page is not null) data["page"] = page;
        return Client.AskAsync("", data, CancellationToken.None).Result!.AsObject();
    }

    [Theory]
    [InlineData("C# and C++ are languages!", "csharp and cpp are languages")]
    [InlineData("شو يعني الدّالة؟", "شو يعني الداله")]
    [InlineData("أإآ ة ى", "ااا ه ي")]
    public void Normalisation_matches_the_training_script(string input, string expected) => Assert.Equal(expected, TextNorm.Normalize(input));

    [Theory]
    [InlineData("what is a variable in python", "concept")]
    [InlineData("NameError: name 'total' is not defined", "error")]
    [InlineData("give me a hint please", "hint")]
    [InlineData("how am i doing", "progress")]
    [InlineData("tell me a joke", "off_topic")]
    [InlineData("شو يعني متغير", "concept")]
    [InlineData("علقت بالتمرين", "hint")]
    public void Intent_model_routes_typical_questions(string question, string intent) => Assert.Equal(intent, Models.Intent(TextNorm.Normalize(question)).Label);

    [Theory]
    [InlineData("IndentationError: expected an indented block", "indentation")]
    [InlineData("ZeroDivisionError: division by zero", "zero_division")]
    [InlineData("java.lang.NullPointerException", "null_reference")]
    [InlineData("IndexError: list index out of range", "index")]
    public void Error_model_names_the_error_type(string text, string type) => Assert.Equal(type, Models.Error(TextNorm.Normalize(text)).Label);

    [Fact]
    public void Concept_answers_come_from_the_lessons_with_a_link()
    {
        var r = Ask("what is a variable in python");
        Assert.Contains("Variables", r["text"]!.GetValue<string>());
        Assert.StartsWith("pages/student/lesson.html?lesson=", r["links"]!.AsArray()[0]!["url"]!.GetValue<string>());
        var ar = Ask("شو يعني الحلقات", "Arabic");
        Assert.Contains("loop", ar["text"]!.GetValue<string>(), StringComparison.OrdinalIgnoreCase);   // Arabic question → English lesson through the glossary
    }

    [Fact]
    public void Python_and_CSharp_retrieval_chunks_have_reviewed_Arabic_explanations()
    {
        var chunks = Models.Chunks.Where(c => c.Language is "Python" or "C#").ToArray();
        Assert.Equal(24, chunks.Length);
        foreach (var chunk in chunks)
        {
            Assert.Matches("[ء-ي]", chunk.TitleAr);
            Assert.Matches("[ء-ي]", chunk.SummaryAr);
            Assert.NotNull(chunk.KeyPointsAr);
            Assert.Equal(3, chunk.KeyPointsAr.Length);
            Assert.All(chunk.KeyPointsAr, point => Assert.Matches("[ء-ي]", point));
        }
    }

    [Theory]
    [InlineData("what is a variable in python", "Python", "variables")]
    [InlineData("اشرح Console.ReadLine بالعربية", "C#", "input-output")]
    public void Arabic_concept_explanations_translate_the_retrieved_body(string question, string language, string lesson)
    {
        var text = Ask(question, "Arabic", new JsonObject { ["language"] = language, ["kind"] = "workspace", ["code"] = language == "C#" ? "string name = Console.ReadLine();" : "name = 1" })["text"]!.GetValue<string>();
        var chunk = Models.Chunks.Single(c => c.Language == language && c.LessonId == lesson);
        Assert.DoesNotContain(chunk.Summary, text);
        Assert.Contains("أهم النقاط", text);
        Assert.Contains("مثال من الدرس", text);
    }

    [Fact]
    public void Unknown_topics_and_off_topic_questions_are_not_guessed()
    {
        Assert.Contains("couldn't find", Ask("explain quantum entanglement")["text"]!.GetValue<string>());
        Assert.Contains("programming assistant", Ask("what's the weather today")["text"]!.GetValue<string>());
    }

    [Fact]
    public void Solution_requests_get_steps_and_never_code()
    {
        foreach (var q in new[] { "give me the full solution", "write the code for this task", "اعطيني الحل", "حللي التمرين" })
        {
            var text = Ask(q, q.Any(c => c >= '؀') ? "Arabic" : "English")["text"]!.GetValue<string>();
            Assert.DoesNotContain("```", text);
            Assert.True(text.Contains("won't write") || text.Contains("ما بعطي") || text.Contains("step"), q);
        }
    }

    [Fact]
    public void The_lesson_index_never_contains_practice_solutions()
    {
        Assert.NotEmpty(Models.Chunks);
        using var stream = typeof(LocalModels).Assembly.GetManifestResourceStream("CodeMentorAI.Mvc.AI.assistant_index.json")!;
        var json = new StreamReader(stream).ReadToEnd();
        Assert.DoesNotContain("\"solution\"", json);
        Assert.DoesNotContain("\"starter\"", json);
    }

    [Fact]
    public void Errors_get_an_explanation_and_a_guiding_question()
    {
        var text = Ask("Traceback (most recent call last): line 3 NameError: name 'total' is not defined", page: new JsonObject { ["code"] = "x = 1\nprint(x)\nprint(total)" })["text"]!.GetValue<string>();
        Assert.Contains("Name not defined", text);
        Assert.Contains("line 3", text);
        Assert.Contains("print(total)", text);
        Assert.Contains("Ask yourself", text);
    }

    [Fact]
    public void Screenshots_get_an_honest_text_only_message()
    {
        var data = new JsonObject { ["language"] = "English", ["question"] = "Please explain what is in this screenshot and help me with it.", ["history"] = new JsonArray(), ["references"] = new JsonArray() };
        var text = Client.AskAsync("", data, CancellationToken.None, new ModelImage("image/png", [1])).Result!["text"]!.GetValue<string>();
        Assert.Contains("cannot read images", text);
    }

    // ---------------- knowledge base (training/assistant/data/my_answers.csv) ----------------
    private static JsonObject AskAs(string role, string question)
    {
        var ar = question.Any(c => c >= '؀' && c <= 'ۿ');
        var data = new JsonObject { ["language"] = ar ? "Arabic" : "English", ["role"] = role, ["question"] = question, ["history"] = new JsonArray(), ["references"] = new JsonArray() };
        return Client.AskAsync("", data, CancellationToken.None).Result!.AsObject();
    }

    [Fact]
    public void Knowledge_base_search_matches_the_training_script()
    {
        // Values printed by faq.py for the same questions (word + char_wb TF-IDF, synonyms, glossary).
        Assert.Equal("احكيلي الشخص الي صمم هاد الموقع kperson kcreate ksite", Models.FaqText(TextNorm.Normalize("احكيلي عن الشخص الي صمم هاد الموقع؟")));
        foreach (var (q, first, score) in new[] { ("احكيلي عن الشخص الي صمم هاد الموقع؟", "who made this website", 0.81432), ("how do I book a session", "how do i book a session", 1.0), ("كيف بيشتغل الدفع بكليك", "how do i pay", 0.87571), ("what is recursion", "what is recursion", 1.0) })
        {
            var hit = Models.SearchFaq(q, "student")!.Value;
            Assert.Equal(first, hit.Answer.Question, ignoreCase: true);
            Assert.Equal(score, hit.Score, 3);
        }
    }

    [Fact]
    public void Questions_about_the_creator_and_the_site_are_answered_from_the_knowledge_base()
    {
        var ar = AskAs("admin", "احكيلي عن الشخص الي صمم هاد الموقع؟");
        Assert.Equal("knowledge", ar["intent"]!.GetValue<string>());
        Assert.Contains("لجين", ar["text"]!.GetValue<string>());
        Assert.Contains("Lujain", AskAs("student", "who made this website?")["text"]!.GetValue<string>());
        Assert.Contains("ASP.NET Core", AskAs("company", "what technologies is this site built with")["text"]!.GetValue<string>());
        Assert.Contains("CliQ", AskAs("student", "كيف ادفع")["text"]!.GetValue<string>());
    }

    [Fact]
    public void Knowledge_answers_fit_the_account_type()
    {
        var company = AskAs("company", "how do I post a job");
        Assert.Contains("Opportunities & Jobs", company["text"]!.GetValue<string>());
        Assert.Equal("pages/company/company-jobs.html", company["links"]!.AsArray()[0]!["url"]!.GetValue<string>());
        var admin = AskAs("admin", "how do I confirm a booking");
        Assert.Contains("Platform bookings", admin["text"]!.GetValue<string>());
        Assert.DoesNotContain("Opportunities & Jobs", AskAs("student", "how do I post a job")["text"]!.GetValue<string>());   // company-only answer
    }

    [Fact]
    public void Lesson_questions_errors_and_hints_do_not_go_to_the_knowledge_base()
    {
        Assert.NotEqual("knowledge", Ask("what is a variable in python")["intent"]!.GetValue<string>());
        Assert.Equal("error", Ask("NameError: name 'total' is not defined")["intent"]!.GetValue<string>());
        Assert.Equal("hint", Ask("give me the full solution")["intent"]!.GetValue<string>());
        var oop = Ask("explain inheritance");                     // not in the lessons: the knowledge base fills the gap
        Assert.Equal("knowledge", oop["intent"]!.GetValue<string>());
        Assert.Contains("extends", oop["text"]!.GetValue<string>());
    }

    // ---------------- generative model (RAG prompt) ----------------
    [Fact]
    public void The_llm_prompt_holds_the_retrieved_context_in_the_training_format()
    {
        JsonObject D(string q, string role = "student") => new() { ["language"] = q.Any(c => c >= '؀' && c <= 'ۿ') ? "Arabic" : "English", ["role"] = role, ["question"] = q, ["history"] = new JsonArray(), ["references"] = new JsonArray() };
        var (_, lesson) = Client.ChatWithPrompt(D("what is a variable in python"), false);
        Assert.StartsWith("Account: student\nContext:\n[1] Lesson: Python · Variables", lesson);
        Assert.EndsWith("\n\nQuestion: what is a variable in python", lesson);
        var (_, kb) = Client.ChatWithPrompt(D("احكيلي عن الشخص الي صمم هاد الموقع؟", "admin"), false);
        Assert.Contains("Account: admin", kb);
        Assert.Contains("CodeMentor answer: who made this website", kb);
        var (_, err) = Client.ChatWithPrompt(D("IndexError: list index out of range"), false);
        Assert.Contains("[1] Error type: Index or key out of range", err);
        Assert.Null(Client.ChatWithPrompt(D("hello"), false).Prompt);           // greetings keep the fixed reply
        Assert.False(Client.Generative);                                         // no LLM given: retrieval answers only
    }

    [Fact]
    public void The_llm_chat_format_is_the_qwen_template_used_in_training() =>
        Assert.Equal("<|im_start|>system\nS<|im_end|>\n<|im_start|>user\nU<|im_end|>\n<|im_start|>assistant\n", LocalLlm.ChatPrompt("S", "U"));

    [Fact]
    public void Grounding_is_the_share_of_answer_words_found_in_the_context()
    {
        Assert.Equal(1.0, LocalModelClient.Grounding("A variable stores a value", "Context: a variable stores one value. Question: what is a variable"));
        Assert.Equal(0.5, LocalModelClient.Grounding("variable newsletter", "variable"));
        Assert.Equal(1.0, LocalModelClient.Grounding("ok", "anything"));   // no content words: nothing to check
    }

    // ---------------- reasoning: follow-ups, relevant context, answer checks ----------------
    [Theory]
    [InlineData("and in Java?", true)]
    [InlineData("طيب اعطيني مثال ثاني", true)]
    [InlineData("طيب ليش ما بستخدم if بدالها؟", true)]
    [InlineData("what is a dictionary in python?", false)]
    [InlineData("explain recursion like I'm 10 years old", false)]
    public void Follow_ups_are_recognised(string q, bool followUp) => Assert.Equal(followUp, LocalModelClient.IsFollowUp(TextNorm.Normalize(q)));

    [Fact]
    public void A_follow_up_is_answered_with_the_earlier_question()
    {
        Assert.Equal("what is a dictionary in Java?", LocalModelClient.FullQuestion("and in Java?", ["what is a dictionary in python?"], "Java"));
        Assert.Contains("explain try and except in python", LocalModelClient.FullQuestion("طيب ليش ما بستخدم if بدالها؟", ["explain try and except in python"], null));
        var history = new JsonArray(new JsonObject { ["question"] = "what is a dictionary in python?", ["answer"] = "A dictionary maps keys to values." });
        var data = new JsonObject { ["language"] = "English", ["role"] = "student", ["question"] = "and in Java?", ["history"] = history, ["references"] = new JsonArray() };
        var (reply, prompt) = Client.ChatWithPrompt(data, false);
        Assert.Contains("Earlier conversation:\nQ: what is a dictionary in python?\nA: A dictionary maps keys to values.", prompt);
        Assert.EndsWith("Question: what is a dictionary in Java?", prompt);
        Assert.True(reply["followUp"]!.GetValue<bool>());
        Assert.DoesNotContain("Lesson: Python", prompt);                 // Java was named: no Python lesson as context
    }

    [Fact]
    public void Context_about_something_else_is_not_used()
    {
        Assert.False(Client.Covers("is it better to use a list or a set to check if a name exists?", "List<T> · C# List<string> names = new List<string>(); check names"));
        Assert.True(Client.Covers("what is the difference between an array and a linked list?", "An array keeps items next to each other. A linked list stores nodes."));
        Assert.False(Client.Covers("what's the difference between let and const?", "=== compares value and type with no conversion"));
    }

    [Fact]
    public void Answers_in_the_wrong_language_echoes_and_loops_are_rejected()
    {
        Assert.Null(LocalModelClient.Rejected("A set is faster for membership tests than a list.", 0.05, general: true, arabic: false, "concept"));
        Assert.Equal("grounding", LocalModelClient.Rejected("A set is faster for membership tests than a list.", 0.2, general: false, arabic: false, "concept"));
        Assert.Equal("language", LocalModelClient.Rejected("Exception handling catches errors so the program can react.", 1, general: false, arabic: true, "knowledge"));
        Assert.Equal("echo", LocalModelClient.Rejected("Account: student\nContext:\n(no matching CodeMentor content)", 1, general: true, arabic: false, "concept"));
        Assert.Equal("cjk", LocalModelClient.Rejected("A variable 变量 stores a value in memory.", 1, general: false, arabic: false, "concept"));
    }

    private static string RepoRoot([System.Runtime.CompilerServices.CallerFilePath] string file = "") => Path.GetFullPath(Path.Combine(Path.GetDirectoryName(file)!, "..", ".."));

    /// <summary>Runs the real exported model (AI/llm) when it is installed on this machine; skipped silently otherwise.</summary>
    [Fact]
    public async Task The_fine_tuned_model_answers_from_the_context_or_falls_back()
    {
        var llmDir = Path.Combine(RepoRoot(), "src", "CodeMentorAI.Mvc", "AI", "llm");
        if (!File.Exists(Path.Combine(llmDir, "genai_config.json"))) return;
        using var llm = new LocalLlm(llmDir, Microsoft.Extensions.Logging.Abstractions.NullLogger<LocalLlm>.Instance);
        var client = new LocalModelClient(Models, llm);
        JsonObject D(string q, string role = "student") => new() { ["language"] = q.Any(c => c >= '؀' && c <= 'ۿ') ? "Arabic" : "English", ["role"] = role, ["question"] = q, ["history"] = new JsonArray(), ["references"] = new JsonArray() };
        var concept = (await client.AskAsync("", D("what is a variable in python"), CancellationToken.None))!.AsObject();
        Assert.True(concept["generated"]?.GetValue<bool>() == true, concept.ToJsonString());
        Assert.Contains("variable", concept["text"]!.GetValue<string>(), StringComparison.OrdinalIgnoreCase);
        var solution = (await client.AskAsync("", D("give me the full solution"), CancellationToken.None))!["text"]!.GetValue<string>();
        Assert.DoesNotContain("```", solution);
        foreach (var (q, role) in new[] { ("how can I find good junior developers on this platform?", "company"), ("شو الفرق بين list و tuple ببايثون؟", "student") })
        {
            var r = (await client.AskAsync("", D(q, role), CancellationToken.None))!.AsObject();
            Assert.True(r["generated"] is null || r["grounding"]!.GetValue<double>() >= LocalModelClient.MinGrounding, r.ToJsonString());
        }
    }

    [Fact]
    public void Rubric_check_quotes_the_student_answer()
    {
        var rubric = new JsonArray(new JsonObject { ["id"] = "iterations" }, new JsonObject { ["id"] = "counter" });
        const string answer = "The body runs zero times. The counter stays 0.";
        var checks = Client.AskAsync("", new JsonObject { ["rubric"] = rubric, ["answer"] = answer }, CancellationToken.None).Result!["checks"]!.AsArray();
        Assert.All(checks, c => { Assert.True(c!["met"]!.GetValue<bool>()); Assert.Contains(c["evidence"]!.GetValue<string>(), answer); });
    }
}

/// <summary>End to end: the assistant answers with no API key and no consent box, because nothing leaves the server.</summary>
[Collection("app")]
public sealed class LocalAssistantApiTests(AppFactory app)
{
    [Fact]
    public async Task Status_reports_the_local_model_and_chat_works_without_a_key()
    {
        var email = await app.RegisterConfirmedStudentAsync();
        var c = new Client(app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("http://localhost") }));
        Assert.Equal(HttpStatusCode.OK, (await c.LoginAsync(email)).Status);
        var status = (await c.GetAsync("/api/assistant/status")).Body!;
        Assert.True(status["available"]!.GetValue<bool>());
        Assert.Equal("local", status["provider"]!.GetValue<string>());
        Assert.All(status["tools"]!.AsArray(), t => Assert.Equal("none", t!["consent"]!.GetValue<string>()));
        var reply = await c.PostAsync("/api/assistant/chat", new { question = "what is a for loop in python", lang = "en" }, withCsrf: true);
        Assert.Equal(HttpStatusCode.OK, reply.Status);
        Assert.Equal("local", reply.Body!["mode"]!.GetValue<string>());
        Assert.Contains(reply.Body["sources"]!.AsArray(), s => s!["url"]!.GetValue<string>().StartsWith("pages/student/lesson.html"));
    }
}
