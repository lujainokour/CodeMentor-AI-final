using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;

namespace CodeMentorAI.Mvc.Assistant;

/// <summary>
/// Text normalisation, the C# twin of training/assistant/textnorm.py. The ONNX models were trained on text normalised
/// exactly like this (lower case, Arabic letter forms unified, diacritics removed, tokens separated by single spaces).
/// </summary>
public static partial class TextNorm
{
    [GeneratedRegex(@"[ً-ْـ]")] private static partial Regex Diacritics();
    [GeneratedRegex(@"[^a-z0-9_ء-ي]+")] private static partial Regex NonWord();
    [GeneratedRegex(" +")] private static partial Regex Spaces();

    public static string Normalize(string? text)
    {
        var t = (text ?? "").ToLowerInvariant().Replace("c#", " csharp ").Replace("c++", " cpp ").Replace(".net", " dotnet ");
        t = Diacritics().Replace(t, "");
        t = t.Replace('أ', 'ا').Replace('إ', 'ا').Replace('آ', 'ا').Replace('ة', 'ه').Replace('ى', 'ي').Replace('ؤ', 'و').Replace('ئ', 'ي');
        t = NonWord().Replace(t, " ");
        return Spaces().Replace(t, " ").Trim();
    }
}

/// <summary>
/// The CodeMentor assistant model, trained by training/assistant/train.py and embedded in the build:
///  - AI/assistant_intent.onnx : question → concept | error | hint | progress | off_topic | platform (TF-IDF + logistic regression)
///  - AI/assistant_error.onnx  : error text → one of 10 error types (TF-IDF + calibrated linear SVM)
///  - AI/assistant_index.json  : TF-IDF index of the lesson chunks, Arabic→English glossary, the error explanations and the
///                               knowledge base (questions and answers from training/assistant/data/my_answers.csv).
/// Everything runs on this server with ONNX Runtime: no internet, no API key, nothing leaves the server.
/// </summary>
public sealed class LocalModels : IDisposable
{
    public sealed record Mistake(string Title, string Why);
    public sealed record Example(string Code, string Output);
    public sealed record Chunk(string Id, string Language, string LessonId, string Title, string Url, string Summary, string[] KeyPoints, Mistake[] Mistakes, Example? Example, (int Index, float Weight)[] Vector, string Text = "", string TitleAr = "", string SummaryAr = "", string[]? KeyPointsAr = null);
    public sealed record ErrorType(string Key, string Label, string En, string Ar, string AskEn, string AskAr, string Lesson);
    public sealed record Prediction(string Label, float Confidence);

    private readonly InferenceSession _intent, _error;
    private readonly object _gate = new();
    private readonly Dictionary<string, int> _vocabulary;
    private readonly float[] _idf;
    private readonly Dictionary<string, string> _glossary;
    private readonly string[] _prefixes, _suffixes, _intentLabels, _errorLabels;
    private readonly HashSet<string> _stopwords;
    public IReadOnlyList<Chunk> Chunks { get; }
    public IReadOnlyDictionary<string, ErrorType> ErrorTypes { get; }
    public string Version { get; }

    public LocalModels()
    {
        _intent = new InferenceSession(Resource("assistant_intent.onnx"));
        _error = new InferenceSession(Resource("assistant_error.onnx"));
        var index = JsonNode.Parse(Resource("assistant_index.json"))!.AsObject();
        Version = index["version"]?.GetValue<string>() ?? "";
        _vocabulary = index["vocabulary"]!.AsObject().ToDictionary(p => p.Key, p => p.Value!.GetValue<int>());
        _idf = index["idf"]!.AsArray().Select(v => v!.GetValue<float>()).ToArray();
        var g = index["glossary"]!.AsObject();
        _glossary = g["ar_to_en"]!.AsObject().ToDictionary(p => p.Key, p => p.Value!.GetValue<string>());
        _stopwords = g["stopwords"]!.AsArray().Select(v => v!.GetValue<string>()).ToHashSet();
        _prefixes = g["ar_prefixes"]!.AsArray().Select(v => v!.GetValue<string>()).ToArray();
        _suffixes = g["ar_suffixes"]!.AsArray().Select(v => v!.GetValue<string>()).ToArray();
        _intentLabels = index["labels"]!["intent"]!.AsArray().Select(v => v!.GetValue<string>()).ToArray();
        _errorLabels = index["labels"]!["error"]!.AsArray().Select(v => v!.GetValue<string>()).ToArray();
        ErrorTypes = index["errorTypes"]!.AsObject().ToDictionary(p => p.Key, p =>
        {
            var e = p.Value!.AsObject(); string S(string k) => e[k]?.GetValue<string>() ?? "";
            return new ErrorType(p.Key, S("label"), S("en"), S("ar"), S("ask_en"), S("ask_ar"), S("lesson"));
        });
        Chunks = index["chunks"]!.AsArray().Select(n =>
        {
            var c = n!.AsObject(); string S(string k) => c[k]?.GetValue<string>() ?? "";
            var ex = c["example"] as JsonObject;
            return new Chunk(S("id"), S("language"), S("lessonId"), S("title"), S("url"), S("summary"),
                c["keyPoints"]!.AsArray().Select(v => v!.GetValue<string>()).ToArray(),
                c["mistakes"]!.AsArray().Select(m => new Mistake(m!["title"]!.GetValue<string>(), m["why"]!.GetValue<string>())).ToArray(),
                ex is null ? null : new Example(ex["code"]?.GetValue<string>() ?? "", ex["output"]?.GetValue<string>() ?? ""),
                c["vector"]!.AsArray().Select(v => (v![0]!.GetValue<int>(), v[1]!.GetValue<float>())).ToArray(), S("text"), S("titleAr"), S("summaryAr"), (c["keyPointsAr"] as JsonArray)?.Select(v => v!.GetValue<string>()).ToArray());
        }).ToList();
        LoadFaq(index["faq"] as JsonObject);
    }

    private static byte[] Resource(string name)
    {
        using var stream = typeof(LocalModels).Assembly.GetManifestResourceStream("CodeMentorAI.Mvc.AI." + name)
            ?? throw new InvalidOperationException($"AI/{name} is not embedded in the build. Run training/assistant/retrain.cmd.");
        using var copy = new MemoryStream(); stream.CopyTo(copy); return copy.ToArray();
    }

    public Prediction Intent(string normalized) => Run(_intent, _intentLabels, normalized);
    public Prediction Error(string normalized) => Run(_error, _errorLabels, normalized);

    private Prediction Run(InferenceSession session, string[] labels, string normalized)
    {
        var input = new DenseTensor<string>(new[] { normalized.Length == 0 ? "empty" : normalized }, [1, 1]);
        lock (_gate)
        {
            using var results = session.Run([NamedOnnxValue.CreateFromTensor("text", input)]);
            var label = results.First(r => r.Name == "label").AsTensor<string>()[0];
            var p = results.First(r => r.Name == "probabilities").AsTensor<float>();
            var i = Array.IndexOf(labels, label);
            return new Prediction(label, i >= 0 ? p[0, i] : 0f);
        }
    }

    /// <summary>Arabic words get their English lesson words added (light prefix/suffix stripping), like train.py → expand().</summary>
    public string Expand(string normalized)
    {
        var words = normalized.Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(w => !_stopwords.Contains(w)).ToArray();
        var extra = new List<string>();
        foreach (var w in words)
        {
            var candidates = new List<string> { w };
            candidates.AddRange(_prefixes.Where(p => w.StartsWith(p, StringComparison.Ordinal) && w.Length - p.Length >= 2).Select(p => w[p.Length..]));
            foreach (var cand in candidates)
            {
                var forms = new List<string> { cand };
                forms.AddRange(_suffixes.Where(s => cand.EndsWith(s, StringComparison.Ordinal) && cand.Length - s.Length >= 2).Select(s => cand[..^s.Length]));
                var hit = forms.Select(f => _glossary.GetValueOrDefault(f)).FirstOrDefault(h => h is not null);
                if (hit is not null) { extra.Add(hit); break; }
            }
        }
        return string.Join(' ', words.Concat(extra));
    }

    /// <summary>TF-IDF (raw counts × idf, L2-normalised; unigrams + bigrams) and cosine similarity, as scikit-learn computed for the lessons.</summary>
    public const double MinScore = 0.1;

    public List<(Chunk Chunk, double Score)> Search(string question, string? language, int k = 3, bool strict = false)
    {
        var tokens = Expand(TextNorm.Normalize(question)).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var counts = new Dictionary<int, float>();
        void Add(string term) { if (_vocabulary.TryGetValue(term, out var i)) counts[i] = counts.GetValueOrDefault(i) + 1; }
        for (var i = 0; i < tokens.Length; i++) { Add(tokens[i]); if (i + 1 < tokens.Length) Add(tokens[i] + " " + tokens[i + 1]); }
        if (counts.Count == 0) return [];
        var q = counts.ToDictionary(p => p.Key, p => p.Value * _idf[p.Key]);
        var norm = Math.Sqrt(q.Values.Sum(v => (double)v * v));
        // Score = cosine similarity. The student's language only breaks ties between similar lessons (+0.15 for ranking),
        // it never makes an unrelated lesson pass the minimum similarity (MinScore).
        var scored = Chunks.Select(c =>
            {
                double dot = 0; foreach (var (i, w) in c.Vector) if (q.TryGetValue(i, out var qv)) dot += w * qv;
                return (Chunk: c, Score: dot / norm);
            }).Where(x => x.Score >= MinScore).ToList();
        // A language the student named ("dictionary in python", "and in Java?"): lessons of other languages are not used.
        if (strict && language is not null) scored = scored.Where(x => x.Chunk.Language.Equals(language, StringComparison.OrdinalIgnoreCase)).ToList();
        return scored.OrderByDescending(x => x.Score + (language is not null && x.Chunk.Language.Equals(language, StringComparison.OrdinalIgnoreCase) ? 0.15 : 0))
            .Take(k).ToList();
    }

    // ---------------- knowledge base (training/assistant/data/my_answers.csv, faq.py) ----------------
    public sealed record FaqAnswer(string En, string Ar, string Topic, string Role, string Link, string Question);
    private sealed record Phrasing(int Answer, (int Index, float Weight)[] Word, (int Index, float Weight)[] Char);
    private sealed record TfIdf(Dictionary<string, int> Vocabulary, float[] Idf);
    private TfIdf? _faqWord, _faqChar;
    private (int Min, int Max) _charRange;
    private double _wordWeight;
    private Phrasing[] _phrasings = [];
    private Dictionary<string, string> _synonyms = [];
    private Dictionary<string, double> _routing = [];
    public IReadOnlyList<FaqAnswer> FaqAnswers { get; private set; } = [];

    private void LoadFaq(JsonObject? faq)
    {
        if (faq is null) return;                                      // an index trained before the knowledge base existed
        TfIdf T(string v, string i) => new(faq[v]!.AsObject().ToDictionary(p => p.Key, p => p.Value!.GetValue<int>()), faq[i]!.AsArray().Select(x => x!.GetValue<float>()).ToArray());
        (int, float)[] V(JsonNode? n) => n!.AsArray().Select(v => (v![0]!.GetValue<int>(), v[1]!.GetValue<float>())).ToArray();
        _faqWord = T("wordVocabulary", "wordIdf"); _faqChar = T("charVocabulary", "charIdf");
        var range = faq["charRange"]!.AsArray(); _charRange = (range[0]!.GetValue<int>(), range[1]!.GetValue<int>());
        _wordWeight = faq["wordWeight"]!.GetValue<double>();
        _synonyms = faq["synonyms"]!.AsObject().ToDictionary(p => p.Key, p => p.Value!.GetValue<string>());
        _routing = faq["routing"]!.AsObject().ToDictionary(p => p.Key, p => p.Value!.GetValue<double>());
        FaqAnswers = faq["answers"]!.AsArray().Select(n =>
        {
            var a = n!.AsObject(); string S(string k) => a[k]?.GetValue<string>() ?? "";
            return new FaqAnswer(S("en"), S("ar"), S("topic"), S("role"), S("link"), S("question"));
        }).ToList();
        _phrasings = faq["phrasings"]!.AsArray().Select(n => new Phrasing(n!["answer"]!.GetValue<int>(), V(n["word"]), V(n["char"]))).ToArray();
    }

    private IEnumerable<string> WordForms(string w)
    {
        var candidates = new List<string> { w };
        candidates.AddRange(_prefixes.Where(p => w.StartsWith(p, StringComparison.Ordinal) && w.Length - p.Length >= 2).Select(p => w[p.Length..]));
        foreach (var cand in candidates)
        {
            yield return cand;
            foreach (var s in _suffixes.Where(s => cand.EndsWith(s, StringComparison.Ordinal) && cand.Length - s.Length >= 2)) yield return cand[..^s.Length];
        }
    }

    /// <summary>faq.py → faq_text(): words without stopwords + the English glossary twin + the synonym-group token.</summary>
    public string FaqText(string normalized)
    {
        var words = normalized.Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(w => !_stopwords.Contains(w)).ToArray();
        var extra = new List<string>();
        foreach (var w in words)
        {
            var forms = WordForms(w).ToList();
            var hit = forms.Select(f => _glossary.GetValueOrDefault(f)).FirstOrDefault(h => h is not null);
            if (hit is not null) extra.Add(hit);
            var syn = forms.Select(f => _synonyms.GetValueOrDefault(f)).FirstOrDefault(h => h is not null);
            if (syn is not null) extra.Add(syn);
        }
        return string.Join(' ', words.Concat(extra));
    }

    /// <summary>scikit-learn's TF-IDF with sublinear tf (1 + ln tf) and L2 norm, for word 1-2-grams or char_wb n-grams.</summary>
    private static Dictionary<int, double> Vectorize(IEnumerable<string> terms, TfIdf model)
    {
        var counts = new Dictionary<int, double>();
        foreach (var t in terms) if (model.Vocabulary.TryGetValue(t, out var i)) counts[i] = counts.GetValueOrDefault(i) + 1;
        var v = counts.ToDictionary(p => p.Key, p => (1 + Math.Log(p.Value)) * model.Idf[p.Key]);
        var norm = Math.Sqrt(v.Values.Sum(x => x * x));
        return norm == 0 ? v : v.ToDictionary(p => p.Key, p => p.Value / norm);
    }

    private static IEnumerable<string> WordGrams(string text)
    {
        var t = text.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        for (var i = 0; i < t.Length; i++) { yield return t[i]; if (i + 1 < t.Length) yield return t[i] + " " + t[i + 1]; }
    }

    /// <summary>scikit-learn analyzer="char_wb": n-grams inside each word padded with one space on both sides.</summary>
    private IEnumerable<string> CharGrams(string text)
    {
        foreach (var raw in text.Split(' ', StringSplitOptions.RemoveEmptyEntries))
        {
            var w = " " + raw + " ";
            for (var n = _charRange.Min; n <= _charRange.Max; n++)
            {
                var offset = 0;
                yield return w.Substring(offset, Math.Min(n, w.Length));
                while (offset + n < w.Length) { offset++; yield return w.Substring(offset, n); }
                if (offset == 0) break;
            }
        }
    }

    /// <summary>Best knowledge-base answer for this account type: the highest similarity over each answer's phrasings.</summary>
    public (FaqAnswer Answer, double Score)? SearchFaq(string question, string? role)
    {
        if (_faqWord is null || _faqChar is null || _phrasings.Length == 0) return null;
        var text = FaqText(TextNorm.Normalize(question));
        if (text.Length == 0) return null;
        var qw = Vectorize(WordGrams(text), _faqWord);
        var qc = Vectorize(CharGrams(text), _faqChar);
        static double Dot((int Index, float Weight)[] v, Dictionary<int, double> q) { double d = 0; foreach (var (i, w) in v) if (q.TryGetValue(i, out var x)) d += w * x; return d; }
        var who = role is "company" or "admin" ? role : "student";
        (FaqAnswer, double)? best = null;
        foreach (var p in _phrasings)
        {
            var a = FaqAnswers[p.Answer];
            if (a.Role != "all" && a.Role != who) continue;
            var score = _wordWeight * Dot(p.Word, qw) + (1 - _wordWeight) * Dot(p.Char, qc);
            if (best is null || score > best.Value.Item2) best = (a, score);
        }
        return best;
    }

    /// <summary>faq.py → route(): when the knowledge-base answer is used instead of the intent's usual answer.</summary>
    public bool UseFaq(string intent, double kb, string topic, bool lessonHit)
    {
        double R(string k) => _routing.GetValueOrDefault(k, 1.0);
        return intent switch
        {
            "platform" or "progress" => kb >= R("platformProgress"),
            "off_topic" => kb >= R("offTopic"),
            "concept" when topic != "programming" => kb >= R("conceptOtherTopic"),
            "concept" => kb >= (lessonHit ? R("conceptStrong") : R("conceptNoLesson")),
            _ => false
        };
    }

    /// <summary>faq.py → title_hit(): the best-matching lesson's title shares a word with the question (variable / variables).
    /// Then the lesson answer, with its example and link, is preferred over a knowledge-base answer.</summary>
    public bool LessonTitleHit(string question)
    {
        if (Search(question, null, 1) is not [var top, ..]) return false;
        var words = Expand(TextNorm.Normalize(question)).Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(w => w.Length >= 3).ToArray();
        var title = TextNorm.Normalize(top.Chunk.Title).Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(w => w.Length >= 3 && w is not ("and" or "with" or "the"));
        return title.Any(t => words.Any(w => w.StartsWith(t, StringComparison.Ordinal) || t.StartsWith(w, StringComparison.Ordinal)));
    }

    public void Dispose() { _intent.Dispose(); _error.Dispose(); }
}

/// <summary>
/// Replaces the external model provider with the CodeMentor model (Assistant:Provider = "local", the default).
/// Answers are built only from the lessons, the error catalogue and approved hints: never a full solution.
/// </summary>
public sealed partial class LocalModelClient(LocalModels models, LocalLlm? llm = null, ILogger? log = null) : IModelClient
{
    public bool Available => true;
    public const string Name = "CodeMentor model (local)";
    /// <summary>The fine-tuned generative model is installed (AI/llm) and used to write chat answers.</summary>
    public bool Generative => llm?.Installed == true;

    private static readonly string[] Languages = ["Python", "JavaScript", "TypeScript", "Java", "C#", "C++", "PHP", "Ruby", "C"];
    private static readonly Dictionary<string, string> LanguageWords = new()
    {
        ["python"] = "Python", ["بايثون"] = "Python", ["javascript"] = "JavaScript", ["js"] = "JavaScript", ["جافاسكربت"] = "JavaScript", ["typescript"] = "TypeScript",
        ["java"] = "Java", ["جافا"] = "Java", ["csharp"] = "C#", ["cpp"] = "C++", ["php"] = "PHP", ["ruby"] = "Ruby"
    };

    [GeneratedRegex(@"\b(error|exception|traceback|errno)\b|[a-z]+error\b|[a-z]+exception\b|\bcs\d{4}\b|ايرور|خطا", RegexOptions.IgnoreCase)] private static partial Regex ErrorWords();
    [GeneratedRegex(@"\b(solution|answer|full code|write (the|my) code|solve (it|this) for me|do it for me)\b", RegexOptions.IgnoreCase)] private static partial Regex WantsSolutionRaw();
    private static bool WantsSolutionText(string q) => WantsSolutionRaw().IsMatch(q) || Regex.IsMatch(" " + TextNorm.Normalize(q) + " ", " (الحل|حليلي|حللي|حلي|الجواب|اكتبلي الكود|الكود جاهز) ");
    [GeneratedRegex(@"^(hi|hello|hey|hiya|good (morning|evening)|salam|مرحبا|هلا|اهلا|السلام عليكم|صباح الخير|مساء الخير)\b", RegexOptions.IgnoreCase)] private static partial Regex Greeting();
    [GeneratedRegex(@"^(thanks|thank you|thx|شكرا|يعطيك العافيه|مشكور)", RegexOptions.IgnoreCase)] private static partial Regex Thanks();
    [GeneratedRegex(@"line (\d{1,5})", RegexOptions.IgnoreCase)] private static partial Regex LineNumber();

    public async Task<JsonNode?> AskAsync(string instructions, JsonObject data, CancellationToken ct, ModelImage? image = null)
    {
        if (data["references"] is not null && data["question"] is not null)
        {
            var (reply, prompt) = ChatWithPrompt(data, image is not null);
            // Live voice mode answers from the retrieved lesson content directly: it is the most accurate answer and arrives in well
            // under a second, while generation took 4-12 s and, measured on the same questions, often failed the grounding check.
            var voice = data["voice"] is JsonValue v && v.TryGetValue<bool>(out var on) && on;
            return Generative && prompt is not null && !voice ? await Generate(reply, prompt, data, ct) : reply;
        }
        return data["rubric"] is JsonArray rubric ? Rubric(rubric, data["answer"]?.GetValue<string>() ?? "") :
            data["resume"] is not null ? Cv(data) :
            throw new AssistantException("The CodeMentor model does not support this request.", 501, "not_supported");
    }

    /// <summary>
    /// Retrieval-augmented generation: the classifiers chose the route and the retrieval found the context (prompt); the fine-tuned
    /// model writes the answer from it. The retrieval answer stays as the fallback (model missing, busy, too slow or unsafe output).
    /// </summary>
    private async Task<JsonNode?> Generate(JsonObject reply, string prompt, JsonObject data, CancellationToken ct)
    {
        var text = await llm!.Generate(prompt, ct);
        if (string.IsNullOrWhiteSpace(text)) return reply;
        var question = data["question"]?.GetValue<string>() ?? "";
        // Hints, not solutions: a solution request never gets code from the generative model.
        // The code is taken out of such an answer; the steps around it stay when enough of them is left.
        if (reply["intent"]?.GetValue<string>() == "hint" && (WantsSolutionText(question) || data["page"]?["kind"]?.GetValue<string>() == "task") && text.Contains("```"))
        {
            text = Regex.Replace(text, @"```[\s\S]*?(```|$)", "").Trim();
            text = Regex.Replace(text, @"^\s*(Example from the lesson|Output|مثال من الدرس|الناتج)\s*:.*$\n?", "", RegexOptions.Multiline).Trim();
            if (text.Count(char.IsLetter) < 80) { reply["rejected"] = "solution-code"; return reply; }
        }
        // Grounding check (same measure as training/assistant/llm/evaluate.py): an explanation whose content words are mostly not in the
        // retrieved context, the question or the conversation is likely invented, so the retrieval answer is shown instead.
        var grounding = Grounding(text, prompt);
        reply["grounding"] = Math.Round(grounding, 2);
        var general = reply["contextItems"]?.GetValue<int>() == 0;
        var ar = data["language"]?.GetValue<string>() == "Arabic";
        var reason = Rejected(text, grounding, general, ar, reply["intent"]?.GetValue<string>());
        // General knowledge covers programming only: about the site itself the model would be guessing.
        if (reason is null && general && reply["intent"]?.GetValue<string>() is not "concept") reason = "no-site-context";
        // A follow-up must not be answered by repeating the previous answer (for "and in Java?" the model sometimes copied the Python one).
        if (reason is null && reply["followUp"] is not null && RepeatsEarlier(text, data)) reason = "repeats-earlier-answer";
        if (reason is not null) { log?.LogInformation("Generated answer replaced by the retrieval answer: {Reason} (grounding {Grounding:F2})", reason, grounding); reply["rejected"] = reason; reply["draft"] = text; return reply; }
        // No CodeMentor lesson or answer covers the question: the model answered from its general programming knowledge
        // (the system prompt allows a brief answer then). Say so, so it is not taken for course content.
        if (general) text = text.Trim() + "\n\n" + (ar ? "ℹ️ هاد جواب عام من معرفتي بالبرمجة، مش من دروس CodeMentor." : "ℹ️ This is a general answer from my programming knowledge, not from a CodeMentor lesson.");
        var note = reply["imageNote"]?.GetValue<string>();
        reply["text"] = (note is null ? "" : note + "\n\n") + text.Trim();
        reply["generated"] = true;
        if (general) reply["general"] = true;
        return reply;
    }

    /// <summary>
    /// Paraphrase is allowed: with context, about half of the answer's content words must come from the context, the question or the
    /// conversation (the rest is the model's own wording). Without context nothing can be compared, so only the form is checked.
    /// Always rejected: Chinese/Japanese/Korean drift, the wrong language, repeated sentences and empty answers.
    /// </summary>
    /// <summary>Half or more of the answer's sentences already appeared in an earlier answer of this conversation.</summary>
    public static bool RepeatsEarlier(string text, JsonObject data)
    {
        var earlier = string.Join("\n", Turns(data).Select(t => t.Answer));
        var sentences = Regex.Split(text, @"(?<=[.!?؟:])\s+").Select(x => x.Trim().TrimEnd('.')).Where(x => x.Length > 25).ToList();
        return sentences.Count > 0 && sentences.Count(earlier.Contains) * 2 >= sentences.Count;
    }

    public static string? Rejected(string text, double grounding, bool general, bool arabic, string? intent)
    {
        if (Cjk().IsMatch(text)) return "cjk";
        if (Regex.IsMatch(text, @"^\s*(Account|Context|Question|Earlier conversation)\s*:", RegexOptions.Multiline)) return "echo";   // the prompt repeated back
        var letters = text.Count(char.IsLetter);
        if (letters < 15) return "too-short";
        var arabicShare = text.Count(c => c is >= 'ء' and <= 'ي') / (double)letters;
        if (arabic ? arabicShare < 0.2 : arabicShare > 0.05) return "language";
        var sentences = Regex.Split(text, @"(?<=[.!?؟])\s+").Select(x => x.Trim()).Where(x => x.Length > 20).ToList();
        if (sentences.Count - sentences.Distinct().Count() >= 2) return "repeats";
        if (!general && intent != "hint" && grounding < MinGrounding) return "grounding";
        return null;
    }

    public const double MinGrounding = 0.45;


    /// <summary>Share of the answer's content words (4+ letters) found in the prompt (context + question).</summary>
    public static double Grounding(string answer, string prompt)
    {
        var source = GroundWords().Matches(prompt.ToLowerInvariant()).Select(m => m.Value).ToHashSet();
        var words = GroundWords().Matches(answer.ToLowerInvariant()).Select(m => m.Value).Where(w => w.Length >= 4).ToList();
        return words.Count == 0 ? 1 : words.Count(source.Contains) / (double)words.Count;
    }

    [GeneratedRegex("[a-z0-9_]+|[ء-ي]+")] private static partial Regex GroundWords();
    [GeneratedRegex(@"[぀-ヿ㐀-鿿가-힯]")] private static partial Regex Cjk();
    [GeneratedRegex(@"\b[A-Za-z_][A-Za-z0-9_]{2,}\b")] private static partial Regex Identifier();
    [GeneratedRegex(@"\b([A-Za-z_][A-Za-z0-9_]*)\s*(=|\+=|-=|\*=|/=)(?!=)|\bfor\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\b|\b(?:int|var|string|double|let|const)\s+([A-Za-z_][A-Za-z0-9_]*)")] private static partial Regex Assigned();
    private static readonly HashSet<string> CodeWords = ["print", "range", "len", "for", "while", "if", "else", "elif", "def", "return", "class", "import", "from", "in", "not", "and", "or", "True", "False", "None",
        "int", "str", "float", "list", "dict", "input", "var", "let", "const", "function", "console", "log", "string", "double", "bool", "public", "static", "void", "new", "Console", "WriteLine", "using", "namespace", "System"];

    /// <summary>
    /// In code of at least two lines: a name used once that is one letter away from a name the code assigns (totl / total).
    /// Returns the misspelled name, the assigned name and the line of the misspelled one, or null.
    /// </summary>
    public static (string Typo, string Intended, int Line)? Typo(string text)
    {
        var lines = text.Replace("\r", "").Split('\n');
        if (lines.Count(l => l.Contains('=') || l.Contains('(')) < 2) return null;
        var assigned = Assigned().Matches(text).Select(m => m.Groups[1].Success ? m.Groups[1].Value : m.Groups[3].Success ? m.Groups[3].Value : m.Groups[4].Value).Where(n => n.Length >= 3).ToHashSet();
        var counts = Identifier().Matches(text).GroupBy(m => m.Value).ToDictionary(g => g.Key, g => g.Count());
        foreach (var (name, count) in counts)
        {
            if (count != 1 || assigned.Contains(name) || CodeWords.Contains(name)) continue;
            var intended = assigned.FirstOrDefault(a => a != name && OneEditApart(a, name));
            if (intended is null) continue;
            var start = Math.Max(0, Array.FindIndex(lines, l => Regex.IsMatch(l, @"[=(){};]")));   // the code may come after a typed question
            var line = Array.FindIndex(lines, l => Regex.IsMatch(l, $@"\b{Regex.Escape(name)}\b")) - start + 1;
            return (name, intended, line);
        }
        return null;
    }

    private static bool OneEditApart(string a, string b)
    {
        if (Math.Abs(a.Length - b.Length) > 1 || a.Equals(b, StringComparison.Ordinal)) return a != b && a.Equals(b, StringComparison.OrdinalIgnoreCase);
        if (a.Length == b.Length)
        {
            var diff = Enumerable.Range(0, a.Length).Where(i => a[i] != b[i]).ToList();
            return diff.Count == 1 || (diff.Count == 2 && diff[1] == diff[0] + 1 && a[diff[0]] == b[diff[1]] && a[diff[1]] == b[diff[0]]);   // one letter changed, or two swapped
        }
        var (s, l) = a.Length < b.Length ? (a, b) : (b, a);
        for (var i = 0; i < l.Length; i++) if (l.Remove(i, 1) == s) return true;                                                              // one letter missing or extra
        return false;
    }

    // ---------------- chat ----------------
    public JsonObject Chat(JsonObject data, bool hasImage) => ChatWithPrompt(data, hasImage).Reply;

    /// <summary>The retrieval answer, and the LLM prompt (context + question) for the same route; the prompt is null where a fixed reply is better.</summary>
    public (JsonObject Reply, string? Prompt) ChatWithPrompt(JsonObject data, bool hasImage)
    {
        var ar = data["language"]?.GetValue<string>() == "Arabic";
        var question = data["question"]?.GetValue<string>() ?? "";
        var page = data["page"] as JsonObject;
        string? P(string key) => page?[key]?.GetValue<string>();
        var links = new List<(string Title, string Url)>();
        var screenshotOnly = hasImage && question.StartsWith("Please explain what is in this screenshot", StringComparison.Ordinal);
        // Screenshots with text are read on the server (ImageText, Windows OCR) before they get here; an image that still arrives has no text in it.
        var imageNote = !hasImage ? null : data["imageStatus"]?.GetValue<string>() == "no-text"
            ? (ar ? "ما لقيت نص بهالصورة: شكلها صورة أو رسمة، مش لقطة شاشة فيها كود أو خطأ. أنا بقرأ النص اللي بالصور (كود، رسائل خطأ، نص تمرين). احكيلي بكلمات شو بدك تعرفي عنها، أو ابعتي لقطة شاشة فيها النص، وبساعدك."
                  : "I couldn't find any text in this image: it looks like a photo or a drawing, not a screenshot of code or an error. I read the text in images (code, error messages, exercise text). Tell me in words what you want to know about it, or send a screenshot with the text, and I'll help.")
            : (ar ? "ملاحظة: موديل CodeMentor بيفهم النص بس، وما بيقدر يقرأ الصور. انسخي رسالة الخطأ أو الكود كنص والصقيه هون، وبشرحلك ياه." : "Note: the CodeMentor model works with text only and cannot read images. Copy the error message or code as text and paste it here, and I will explain it.");
        if (screenshotOnly) return (Reply(imageNote!, links, "image"), null);
        if (data["imageStatus"]?.GetValue<string>() is { } status && status.StartsWith("page:", StringComparison.Ordinal))
        {
            var title = status[5..].Trim();
            var named = title.Length is > 0 and < 80 ? (ar ? $"صفحة «{title}»" : $"the “{title}” page") : (ar ? "صفحة" : "a page");
            return (Reply(ar ? $"قرأت النص اللي بالصورة (شوفيه فوق). هاي لقطة شاشة لـ{named}. شو بدك تعرفي عنها؟ مثلاً اسأليني عن رقم، أو زر، أو رسالة خطأ ظاهرة فيها، وبجاوبك."
                             : $"I read the text in your screenshot (see above). It shows {named}. What would you like to know about it? For example, ask about a number, a button or an error message on it, and I'll answer.", links, "image"), null);
        }

        var norm = TextNorm.Normalize(question);
        // Multi-turn: a follow-up ("طيب ليش؟", "give me another example", "and in Java?") is understood together with the questions
        // before it, back to the last one that stood on its own. Retrieval, intent and language use that whole topic.
        var turns = Turns(data);
        var chain = new List<string>();
        if (turns.Count > 0 && IsFollowUp(norm))
            for (var i = turns.Count - 1; i >= 0; i--) { chain.Insert(0, turns[i].Question); if (!IsFollowUp(TextNorm.Normalize(turns[i].Question))) break; }
        var topic = string.Join("\n", chain.Append(question));
        var topicNorm = TextNorm.Normalize(topic);
        var namedLanguage = LanguageIn(norm) ?? chain.AsEnumerable().Reverse().Select(q => LanguageIn(TextNorm.Normalize(q))).FirstOrDefault(l => l is not null);
        var language = namedLanguage ?? NormalizeLanguage(P("language"));
        // Ranking preference only: with no language in the question or page, Python (the main learning path) wins ties.
        var rankLanguage = language ?? "Python";
        string text; string intentLabel;
        var context = new List<(string Kind, string Title, string Text)>();
        string? promptQuestion = null;
        var contextCount = -1;
        if (Greeting().IsMatch(norm) && norm.Split(' ').Length <= 4) { text = ar ? "أهلاً! أنا مساعد CodeMentor. اسأليني عن أي مفهوم بالدروس، أو الصقي رسالة خطأ، أو اطلبي تلميح للتمرين." : "Hi! I'm the CodeMentor assistant. Ask me about a concept from the lessons, paste an error message, or ask for a hint on your exercise."; intentLabel = "greeting"; }
        else if (SiteCredit.IsAsked(norm) && norm.Split(' ').Length <= 12) { text = ar ? SiteCredit.Arabic : SiteCredit.English; intentLabel = "about"; }
        else if (Thanks().IsMatch(norm) && norm.Split(' ').Length <= 4) { text = ar ? "العفو! إذا علقتي بأي إشي ثاني أنا هون." : "You're welcome! I'm here if you get stuck again."; intentLabel = "thanks"; }
        else if (data["live"] is null && Typo(question) is var (typo, intended, line))
        {
            // Code (typed or read from a screenshot) that uses a name only once, one letter away from a name it assigns: a typo.
            text = ar ? $"قارني `{typo}` بسطر {line} مع `{intended}`. هل مكتوبين نفس الإشي حرف بحرف؟ الاسم المكتوب غلط بيصير متغير جديد ما إله قيمة، فالبرنامج بيوقف بخطأ مثل NameError (أو CS0103 بـ C#).\nسؤال يساعدك: وين أعطيتي `{intended}` قيمة، وشو الاسم اللي استخدمتيه بعدين؟"
                      : $"Compare `{typo}` on line {line} with `{intended}`. Are they spelled exactly the same? A misspelled name is a new name that was never given a value, so the program stops with an error such as NameError (or CS0103 in C#).\nAsk yourself: where did you give `{intended}` its value, and which name do you use after that?";
            intentLabel = "error";
        }
        else if (data["live"] is JsonObject live)
        {
            // Live numbers read from the database for this user (AssistantLiveData), shown exactly as read. They are not sent to the
            // generative model: in the browser check it copied the numbers but added invented follow-up text and mixed languages.
            var title = live["title"]?.GetValue<string>() ?? "";
            var lines = (live["lines"] as JsonArray ?? []).Select(l => l!.GetValue<string>()).ToList();
            text = title + "\n" + string.Join("\n", lines.Select(l => "• " + l));
            foreach (var l in live["links"] as JsonArray ?? []) links.Add((l!["title"]!.GetValue<string>(), l["url"]!.GetValue<string>()));
            intentLabel = "data";
        }
        else
        {
            var intent = models.Intent(topicNorm);
            intentLabel = intent.Label;
            var lastError = P("lastError");
            var strict = namedLanguage is not null;          // a language named in the conversation: only that language's lessons
            if (intentLabel != "progress" && ErrorWords().IsMatch(topic)) intentLabel = "error";
            // "what does self mean?" is a question about a concept: error help needs an error message, code or a "why is it wrong".
            else if (intentLabel == "error" && string.IsNullOrWhiteSpace(lastError) && !topic.Contains('\n') && Regex.IsMatch(norm, @"^(what|whats|explain|define|شو|ايش|اشرح|اشرحيلي|اشرحلي|يعني)\b")) intentLabel = "concept";
            else if (intentLabel is "concept" or "off_topic" && !string.IsNullOrWhiteSpace(lastError) && Regex.IsMatch(norm, @"\b(why|fix|wrong)\b|ليش|مشكله|غلط")) intentLabel = "error";
            if (WantsSolutionText(question) && intentLabel is "concept" or "off_topic" or "platform") intentLabel = "hint";
            var role = data["role"]?.GetValue<string>();
            // The knowledge base (my_answers.csv) answers questions about the site, its creator, how-to per role and general
            // programming topics outside the lessons. Errors and hint requests never go there.
            string? knowledge = null;
            if (intentLabel is "platform" or "progress" or "off_topic" or "concept" && models.SearchFaq(topic, role) is (var answer, var score)
                && models.UseFaq(intentLabel, score, answer.Topic, intentLabel == "concept" && models.LessonTitleHit(topic))
                && (intentLabel != "concept" || Covers(topic, answer.Question + " " + answer.En)))   // site questions are worded freely; programming ones must match
            {
                knowledge = ar ? answer.Ar : answer.En;
                context.Add(("CodeMentor answer", answer.Question, knowledge));
                if (answer.Link.Length > 0) links.Add((PageTitle(answer.Link), answer.Link));
                intentLabel = "knowledge";
            }
            text = knowledge ?? intentLabel switch
            {
                "platform" => ConceptAnswer(topic, ar, rankLanguage, links, unsure: true, strict) ?? PlatformHelp(ar, role, links),
                "error" => ErrorAnswer(topic + " " + lastError, ar, rankLanguage, P("code"), links),
                "hint" => HintAnswer(topic, ar, rankLanguage, page, links),
                "progress" => ProgressAnswer(ar, data["role"]?.GetValue<string>(), links),
                "off_topic" when intent.Confidence < 0.55 => ConceptAnswer(topic, ar, rankLanguage, links, unsure: true, strict) ?? OffTopic(ar),
                "off_topic" => OffTopic(ar),
                _ => ConceptAnswer(topic + " " + (intent.Confidence < 0.5 ? P("heading") : ""), ar, rankLanguage, links, unsure: intent.Confidence < 0.45, strict) ?? NotInLessons(ar)
            };
            if (knowledge is null) AddContext(context, intentLabel, topic, ar, rankLanguage, role, lastError, page, strict);
            promptQuestion = intentLabel == "error" && !string.IsNullOrWhiteSpace(lastError) && !question.Contains(lastError) ? question + "\n" + lastError : question;
            // The model was trained on single questions, so a follow-up is written out in full for it:
            // "and in Java?" after "what is a dictionary in python?" becomes "what is a dictionary in Java?".
            if (chain.Count > 0) promptQuestion = FullQuestion(question, chain, LanguageIn(norm));
            if (intentLabel == "error" && P("code") is { Length: > 0 and < 1500 } code) promptQuestion += "\nMy code:\n" + code;
            var who = role is "company" or "admin" ? role : "student";
            var earlier = turns.Count == 0 ? "" : "\n\nEarlier conversation:\n" + string.Join("\n", turns.TakeLast(3).Select(t => $"Q: {Clip(t.Question, 300)}\nA: {Clip(Regex.Replace(t.Answer, @"```[\s\S]*?(```|$)", "(code)"), 400)}"));
            promptQuestion = $"Account: {who}\nContext:\n{(context.Count == 0 ? "(no matching CodeMentor content)" : string.Join("\n", context.Select((c, i) => $"[{i + 1}] {c.Kind}: {c.Title}\n{c.Text.Trim()}")))}{earlier}\n\nQuestion: {promptQuestion.Trim()}";
            contextCount = context.Count;
        }
        if (imageNote is not null) text = imageNote + "\n\n" + text;
        var reply = Reply(text, links, intentLabel);
        if (imageNote is not null) reply["imageNote"] = imageNote;
        if (contextCount >= 0) reply["contextItems"] = contextCount;
        if (chain.Count > 0) reply["followUp"] = true;
        return (reply, promptQuestion);
    }

    private static List<(string Question, string Answer)> Turns(JsonObject data) =>
        (data["history"] as JsonArray ?? []).OfType<JsonObject>()
            .Select(t => (t["question"]?.GetValue<string>() ?? "", t["answer"]?.GetValue<string>() ?? ""))
            .Where(t => t.Item1.Length > 0).TakeLast(4).ToList();

    [GeneratedRegex(@"^(and|but|so|ok|okay|then|what about|how about|why|why not|another|more|again|example|in (python|java|javascript|c#|c\+\+|php|ruby)|و|طيب|طب|بس|يعني|ليش|ليه|كمان|مثال|طيب ليش|وبال|وب|وفي|اعطيني|عطيني|اشرحلي اكثر)\b", RegexOptions.IgnoreCase)] private static partial Regex FollowUpStart();
    [GeneratedRegex(@"\b(it|this|that|them|those|these|another|other)\b|ثاني|كمان|هاد|هاي|هيك|بدالها|بداله|عنها|عنه", RegexOptions.IgnoreCase)] private static partial Regex FollowUpRef();

    /// <summary>A short message that leans on the previous turn: starts with "and / why / طيب / ليش…" or refers back ("another", "ثاني", "بدالها").</summary>
    public static bool IsFollowUp(string normalized)
    {
        var words = normalized.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length;
        return words > 0 && words <= 8 && (FollowUpStart().IsMatch(normalized) || (FollowUpRef().IsMatch(normalized) && words <= 6));
    }

    private static string Clip(string text, int max) { text = text.Replace("\r", "").Trim(); return text.Length <= max ? text : text[..max].TrimEnd() + "…"; }

    private static readonly HashSet<string> QuestionWords = ["what", "whats", "the", "difference", "between", "explain", "example", "examples", "and", "how", "does", "mean", "means", "why", "should",
        "better", "use", "using", "used", "with", "when", "pick", "each", "one", "can", "could", "would", "that", "this", "for", "are", "you", "your", "give", "another", "other", "tell", "about",
        "python", "java", "javascript", "csharp", "cpp", "php", "ruby", "typescript", "like", "real", "old", "years", "simple", "simply", "please", "me", "is", "it", "in", "of", "to", "do", "my", "a", "an",
        "or", "not", "need", "want", "write", "code", "program", "programming", "which", "there", "they", "them", "its", "way", "ways", "have", "has", "get", "make", "know", "show", "work", "works", "thing"];

    /// <summary>
    /// The context really is about the question: most of the question's topic words (English, Arabic words through the glossary)
    /// appear in it. A knowledge-base answer about === does not cover "let vs const", a C# List lesson does not cover "list or set".
    /// </summary>
    public bool Covers(string question, string contextText)
    {
        var keys = models.Expand(TextNorm.Normalize(question)).Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(w => w.Length >= 3 && w.All(c => c is >= 'a' and <= 'z' || c == '_' || char.IsDigit(c)) && !QuestionWords.Contains(w)).Distinct().ToList();
        // A comparison ("a list or a set", "between let and const") is covered only when both sides are.
        var text = TextNorm.Normalize(contextText);
        foreach (Match m in Compared().Matches(TextNorm.Normalize(question)))
            foreach (var side in new[] { m.Groups[1].Value, m.Groups[2].Value, m.Groups[3].Value, m.Groups[4].Value }.Where(x => x.Length > 0 && !QuestionWords.Contains(x)))
                if (!Regex.IsMatch(text, $@"\b{Regex.Escape(side)}")) return false;
        if (keys.Count == 0) return true;
        var found = keys.Count(k => Regex.IsMatch(text, $@"\b{Regex.Escape(k)}"));
        return found >= Math.Ceiling(keys.Count / 2.0);
    }

    /// <summary>The same context shapes as training/assistant/llm/build_sft.py (lesson, knowledge-base answer, error type).</summary>
    private void AddContext(List<(string, string, string)> context, string intent, string question, bool ar, string language, string? role, string? lastError, JsonObject? page, bool strict)
    {
        if (intent == "error")
        {
            var type = models.ErrorTypes.GetValueOrDefault(models.Error(TextNorm.Normalize(question + " " + lastError)).Label);
            if (type is not null) context.Add(("Error type", type.Label, ar ? type.Ar : type.En));
        }
        var topic = intent == "hint" ? (page?["heading"]?.GetValue<string>() ?? page?["title"]?.GetValue<string>() ?? "") + " " : "";
        if (models.Search(topic + question, language, 1, strict) is [var hit, ..] && hit.Score >= (intent == "off_topic" ? 0.2 : LocalModels.MinScore)
            && (intent is "error" or "hint" || Covers(question, hit.Chunk.Title + " " + hit.Chunk.Summary + " " + hit.Chunk.Text + " " + string.Join(" ", hit.Chunk.KeyPoints))))
            context.Add(LessonContext(hit.Chunk, !AnotherExample().IsMatch(TextNorm.Normalize(question))));   // "another example": not the lesson's one again
        if (intent is not ("error" or "hint") && models.SearchFaq(question, role) is (var kb, var score) && score >= 0.35 && (intent is not "concept" || Covers(question, kb.Question + " " + kb.En)))
            context.Add(("CodeMentor answer", kb.Question, ar ? kb.Ar : kb.En));
    }

    [GeneratedRegex(@"\b(?:a |an |the )?([a-z_]+) (?:or|vs|versus) (?:a |an |the )?([a-z_]+)\b|\bbetween (?:a |an |the )?([a-z_]+) and (?:a |an |the )?([a-z_]+)\b")] private static partial Regex Compared();
    [GeneratedRegex(@"another example|other example|different example|مثال ثاني|مثال تاني|مثال اخر|مثال غير", RegexOptions.IgnoreCase)] private static partial Regex AnotherExample();

    /// <summary>A follow-up written out as a full question for the model, with the earlier question(s) it depends on.</summary>
    public static string FullQuestion(string question, List<string> chain, string? newLanguage)
    {
        var first = chain[0].Trim();
        var oldLanguage = LanguageIn(TextNorm.Normalize(first));
        if (newLanguage is not null && oldLanguage is not null && newLanguage != oldLanguage && TextNorm.Normalize(question).Split(' ').Length <= 4)
            return Regex.Replace(first, Regex.Escape(oldLanguage), newLanguage, RegexOptions.IgnoreCase);
        return question.Trim() + "\n(This follows my earlier question: " + string.Join(" / ", chain.Select(q => Clip(q, 200))) + ")";
    }

    private static (string, string, string) LessonContext(LocalModels.Chunk c, bool withExample = true)
    {
        var parts = new List<string> { c.Text.Length > 0 ? c.Text : c.Summary };
        if (c.KeyPoints.Length > 0) parts.Add("Key points: " + string.Join(" ", c.KeyPoints.Take(4)));
        if (withExample && c.Example is { Code.Length: > 0 and < 600 } ex) parts.Add("Example:\n" + ex.Code + (ex.Output.Length > 0 ? "\nOutput: " + ex.Output.Replace("\n", " | ") : ""));
        return ("Lesson", $"{c.Language} · {c.Title}", string.Join("\n", parts));
    }

    private static JsonObject Reply(string text, List<(string Title, string Url)> links, string intent) => new()
    {
        ["text"] = text.Trim(), ["sourceIds"] = new JsonArray(), ["intent"] = intent,
        ["links"] = new JsonArray(links.DistinctBy(l => l.Url).Take(3).Select(l => (JsonNode)new JsonObject { ["title"] = l.Title, ["url"] = l.Url }).ToArray())
    };

    private static string? LanguageIn(string norm) => norm.Split(' ').Select(w => LanguageWords.GetValueOrDefault(w)).FirstOrDefault(l => l is not null);
    private static string? NormalizeLanguage(string? value) => value is null ? null : Languages.FirstOrDefault(l => l.Equals(value.Trim(), StringComparison.OrdinalIgnoreCase));

    private string? ConceptAnswer(string question, bool ar, string? language, List<(string, string)> links, bool unsure, bool strict = false)
    {
        var hits = models.Search(question, language, 3, strict);
        if (hits.Count == 0 || hits[0].Score < (unsure ? 0.2 : LocalModels.MinScore)) return null;
        var c = hits[0].Chunk;
        if (!Covers(question, c.Title + " " + c.Summary + " " + c.Text + " " + string.Join(" ", c.KeyPoints))) return null;   // a lesson about something else
        links.Add(($"{c.Language} · {c.Title}", c.Url));
        var title = ar && c.TitleAr.Length > 0 ? c.TitleAr + " (" + c.Title + ")" : c.Title;
        var summary = ar && c.SummaryAr.Length > 0 ? c.SummaryAr : c.Summary;
        var points = ar && c.KeyPointsAr is { Length: > 0 } ? c.KeyPointsAr : c.KeyPoints;
        var sb = new StringBuilder();
        if (unsure) sb.AppendLine(ar ? $"إذا فهمت سؤالك صح، فالمقصود هو «{title}» ({c.Language}):" : $"If I understood you correctly, you are asking about “{c.Title}” ({c.Language}):");
        else sb.AppendLine($"{title} · {c.Language}");
        sb.AppendLine(summary);
        if (points.Length > 0) { sb.AppendLine(); sb.AppendLine(ar ? "أهم النقاط:" : "Key points:"); foreach (var k in points.Take(3)) sb.AppendLine("• " + k); }
        if (c.Example is { Code.Length: > 0 } ex && ex.Code.Length < 600)
        {
            sb.AppendLine(); sb.AppendLine(ar ? "مثال من الدرس:" : "Example from the lesson:");
            sb.AppendLine("```" + c.Language.ToLowerInvariant().Replace("#", "sharp").Replace("++", "pp")); sb.AppendLine(ex.Code); sb.AppendLine("```");
            if (ex.Output.Length > 0) sb.AppendLine((ar ? "الناتج: " : "Output: ") + ex.Output.Replace("\n", " | "));
        }
        sb.AppendLine(); sb.Append(ar ? "للتدريب: غيّر قيمة واحدة في المثال وتوقّع الناتج قبل تشغيله." : "Try it: change one value in the example and predict the output before you run it.");
        foreach (var (other, _) in hits.Skip(1).Where(h => h.Score > 0.15 && h.Chunk.LessonId != c.LessonId)) links.Add(($"{other.Language} · {other.Title}", other.Url));
        return sb.ToString();
    }

    private string ErrorAnswer(string errorText, bool ar, string? language, string? code, List<(string, string)> links)
    {
        var prediction = models.Error(TextNorm.Normalize(errorText));
        var type = models.ErrorTypes.GetValueOrDefault(prediction.Label) ?? models.ErrorTypes["logic"];
        var sb = new StringBuilder();
        sb.AppendLine((ar ? "نوع الخطأ: " : "Error type: ") + type.Label + (prediction.Confidence < 0.5 ? (ar ? " (مش متأكد 100%)" : " (I'm not fully sure)") : ""));
        sb.AppendLine(ar ? type.Ar : type.En);
        var line = LineNumber().Match(errorText);
        if (line.Success)
        {
            sb.AppendLine();
            sb.AppendLine(ar ? $"الرسالة بتأشر على السطر {line.Groups[1].Value}." : $"The message points to line {line.Groups[1].Value}.");
            if (code is not null && int.TryParse(line.Groups[1].Value, out var n) && code.Split('\n') is var rows && n >= 1 && n <= rows.Length)
                sb.AppendLine((ar ? "هاد السطر عندك: " : "Your line: ") + rows[n - 1].Trim());
        }
        // A real "common mistake" from the lessons about the same error, when one matches.
        var hits = models.Search(errorText + " " + type.Label, language, 3);
        var mistake = hits.SelectMany(h => h.Chunk.Mistakes.Select(m => (h.Chunk, m)))
            .FirstOrDefault(x => TextNorm.Normalize(x.m.Why + " " + x.m.Title).Split(' ').Intersect(TextNorm.Normalize(errorText).Split(' ')).Count(w => w.Length > 3) >= 2);
        if (mistake.m is not null)
        {
            sb.AppendLine(); sb.AppendLine((ar ? "غلطة شائعة من درس «" : "Common mistake from the lesson “") + mistake.Chunk.Title + (ar ? "»: " : "”: ") + mistake.m.Title);
            sb.AppendLine(mistake.m.Why);
            links.Add(($"{mistake.Chunk.Language} · {mistake.Chunk.Title}", mistake.Chunk.Url));
        }
        else if (hits.Count > 0 && hits[0].Score > 0.15) links.Add(($"{hits[0].Chunk.Language} · {hits[0].Chunk.Title}", hits[0].Chunk.Url));
        sb.AppendLine(); sb.Append((ar ? "سؤال يساعدك: " : "Ask yourself: ") + (ar ? type.AskAr : type.AskEn));
        return sb.ToString();
    }

    private string HintAnswer(string question, bool ar, string? language, JsonObject? page, List<(string, string)> links)
    {
        var sb = new StringBuilder();
        if (WantsSolutionText(question))
            sb.AppendLine(ar ? "ما بعطي الحل الكامل، لأنك بتتعلمي أكثر لما توصليله بنفسك. بس هاي خطوات بتوصلك:" : "I won't write the full solution, because you learn more by getting there yourself. These steps will get you there:");
        else sb.AppendLine(ar ? "خلينا نمشي خطوة خطوة:" : "Let's go step by step:");
        string[] steps = ar
            ? ["1. اكتبي بجملة وحدة شو المطلوب: شو المدخل وشو الناتج المتوقع؟", "2. جرّبي مثال صغير عالورق قبل الكود.", "3. اكتبي أول خطوة بس وشغّليها، واطبعي القيم عشان تشوفي شو بصير.", "4. قارني الناتج مع المطلوب سطر سطر."]
            : ["1. Write in one sentence what the task asks: what is the input and what output is expected?", "2. Work through a tiny example on paper before coding.", "3. Write only the first step, run it, and print the values to see what happens.", "4. Compare your output with the expected one, line by line."];
        foreach (var s in steps) sb.AppendLine(s);
        var topic = page?["heading"]?.GetValue<string>() ?? page?["title"]?.GetValue<string>() ?? page?["item"]?.GetValue<string>();
        var hits = models.Search((topic ?? "") + " " + question, language ?? NormalizeLanguage(page?["language"]?.GetValue<string>()), 1);
        if (hits.Count > 0 && hits[0].Score > 0.15 && hits[0].Chunk.KeyPoints.Length > 0)
        {
            var c = hits[0].Chunk;
            sb.AppendLine(); sb.AppendLine((ar ? "تذكير من درس «" : "Reminder from “") + c.Title + (ar ? "»:" : "”:"));
            foreach (var k in c.KeyPoints.Take(2)) sb.AppendLine("• " + k);
            links.Add(($"{c.Language} · {c.Title}", c.Url));
        }
        sb.AppendLine(); sb.Append(ar ? "بدك تلميح رسمي للتمرين؟ افتحي Tools ← Practice hint." : "Want an approved hint for the exercise? Open Tools → Practice hint.");
        return sb.ToString();
    }

    private static string ProgressAnswer(bool ar, string? role, List<(string, string)> links)
    {
        if (role is "company") { links.Add(("Applications", "pages/company/company-applications.html")); return ar ? "تقدّم المتقدمين موجود بصفحة Applications." : "Your candidates' progress is on the Applications page."; }
        if (role is "admin") { links.Add(("Learning insights", "pages/admin/admin-insights.html")); return ar ? "مؤشرات التعلم لكل الطلاب بصفحة Insights." : "Learning insights for all students are on the Insights page."; }
        links.Add(("My progress", "pages/student/progress.html")); links.Add(("Learning path", "pages/student/learning-path.html"));
        return ar ? "تقدمك محفوظ بحسابك. افتحي «My progress» عشان تشوفي الدروس اللي خلصتيها ومستوى إتقانك، و«Learning path» للدرس الجاي. ومن Tools ← My progress بتشوفي محاولاتك مع المساعد."
                  : "Your progress is saved to your account. Open “My progress” for finished lessons and mastery, and “Learning path” for your next lesson. Tools → My progress shows your practice with the assistant.";
    }

    private static string OffTopic(bool ar) => ar
        ? "أنا مساعد البرمجة تبع CodeMentor، فبقدر أساعدك بـ: شرح مفاهيم الدروس، فهم رسائل الخطأ، تلميحات للتمارين، تقدمك، وأسئلة عن الموقع نفسه. جرّبي تسأليني مثلاً: «شو يعني متغير؟» أو «كيف احجز جلسة؟» أو الصقي رسالة خطأ."
        : "I'm CodeMentor's programming assistant, so I can help with: concepts from the lessons, error messages, hints for exercises, your progress and questions about the site itself. Try for example “What is a variable?”, “How do I book a session?” or paste an error message.";

    /// <summary>"pages/student/study-plan.html" → "Study plan".</summary>
    private static string PageTitle(string url)
    {
        var name = Path.GetFileNameWithoutExtension(url.Split('?')[0]).Replace('-', ' ');
        return name.Length == 0 ? url : char.ToUpperInvariant(name[0]) + name[1..];
    }

    /// <summary>A question about the site that the knowledge base cannot answer yet: say so and point to the main pages of this account type.</summary>
    private static string PlatformHelp(bool ar, string? role, List<(string, string)> links)
    {
        if (role is "company") { links.Add(("Opportunities & jobs", "pages/company/company-jobs.html")); links.Add(("Applications", "pages/company/company-applications.html")); }
        else if (role is "admin") { links.Add(("Student insights", "pages/admin/admin-insights.html")); links.Add(("Platform bookings", "pages/admin/admin-bookings.html")); }
        else { links.Add(("Learning path", "pages/student/learning-path.html")); links.Add(("My study plan", "pages/student/study-plan.html")); links.Add(("My bookings", "pages/student/requests.html")); }
        return ar
            ? "ما عندي جواب أكيد عن هاد السؤال لسا. بقدر أجاوب عن كيف بيشتغل الموقع (التعلم، الحجز، الدفع، الوظائف، الإشعارات) وعن البرمجة. جرّبي تكتبيه بكلمات ثانية، أو افتحي وحدة من الصفحات تحت."
            : "I don't have a sure answer to that yet. I can answer how CodeMentor works (learning, bookings, payments, jobs, notifications) and programming questions. Try other words, or open one of the pages below.";
    }

    private static string NotInLessons(bool ar) => ar
        ? "ما لقيت هاد الموضوع بدروس CodeMentor لسا. جرّبي تكتبيه بكلمات ثانية، أو اذكري اللغة (مثلاً Python)."
        : "I couldn't find this topic in the CodeMentor lessons yet. Try other words, or mention the language (for example Python).";

    // ---------------- tools ----------------
    /// <summary>Formative rubric check: a criterion is met when the answer contains one of its evidence phrases; the evidence is the exact sentence.</summary>
    private static readonly Dictionary<string, string> RubricPatterns = new()
    {
        ["iterations"] = @"\b(zero|0|no|never|not)\b[^.?!\n]*\b(times?|iterations?|runs?|run|execute[sd]?|loops?)\b|\b(doesn'?t|does not|won'?t|will not|never) (run|execute|loop|enter)|ولا مره|صفر مر|ما (رح )?(تلف|يلف|بتلف|بيلف|تشتغل|يشتغل)|لا (تتنفذ|يتنفذ)",
        ["counter"] = @"\b(counter|count|total)\b[^.?!\n]*\b(stays?|remains?|still|is|equals?|=|ends?)\b[^.?!\n]*\b(0|zero)\b|(العداد|العدّاد)[^.؟!\n]*(صفر|0)"
    };

    private static JsonObject Rubric(JsonArray rubric, string answer)
    {
        var sentences = Regex.Split(answer, @"(?<=[.!?؟\n])").Select(s => s.Trim()).Where(s => s.Length > 0).ToList();
        var checks = new JsonArray();
        foreach (var r in rubric)
        {
            var id = r!["id"]!.GetValue<string>();
            var pattern = RubricPatterns.GetValueOrDefault(id);
            var sentence = pattern is null ? null : sentences.FirstOrDefault(s => Regex.IsMatch(s, pattern, RegexOptions.IgnoreCase));
            checks.Add(new JsonObject { ["id"] = id, ["met"] = sentence is not null, ["evidence"] = sentence ?? "" });
        }
        return new JsonObject { ["checks"] = checks };
    }

    [GeneratedRegex(@"\b(built|developed|created|designed|implemented|led|improved|deployed|published|won|completed|managed|wrote|automated|بنيت|طورت|صممت|انجزت|اشتغلت)\b", RegexOptions.IgnoreCase)] private static partial Regex Achievement();
    [GeneratedRegex(@"\b\d+(\.\d+)?\s*(%|percent|users|students|projects|hours|ms|x)\b", RegexOptions.IgnoreCase)] private static partial Regex Metric();

    /// <summary>CV review without a language model: strengths are exact CV lines with achievements, improvements are rule checks, the letter is a template from CV facts.</summary>
    private static JsonObject Cv(JsonObject data)
    {
        var resume = data["resume"]?.GetValue<string>() ?? ""; var job = data["description"]?.GetValue<string>() ?? "";
        var ar = data["language"]?.GetValue<string>() == "ar";
        var lines = resume.Split('\n').Select(l => l.Trim().TrimStart('-', '•', '*').Trim()).Where(l => l.Length is > 12 and < 300).ToList();
        var strengths = lines.Where(l => Achievement().IsMatch(l)).Take(4).ToList();
        if (strengths.Count == 0) strengths = lines.Take(2).ToList();
        var cvWords = TextNorm.Normalize(resume).Split(' ').ToHashSet();
        string[] skills = ["python", "javascript", "java", "csharp", "html", "css", "sql", "git", "react", "dotnet", "typescript", "php", "node", "api", "testing", "docker"];
        var wanted = TextNorm.Normalize(job).Split(' ').Where(skills.Contains).Distinct().ToList();
        var missing = wanted.Where(s => !cvWords.Contains(s)).ToList();
        var improvements = new List<string>();
        if (!Metric().IsMatch(resume)) improvements.Add(ar ? "دليل ناقص: ضيفي أرقام لنتائجك (مثلاً عدد المستخدمين أو الوقت اللي وفرتيه)." : "Missing evidence: add numbers to your results (for example users, time saved or scores).");
        if (!Regex.IsMatch(resume, @"https://", RegexOptions.IgnoreCase)) improvements.Add(ar ? "دليل ناقص: ضيفي رابط HTTPS لمشروع أو GitHub." : "Missing evidence: add an HTTPS link to a project or your GitHub.");
        if (missing.Count > 0) improvements.Add((ar ? "خبرة ناقصة حسب الوظيفة: " : "Missing experience for this job: ") + string.Join(", ", missing.Take(5)) + (ar ? ". إذا عندك خبرة فيها اذكريها بمشروع حقيقي." : ". If you have used them, show it with a real project."));
        if (strengths.Count(l => Achievement().IsMatch(l)) == 0) improvements.Add(ar ? "ابدئي كل نقطة بفعل واضح: بنيت، طورت، صممت." : "Start each bullet with a clear action verb: built, developed, designed.");
        if (improvements.Count == 0) improvements.Add(ar ? "السيرة واضحة. راجعي إنه كل مشروع إله نتيجة ورابط." : "Your CV is clear. Check that every project has a result and a link.");
        var facts = string.Join(ar ? "، " : "; ", strengths.Take(2));
        var letter = ar
            ? $"مرحباً،\n\nأتقدم لهذه الفرصة لأني مهتمة بتطوير مهاراتي البرمجية في بيئة عمل حقيقية. من خبرتي: {facts}.\n\nبكون سعيدة أشرح أكثر عن مشاريعي وكيف بقدر أساهم مع الفريق.\n\nمع الشكر،"
            : $"Dear hiring team,\n\nI am applying for this opportunity because I want to grow my programming skills in a real team. From my experience: {facts}.\n\nI would be glad to tell you more about my projects and how I can contribute.\n\nKind regards,";
        return new JsonObject
        {
            ["strengths"] = new JsonArray(strengths.Select(s => (JsonNode)s).ToArray()),
            ["improvements"] = new JsonArray(improvements.Take(5).Select(s => (JsonNode)s).ToArray()),
            ["coverLetter"] = letter
        };
    }
}
