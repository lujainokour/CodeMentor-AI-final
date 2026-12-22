"""Text normalisation shared by training and the website.

The C# twin is src/CodeMentorAI.Mvc/Assistant/LocalAssistant.cs -> TextNorm.Normalize. Both must give the same output,
because the ONNX models receive already-normalised text (tokens separated by single spaces).
"""
import re

_DIACRITICS = re.compile(r"[ً-ْـ]")          # tashkeel + tatweel
_NON_WORD = re.compile(r"[^a-z0-9_ء-ي]+")
_SPACES = re.compile(r" +")


def normalize(text: str) -> str:
    t = (text or "").lower()
    t = t.replace("c#", " csharp ").replace("c++", " cpp ").replace(".net", " dotnet ")
    t = _DIACRITICS.sub("", t)
    t = t.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ة", "ه").replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي")
    t = _NON_WORD.sub(" ", t)
    return _SPACES.sub(" ", t).strip()
