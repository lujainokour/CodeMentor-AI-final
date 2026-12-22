# 20 new questions: judged by hand (2026-12-07)

None of these questions are in the training data or the knowledge base. The same 20 questions (17 conversations, 3 follow-ups)
were asked before and after the reasoning changes. Raw answers: `llm_novel_eval_before.json`, `llm_novel_eval_after.json`
(`tests/CodeMentorAI.Mvc.Tests/NovelQuestionsEval.cs`, run with `CM_EVAL=1`).

Pass = correct and answers the question. Partial = correct but generic, or answers only part of it. Fail = wrong, off-topic or no answer.
Gen = written by the fine-tuned model (G = from general knowledge, no CodeMentor context); Fetch = retrieval/template answer.

| # | Question | Before | After |
|---|---|---|---|
| 1 | while vs for loop, when to pick each | Partial (Gen, copied the while lesson) | Partial (Gen, same) |
| 2 | شو الفرق بين == و = | Fail (answered == vs ===) | Fail (same) |
| 3 | function returns None (print instead of return) | Partial (Gen, right cause + invented sentence) | Partial (Fetch: logic-error help; the model's draft was rejected for an invented sentence) |
| 4 | what is a dictionary in python? | Fail (C# Dictionary lesson) | Pass (Gen, Python lesson) |
| 5 | follow-up: طيب اعطيني مثال ثاني | Fail (not found) | Fail (Fetch: same lesson example again) |
| 6 | follow-up: and in Java? | Fail (not found) | Fail (not found: the model only repeated the Python answer, which is now caught) |
| 7 | recursion for a 10-year-old | Pass | Pass |
| 8 | list or set to check if a name exists? | Fail (C# List lesson) | Partial (G: "set is faster" is right, the reason given is wrong) |
| 9 | ليش return مش print؟ | Partial (Fetch: functions lesson) | Partial (Fetch: same; the model's draft was rejected) |
| 10 | range(5) prints 0..4, wanted 1..5 | Fail (Gen, invented "total") | Pass (Fetch: off-by-one with range, from the lesson; invented draft rejected) |
| 11 | what does self mean in a python class? | Fail (treated as an error) | Fail (class/object answer, not self) |
| 12 | explain try and except | Pass | Pass |
| 13 | follow-up: ليش ما بستخدم if بدالها؟ | Fail (if lesson) | Fail (try/except again) |
| 14 | TypeError: can only concatenate str | Pass | Pass |
| 15 | sum of even numbers, no full solution | Partial (generic steps) | Partial (Gen, list reminder, no code) |
| 16 | array vs linked list | Pass | Pass |
| 17 | let vs const in JavaScript | Fail (answered === vs ==) | Partial (Gen: const right, let muddled) |
| 18 | what is an API, real example | Fail (not found) | Pass (G: correct, HTTP example) |
| 19 | شو يعني variable scope؟ | Pass | Pass |
| 20 | book a session, can I cancel? | Partial (cancel not answered) | Partial (same) |

| | Pass | Partial | Fail | Score (partial = ½) |
|---|---|---|---|---|
| Before | 5 | 5 | 10 | 7.5 / 20 = 38% |
| After | 8 | 7 | 5 | 11.5 / 20 = 58% |

Written by the model: 12/20 before, 14/20 after (2 of them from general knowledge, marked as such in the answer).
No answer after the change states a false fact about the platform; three wrong drafts (3, 6, 10) were caught and replaced.

What still fails is reasoning across turns and explaining "why" (5, 6, 11, 13): the 1.5B model, trained on single questions
whose answers mostly copy the context, repeats or copies instead of reasoning. See docs/ai-assistant-model.md section 13.
