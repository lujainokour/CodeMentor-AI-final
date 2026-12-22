using System.Text.RegularExpressions;

namespace CodeMentorAI.Mvc.Assistant;

/// <summary>Who made CodeMentor AI. The assistants say this only when someone asks who designed the site or who Lujain is.</summary>
public static partial class SiteCredit
{
    public const string English =
        "CodeMentor AI was designed and built by Lujain Imad Okour (لجين عماد عكور). She created it as a platform that helps students learn programming in Python and C#, with an AI mentor and an accessible voice mode for blind and low-vision learners.";
    public const string Arabic =
        "موقع CodeMentor AI صممته وبنته لجين عماد عكور. عملته منصة بتساعد الطلاب يتعلموا البرمجة ببايثون وسي شارب، مع مساعد ذكي ووضع صوتي للمكفوفين وضعاف البصر.";

    /// <summary>Questions such as "who made this site?", "who is Lujain?", "مين صمم الموقع؟", "مين لجين؟" (text already lower-cased and normalized).</summary>
    public static bool IsAsked(string text) => Asked().IsMatch(text);

    // A question about the site itself, never "who created Python?": the site, platform or app has to be named.
    [GeneratedRegex(@"lujain|okour|لجين|عكور|\bwho\b.*\b(made|designed|built|created|developed|owns|is behind)\b.*\b(this|site|website|platform|codementor|app)\b|\b(designer|creator|developer|founder|owner)s?\b.*\b(this site|the site|website|platform|codementor)\b|(صمم|عمل|بنى|سوى|طور|انشا|برمج|صاحب|مصمم)\S*\s+(هاد\s+|هذا\s+|هذه\s+|هاي\s+)?(ال)?(موقع|منصه|منصة|تطبيق|codementor)", RegexOptions.IgnoreCase)]
    private static partial Regex Asked();
}
