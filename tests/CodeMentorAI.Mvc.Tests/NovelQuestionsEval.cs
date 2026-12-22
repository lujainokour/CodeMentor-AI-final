using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Nodes;
using CodeMentorAI.Mvc.Assistant;

namespace CodeMentorAI.Mvc.Tests;

/// <summary>
/// Evaluation (not a unit test): 20 new questions that are not in any training or knowledge-base file, asked to the real assistant
/// with the fine-tuned model, including follow-ups that only make sense with the previous turn. Runs only when CM_EVAL=1 and the
/// model is installed; writes training/assistant/reports/llm_novel_eval.json (answers are judged by hand in the doc).
///   set CM_EVAL=1 &amp;&amp; dotnet test --filter NovelQuestionsEval
/// </summary>
public sealed class NovelQuestionsEval
{
    // Each inner array is one conversation; later entries are follow-ups to the earlier ones.
    public static readonly string[][] Conversations =
    [
        ["What's the difference between a while loop and a for loop, and when should I pick each one?"],
        ["شو الفرق بين == و = ؟"],
        ["why does my function return None?\ndef add(a, b):\n    print(a + b)\nx = add(2, 3)\nprint(x)"],
        ["what is a dictionary in python?", "طيب اعطيني مثال ثاني", "and in Java?"],
        ["explain recursion like I'm 10 years old"],
        ["is it better to use a list or a set to check if a name already exists? why?"],
        ["ليش لازم اكتب return بالدالة؟ مش كفاية print؟"],
        ["This code prints 0 1 2 3 4 but I wanted 1 to 5:\nfor i in range(5):\n    print(i)\nwhat should I change?"],
        ["what does self mean in a python class?"],
        ["explain try and except in python", "طيب ليش ما بستخدم if بدالها؟"],
        ["TypeError: can only concatenate str (not \"int\") to str — what does it mean?"],
        ["كيف بحسب مجموع الأرقام الزوجية بقائمة؟ بدون ما تعطيني الحل كامل"],
        ["what is the difference between an array and a linked list?"],
        ["In JavaScript, what's the difference between let and const?"],
        ["explain what an API is with a real example"],
        ["شو يعني variable scope؟"],
        ["how do I book a session, and can I cancel it later?"],
    ];

    [Fact]
    public async Task Run()
    {
        if (Environment.GetEnvironmentVariable("CM_EVAL") != "1") return;
        var root = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(Where())!, "..", ".."));
        var dir = Path.Combine(root, "src", "CodeMentorAI.Mvc", "AI", "llm");
        if (!File.Exists(Path.Combine(dir, "genai_config.json"))) return;
        using var llm = new LocalLlm(dir, Microsoft.Extensions.Logging.Abstractions.NullLogger<LocalLlm>.Instance);
        var client = new LocalModelClient(new LocalModels(), llm);
        var rows = new JsonArray();
        foreach (var conversation in Conversations)
        {
            var history = new JsonArray();
            foreach (var q in conversation)
            {
                var ar = q.Any(c => c >= '؀' && c <= 'ۿ');
                var data = new JsonObject { ["language"] = ar ? "Arabic" : "English", ["role"] = "student", ["question"] = q, ["history"] = history.DeepClone(), ["references"] = new JsonArray() };
                var sw = Stopwatch.StartNew();
                var r = (await client.AskAsync("", data, CancellationToken.None))!.AsObject();
                var text = r["text"]!.GetValue<string>();
                rows.Add(new JsonObject
                {
                    ["question"] = q, ["followUp"] = history.Count > 0, ["intent"] = r["intent"]?.GetValue<string>(), ["generated"] = r["generated"]?.GetValue<bool>() == true,
                    ["grounding"] = r["grounding"]?.GetValue<double>(), ["general"] = r["general"]?.GetValue<bool>() == true, ["context"] = r["contextItems"]?.GetValue<int>(), ["rejected"] = r["rejected"]?.GetValue<string>(), ["draft"] = r["draft"]?.GetValue<string>(), ["seconds"] = Math.Round(sw.Elapsed.TotalSeconds, 1), ["answer"] = text
                });
                history.Add(new JsonObject { ["question"] = q, ["answer"] = text });
            }
        }
        var file = Path.Combine(root, "training", "assistant", "reports", Environment.GetEnvironmentVariable("CM_EVAL_OUT") ?? "llm_novel_eval.json");
        File.WriteAllText(file, rows.ToJsonString(new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }));
    }

    private static string Where([System.Runtime.CompilerServices.CallerFilePath] string f = "") => f;
}
