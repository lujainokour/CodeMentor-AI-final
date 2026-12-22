"""Step 2: build the labelled training data from the lessons (data/lessons.json) and the error catalogue.

Outputs
  data/intents.csv   text,intent        intent in {concept, error, hint, progress, off_topic, platform}
  data/errors.csv    text,error_type    one of the 10 keys in error_types.json
Questions are generated from templates in English, Arabic and Jordanian Arabic, filled with the real lesson titles,
key points and the real "common mistakes" of every lesson. A fixed seed makes the data reproducible.
"""
import csv
import json
import random
from pathlib import Path

HERE = Path(__file__).parent
DATA = HERE / "data"
random.seed(2026)

lessons = json.loads((DATA / "lessons.json").read_text(encoding="utf-8"))
glossary = json.loads((HERE / "glossary.json").read_text(encoding="utf-8"))
LANGS = ["Python", "JavaScript", "Java", "C#", "C++", "TypeScript", "PHP", "Ruby", "C"]
AR_LANG = {"Python": "بايثون", "JavaScript": "جافاسكربت", "Java": "جافا", "C#": "سي شارب", "C++": "سي بلس بلس", "TypeScript": "تايب سكربت", "PHP": "بي اتش بي", "Ruby": "روبي", "C": "لغة سي"}


def topics():
    """Topic phrases: lesson titles, goals and key points (English) + glossary terms (Arabic)."""
    en = set()
    for c in lessons:
        en.add(c["title"].lower())
        if c.get("goal"):
            en.add(c["goal"].rstrip(".").lower())
    en |= {t for t in glossary["en_terms"]}
    ar = [k for k in glossary["ar_to_en"]]
    return sorted(en), ar


EN_TOPICS, AR_TOPICS = topics()

# ---------------- intent templates ----------------
CONCEPT_EN = ["what is {t}", "what are {t}", "explain {t}", "can you explain {t} in {l}", "how do {t} work", "how does {t} work in {l}",
              "what is the difference between {t} and {t2}", "when should i use {t}", "give me an example of {t}", "i don't understand {t}",
              "what does {t} mean", "{t} in {l}?", "how to use {t} in {l}", "why do we need {t}", "teach me {t}", "show me how {t} works",
              "is {t} the same as {t2}", "what is the syntax for {t} in {l}", "simple explanation of {t} please", "what's the point of {t}", "what's a {t}", "what's {t}", "what is an {t}", "how do i use {t}"]
CONCEPT_AR = ["شو يعني {t}", "شو هي {t}", "اشرحلي {t}", "ممكن تشرحلي {t} ب{l}", "كيف بتشتغل {t}", "ايش الفرق بين {t} و{t2}", "امتى بستخدم {t}",
              "اعطيني مثال على {t}", "مش فاهمه {t}", "مش فاهم شو يعني {t}", "ما فهمت {t}", "كيف استخدم {t} ب{l}", "ليش بنحتاج {t}", "علمني {t}",
              "ما هو {t}", "ما الفرق بين {t} و{t2}", "شرح بسيط عن {t}", "{t} شو فايدتها", "كيف اكتب {t} ب{l}", "فهمني {t} لو سمحت"]
HINT_EN = ["i'm stuck on this exercise", "give me a hint", "can i get a hint please", "i don't know how to start this task", "how should i approach this problem",
           "what should i do next", "i'm stuck, help", "can you give me a small hint without the answer", "where do i start", "any tip for this exercise?",
           "i tried everything and it still doesn't pass the tests", "what is the first step for this task", "help me with this task", "hint for the {t} exercise",
           "i am stuck on the {t} practice", "how can i solve this exercise", "can you guide me", "my tests are failing, what should i check", "nudge me in the right direction",
           "i don't get what the task wants", "no idea how to start", "any tip?", "a small tip please", "i need a tip", "solve this for me", "just give me the answer", "write the code for this task", "what's the solution"]
HINT_AR = ["علقت بالتمرين", "اعطيني تلميح", "بدي hint", "مش عارفه ابلش", "مش عارف من وين ابدا", "شو الخطوه الجايه", "ساعدني بالتمرين", "علقت ساعدني",
           "اعطيني فكره صغيره بدون الحل", "كيف احل هاد التمرين", "جربت كل اشي وما زبط", "التستات ما بتمرق شو اعمل", "شو اول خطوه", "وجهني",
           "مش فاهمه شو بده التمرين", "حللي التمرين", "اعطيني الحل", "اكتبلي الكود", "بدي الجواب", "تلميح لتمرين {t}", "علقت بتمرين {t}"]
PROGRESS_EN = ["how am i doing", "show my progress", "what is my progress", "how many lessons have i finished", "what should i study next", "what's my level",
               "which lesson is next", "am i on track", "how much is left in my course", "show my score", "what are my weak topics", "where did i stop",
               "what did i complete this week", "my study plan", "how many points do i have", "what is my mastery in {t}", "how far am i in {l}", "my stats please",
               "did i pass the quiz", "which topics should i review"]
PROGRESS_AR = ["كيف مستواي", "وين وصلت", "شو تقدمي", "قديش درس خلصت", "شو ادرس هلا", "شو الدرس الجاي", "قديش ضايلي بالكورس", "شو علاماتي",
               "شو المواضيع اللي ضعيفه فيها", "وين وقفت", "شو خلصت هالاسبوع", "خطتي الدراسيه", "قديش نقاطي", "قديش متقنه {t}", "وين صرت ب{l}",
               "نجحت بالكويز؟", "شو لازم اراجع", "ورجيني تقدمي", "مستواي بالبرمجه", "كم درس ضايل"]
OFF_EN = ["what's the weather today", "tell me a joke", "who won the football match", "write my history essay", "what is the capital of france",
          "how do i cook pasta", "recommend a movie", "what time is it", "who is the president", "can you book me a flight", "translate this to french",
          "what is love", "sing me a song", "how to lose weight", "best phone to buy", "what is bitcoin price", "do my math homework", "who are you dating",
          "play a game with me", "what's your favourite color", "how old are you", "write a poem about the sea", "tell me about the news", "hi", "hello", "thanks",
          "good morning", "thank you so much", "bye"]
OFF_AR = ["كيف الطقس اليوم", "احكيلي نكته", "مين فاز بالمباراه", "اكتبلي موضوع تعبير", "شو عاصمه فرنسا", "كيف اطبخ مقلوبه", "اقترحلي فيلم", "قديش الساعه",
          "مين الرئيس", "احجزلي طياره", "ترجملي هاد للفرنسي", "شو هو الحب", "غنيلي", "كيف انزل وزني", "شو احسن تلفون", "سعر البيتكوين", "حللي واجب الرياضيات",
          "بتحبني", "خلينا نلعب", "شو لونك المفضل", "قديش عمرك", "اكتبلي شعر", "شو الاخبار", "مرحبا", "هلا", "شكرا", "صباح الخير", "يعطيك العافيه", "مع السلامه"]

# ---------------- error messages per type (real formats from Python, JS, Java, C#) ----------------
ERRORS = {
    "syntax": ["SyntaxError: invalid syntax", "SyntaxError: expected ':'", "SyntaxError: unterminated string literal", "SyntaxError: '(' was never closed",
               "SyntaxError: Unexpected token '}'", "SyntaxError: missing ) after argument list", "Uncaught SyntaxError: Unexpected end of input",
               "error: ';' expected", "error: class, interface, or enum expected", "error CS1002: ; expected", "error CS1513: } expected", "error: illegal start of expression",
               "SyntaxError: invalid character", "Parse error: syntax error, unexpected end of file", "expected ';' before '}' token"],
    "indentation": ["IndentationError: expected an indented block", "IndentationError: unexpected indent", "IndentationError: unindent does not match any outer indentation level",
                    "TabError: inconsistent use of tabs and spaces in indentation", "IndentationError: expected an indented block after 'if' statement on line 3",
                    "IndentationError: expected an indented block after 'for' statement", "IndentationError: expected an indented block after function definition"],
    "name": ["NameError: name 'total' is not defined", "NameError: name 'pritn' is not defined", "ReferenceError: count is not defined", "Uncaught ReferenceError: x is not defined",
             "error: cannot find symbol", "error: cannot find symbol symbol: variable total", "error CS0103: The name 'total' does not exist in the current context",
             "UnboundLocalError: local variable 'count' referenced before assignment", "NameError: name 'Score' is not defined. Did you mean: 'score'?",
             "ReferenceError: Cannot access 'value' before initialization", "error CS0246: The type or namespace name 'Studnet' could not be found"],
    "type": ["TypeError: can only concatenate str (not \"int\") to str", "TypeError: unsupported operand type(s) for +: 'int' and 'str'", "TypeError: 'int' object is not callable",
             "TypeError: object of type 'int' has no len()", "TypeError: x.map is not a function", "TypeError: Assignment to constant variable.",
             "error: incompatible types: String cannot be converted to int", "error CS0029: Cannot implicitly convert type 'string' to 'int'",
             "TypeError: 'str' object does not support item assignment", "TypeError: list indices must be integers or slices, not str",
             "error: bad operand types for binary operator", "TypeError: missing 1 required positional argument: 'name'", "error CS1503: Argument 1: cannot convert from 'int' to 'string'"],
    "index": ["IndexError: list index out of range", "IndexError: string index out of range", "KeyError: 'age'", "java.lang.ArrayIndexOutOfBoundsException: Index 5 out of bounds for length 5",
              "System.IndexOutOfRangeException: Index was outside the bounds of the array.", "System.ArgumentOutOfRangeException: Index was out of range",
              "java.lang.StringIndexOutOfBoundsException: index 3, length 3", "KeyError: 'name'", "System.Collections.Generic.KeyNotFoundException: The given key was not present in the dictionary.",
              "IndexError: pop from empty list", "java.lang.IndexOutOfBoundsException: Index 0 out of bounds for length 0"],
    "zero_division": ["ZeroDivisionError: division by zero", "ZeroDivisionError: integer division or modulo by zero", "java.lang.ArithmeticException: / by zero",
                      "System.DivideByZeroException: Attempted to divide by zero.", "ZeroDivisionError: float division by zero", "the average prints Infinity", "the result is NaN after dividing by count"],
    "null_reference": ["AttributeError: 'NoneType' object has no attribute 'append'", "TypeError: Cannot read properties of undefined (reading 'length')",
                       "TypeError: Cannot read properties of null (reading 'value')", "java.lang.NullPointerException", "Exception in thread \"main\" java.lang.NullPointerException",
                       "System.NullReferenceException: Object reference not set to an instance of an object.", "TypeError: 'NoneType' object is not subscriptable",
                       "TypeError: undefined is not an object", "my function returns None", "the function returns undefined", "TypeError: 'NoneType' object is not iterable"],
    "value_format": ["ValueError: invalid literal for int() with base 10: 'abc'", "ValueError: could not convert string to float: ''", "java.lang.NumberFormatException: For input string: \"12a\"",
                     "System.FormatException: Input string was not in a correct format.", "ValueError: invalid literal for int() with base 10: ''", "parseInt returns NaN",
                     "ValueError: too many values to unpack", "ValueError: not enough values to unpack (expected 2, got 1)", "java.util.InputMismatchException", "ValueError: math domain error"],
    "import_module": ["ModuleNotFoundError: No module named 'numpy'", "ImportError: cannot import name 'sqrt' from 'math'", "Error: Cannot find module 'express'",
                      "error: package java.utils does not exist", "error CS0246: The type or namespace name 'Newtonsoft' could not be found (are you missing a using directive",
                      "ModuleNotFoundError: No module named 'request'", "Uncaught SyntaxError: Cannot use import statement outside a module", "fatal error: iostream.h: No such file or directory",
                      "error CS0234: The type or namespace name 'Linq' does not exist in the namespace 'System'"],
    "logic": ["my loop never stops", "the program runs forever", "infinite loop", "the output is wrong but there is no error", "it prints the wrong number",
              "the while loop does not end", "my code prints nothing", "the result is off by one", "the loop runs one time too many", "the if statement always goes to else",
              "the program freezes", "the total is always 0", "it only prints the last item", "the condition is never true", "the answer is wrong and i don't know why"],
}
ERR_AR_WRAP = ["طلعلي هاد الخطأ {e}", "شو يعني {e}", "ليش بطلعلي {e}", "عندي ايرور {e}", "الكود بطلع {e} شو الحل", "{e} ساعدني", "ما فهمت هاد الخطأ {e}", "كيف اصلح {e}"]
ERR_EN_WRAP = ["{e}", "i get {e}", "why do i get {e}", "what does {e} mean", "how do i fix {e}", "help: {e}", "my code says {e}", "got this error: {e}",
               "{e} on line {n}", "Traceback (most recent call last): File \"main.py\", line {n}, in <module> {e}", "{e} what am i doing wrong", "error {e} in {l}"]
LOGIC_AR = ["الحلقه ما بتخلص", "البرنامج ما بوقف", "النتيجه غلط بس ما في ايرور", "بطبع رقم غلط", "الكود ما بطبع اشي", "دايما بروح عال else", "المجموع دايما صفر",
            "بطبع اخر عنصر بس", "اللوب بلف مره زياده", "البرنامج علق"]


def fill(tpl, ar=False):
    pool = AR_TOPICS if ar else EN_TOPICS
    lang = random.choice(LANGS)
    return tpl.format(t=random.choice(pool), t2=random.choice(pool), l=AR_LANG[lang] if ar else lang, n=random.randint(2, 40))


def mistake_questions():
    """Real lesson mistakes become error questions (the 'why' text names the error)."""
    out = []
    for c in lessons:
        for m in c["mistakes"]:
            out.append(("my code fails: " + m["why"][:160], None))
            out.append((m["title"].lower() + " " + c["language"].lower(), None))
    return out


def error_label_for_text(text):
    t = text.lower()
    for key, msgs in ERRORS.items():
        for m in msgs:
            head = m.split(":")[0].lower()
            if head and len(head) > 5 and head in t:
                return key
    rules = [("indent", "indentation"), ("nameerror", "name"), ("not defined", "name"), ("typeerror", "type"), ("concatenate", "type"), ("index", "index"),
             ("keyerror", "index"), ("division", "zero_division"), ("none", "null_reference"), ("null", "null_reference"), ("undefined", "null_reference"),
             ("valueerror", "value_format"), ("syntax", "syntax"), ("never closed", "syntax"), ("expected", "syntax"), ("infinite", "logic"), ("forever", "logic")]
    for k, v in rules:
        if k in t:
            return v
    return "logic"


PRE_EN = ["", "", "hey, ", "please ", "quick question: ", "sorry, ", "hi, ", "ok "]
SUF_EN = ["", "", "?", " please", " thanks", " now", " in this lesson", "!"]
PRE_AR = ["", "", "لو سمحت ", "سؤال: ", "مرحبا ", "يا ريت ", "اسمع "]
SUF_AR = ["", "", "؟", " لو سمحت", " بسرعه", " هلا", " يعطيك العافيه"]


def vary(text):
    ar = any("؀" <= ch <= "ۿ" for ch in text)
    return (random.choice(PRE_AR if ar else PRE_EN) + text + random.choice(SUF_AR if ar else SUF_EN)).strip()


def grow(rows, label, target):
    """Template phrases with a random prefix/suffix until the class has `target` distinct rows."""
    out = set(rows); tries = 0
    while len(out) < target and tries < target * 40:
        out.add(vary(random.choice(rows))); tries += 1
    out = sorted(out)
    if len(out) > target:                      # a class with more phrasings than the target is sampled down (keeps classes balanced)
        out = random.sample(out, target)
    return [(t, label) for t in out]


def build():
    intents = []
    for _ in range(9):
        intents += [(fill(t), "concept") for t in CONCEPT_EN] + [(fill(t, True), "concept") for t in CONCEPT_AR]
    for _ in range(4):
        intents += [(fill(t), "hint") for t in HINT_EN] + [(fill(t, True), "hint") for t in HINT_AR]
        intents += [(fill(t), "progress") for t in PROGRESS_EN] + [(fill(t, True), "progress") for t in PROGRESS_AR]
    for _ in range(3):
        intents += [(t, "off_topic") for t in OFF_EN] + [(t, "off_topic") for t in OFF_AR]
    errors = []
    for key, msgs in ERRORS.items():
        for m in msgs:
            for w in random.sample(ERR_EN_WRAP, 6):
                errors.append((w.format(e=m, n=random.randint(2, 40), l=random.choice(LANGS)), key))
            for w in random.sample(ERR_AR_WRAP, 3):
                errors.append((w.format(e=m), key))
            head = m.split(":")[0].strip()
            if 4 < len(head) < 60 and " " not in head.strip("."):   # the bare error name, e.g. "IndentationError"
                for w in random.sample(ERR_EN_WRAP[:8], 2) + random.sample(ERR_AR_WRAP, 2):
                    errors.append((w.format(e=head, n=random.randint(2, 40), l=random.choice(LANGS)), key))
    for t in LOGIC_AR:
        errors += [(t, "logic"), ("ليش " + t, "logic"), (t + " شو المشكله", "logic")]
    for text, _ in mistake_questions():
        errors.append((text, error_label_for_text(text)))
    by = {}
    for t, lab in intents:
        by.setdefault(lab, []).append(t)
    # The knowledge base (data/my_answers.csv) also teaches the intent model: its "platform" questions form the 6th class
    # (questions about the site itself), and its concept / progress / off_topic questions join those classes.
    from faq import load
    for e in load(DATA / "my_answers.csv"):
        if e["intent"] in ("concept", "progress", "off_topic", "platform"):
            by.setdefault(e["intent"], []).extend(e["questions"])
    intents = []
    for lab in ("concept", "hint", "progress", "off_topic", "platform"):
        intents += grow(list(dict.fromkeys(by[lab])), lab, 420)
    intents += [(t, "error") for t, _ in random.sample(errors, 420)]
    # Duplicates add no information and inflate scores: keep one copy.
    intents = list(dict.fromkeys(intents)); errors = list(dict.fromkeys(errors))
    random.shuffle(intents); random.shuffle(errors)
    for name, rows, col in (("intents.csv", intents, "intent"), ("errors.csv", errors, "error_type")):
        with open(DATA / name, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f); w.writerow(["text", col]); w.writerows(rows)
    from collections import Counter
    print("intents.csv:", len(intents), dict(Counter(r[1] for r in intents)))
    print("errors.csv:", len(errors), dict(Counter(r[1] for r in errors)))


if __name__ == "__main__":
    build()
