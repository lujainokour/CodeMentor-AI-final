/* Lesson depth: extra explanation, worked examples, common mistakes, ungraded practice questions and a
   "try it yourself" exercise for the current lesson. Display only: it never changes saved progress, graded
   checks or quizzes. Content lives in js/lesson-depth/<language>.js as window.lessonDepth[language][lessonId]. */
(() => {
"use strict";
if (window.learningUnavailable || window.savedLessonMode) return;
const language = window.cmStorage?.activeLanguage?.();
const lessonId = new URLSearchParams(location.search).get("lesson") || "variables";
const anchor = document.getElementById("topic-exercise");
const withDepth = ["python", "javascript", "java", "csharp"];
if (!withDepth.includes(language) || !anchor) return;

const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
};
const codeBlock = text => { const pre = node("pre", "question-code"); pre.append(node("code", "", text)); return pre; };
const section = (id, heading) => {
    const box = node("section", "dashboard-card module-section lesson-depth");
    const title = node("h2", "", heading); title.id = id; box.setAttribute("aria-labelledby", id);
    box.append(title);
    return box;
};

function explanation(depth) {
    if (!depth.paragraphs?.length) return null;
    const box = section("depth-deeper-title", "Going deeper");
    depth.paragraphs.forEach(text => box.append(node("p", "", text)));
    if (depth.keyPoints?.length) {
        box.append(node("h3", "lesson-small-heading", "Key points"));
        const list = node("ul", "roadmap-requirements");
        depth.keyPoints.forEach(text => list.append(node("li", "", text)));
        box.append(list);
    }
    return box;
}

function examples(depth) {
    if (!depth.examples?.length) return null;
    const box = section("depth-examples-title", "More worked examples");
    depth.examples.forEach((example, index) => {
        box.append(node("h3", "lesson-small-heading", `Example ${index + 1}: ${example.title}`));
        if (example.explain) box.append(node("p", "", example.explain));
        box.append(codeBlock(example.code));
        if (example.input) { box.append(node("p", "dashboard-footnote", "Input typed by the user:")); box.append(node("pre", "lesson-output", example.input)); }
        box.append(node("p", "dashboard-footnote", example.terminal ? "What the terminal shows:" : "Output:"));
        box.append(node("pre", "lesson-output", example.output));
    });
    return box;
}

function mistakes(depth) {
    if (!depth.mistakes?.length) return null;
    const box = section("depth-mistakes-title", "Common mistakes");
    depth.mistakes.forEach(mistake => {
        box.append(node("h3", "lesson-small-heading", mistake.title));
        if (mistake.wrong) { box.append(node("p", "dashboard-footnote", "Wrong:")); box.append(codeBlock(mistake.wrong)); }
        box.append(node("p", "", mistake.why));
        if (mistake.right) { box.append(node("p", "dashboard-footnote", "Correct:")); box.append(codeBlock(mistake.right)); }
    });
    return box;
}

function practice(depth) {
    if (!depth.practice?.length) return null;
    const box = section("depth-practice-title", "Practice questions");
    box.append(node("p", "dashboard-footnote", "Extra practice to test yourself. These answers are not graded or saved."));
    depth.practice.forEach((item, index) => {
        const form = node("form", "lesson-depth-question");
        const fieldset = node("fieldset", "question-options");
        fieldset.append(node("legend", "", `${index + 1}. ${item.question}`));
        if (item.code) fieldset.append(codeBlock(item.code));
        item.options.forEach((option, optionIndex) => {
            const label = node("label", "answer-option");
            const input = node("input"); input.type = "radio"; input.name = `depth-q${index}`; input.value = optionIndex; input.required = true;
            label.append(input, node("span", "", option));
            fieldset.append(label);
        });
        const button = node("button", "button button-outline", "Check"); button.type = "submit";
        const feedback = node("p", "form-message"); feedback.setAttribute("role", "status"); feedback.setAttribute("aria-live", "polite");
        form.append(fieldset, button, feedback);
        form.addEventListener("submit", event => {
            event.preventDefault();
            const chosen = form.querySelector("input:checked");
            if (!chosen) return;
            const right = Number(chosen.value) === item.correct;
            feedback.textContent = (right ? "Correct. " : `Not quite. The answer is: ${item.options[item.correct]}. `) + (item.explanation || "");
            feedback.classList.toggle("is-error", !right);
            feedback.classList.toggle("is-success", right);
        });
        box.append(form);
    });
    return box;
}

function tryIt(depth) {
    const task = depth.tryIt;
    if (!task) return null;
    const box = section("depth-try-title", "Try it yourself: mini exercise");
    box.append(node("p", "", task.prompt));
    if (task.expected) { box.append(node("p", "dashboard-footnote", task.input ? "With the sample input below, the expected output is:" : "Expected output:")); box.append(node("pre", "lesson-output", task.expected)); }
    const editorId = "depth-try-code";
    const label = node("label", "", "Your code"); label.htmlFor = editorId;
    const editor = node("textarea", "code-editor"); editor.id = editorId; editor.rows = Math.min(14, Math.max(6, (task.starter || "").split("\n").length + 2)); editor.spellcheck = false; editor.value = task.starter || "";
    box.append(label, editor);
    const runnerKind = window.pythonCurriculum?.runner;
    const runner = window.learningRunner || (runnerKind === "none" ? null : runnerKind === "csharp" ? window.csharpRunner : runnerKind === "javascript" ? window.javascriptRunner : window.pythonRunner);
    if (runner) {
        const inputId = "depth-try-input";
        const inputLabel = node("label", "", "Sample input (one value per line)"); inputLabel.htmlFor = inputId;
        const input = node("textarea", "code-editor"); input.id = inputId; input.rows = 3; input.spellcheck = false; input.value = task.input || "";
        const run = node("button", "button button-primary", "Run my code"); run.type = "button"; run.id = "depth-try-run";
        const result = node("pre", "lesson-output"); result.id = "depth-try-output"; result.setAttribute("aria-live", "polite");
        run.addEventListener("click", async () => {
            run.disabled = true; result.textContent = "Running…";
            try {
                const response = await runner.execute(editor.value, input.value);
                result.textContent = response.error ? `Error: ${response.error}` : response.output || "Program finished with no output.";
            } catch (error) { result.textContent = error.message; }
            finally { run.disabled = false; }
        });
        box.append(inputLabel, input, run, result);
    } else {
        box.append(node("p", "dashboard-footnote", "This language does not run in the browser yet. Write your answer, then compare it with the solution or run it in your own editor."));
        if (task.input) { box.append(node("p", "dashboard-footnote", "Sample input:")); box.append(node("pre", "lesson-output", task.input)); }
    }
    const reveal = node("details", "lesson-depth-solution");
    reveal.append(node("summary", "", "Show a possible solution"), codeBlock(task.solution));
    if (task.note) reveal.append(node("p", "dashboard-footnote", task.note));
    box.append(reveal);
    return box;
}

function render() {
    const depth = window.lessonDepth?.[language]?.[lessonId];
    if (!depth) return;
    const parts = [explanation(depth), examples(depth), mistakes(depth), practice(depth), tryIt(depth)].filter(Boolean);
    const host = node("div", "lesson-depth-host"); host.id = "lesson-depth";
    host.append(...parts);
    anchor.before(host);
}

// Python, Java and C# content is split in two files (basics, then later levels); they load in order, then the lesson renders once.
const files = ["python", "java", "csharp"].includes(language) ? [language, `${language}-advanced`] : [language];
(function load(index) {
    if (index >= files.length) { render(); return; }
    const script = document.createElement("script");
    script.src = `../../js/lesson-depth/${files[index]}.js`;
    script.onload = () => load(index + 1);
    script.onerror = () => load(index + 1); // Missing depth content: the core lesson still works.
    document.head.append(script);
})(0);
})();
