(() => {
if (window.learningUnavailable) return;
const tasks = window.pythonCurriculum.tasks;
window.pythonWorkspaceTasks = tasks;
// "Code editor" in the menu has no ?task=: open the draft in progress, otherwise the next task the student has not passed.
// The address is updated so every other script on the page works on the same task.
function nextTaskId() {
    let passed = [];
    try { passed = JSON.parse(window.cmStorage.getItem("codementor-demo-learning"))?.tasks || []; } catch {}
    const open = [];
    try {
        for (const level of window.pythonCurriculum.levels) {
            if (!window.subscriptionStore.canAccessLevel(level.id)) continue;
            open.push(...level.tasks.filter(id => tasks[id] && !passed.includes(id)));
        }
    } catch {}
    const draft = open.find(id => { try { return Boolean(window.cmStorage.getItem(`codementor-demo-code-${id}`)); } catch { return false; } });
    return draft || open[0] || "student-profile";
}
let taskId = new URLSearchParams(
    window.location.search
).get("task");
if (!taskId) {
    taskId = nextTaskId();
    const address = new URL(window.location.href);
    address.searchParams.set("task", taskId);
    window.history.replaceState(window.history.state, "", address);
}

try {
    const taskLevel = window.pythonCurriculum?.levels.find(level => level.tasks.includes(taskId));
    if (taskLevel && !window.subscriptionStore.canAccessLevel(taskLevel.id)) {
        window.location.replace("subscription.html");
        return;
    }
} catch {
    window.location.replace("subscription.html?access=unavailable");
    return;
}

const task = tasks[taskId];

const editor = document.getElementById("code-editor");
const programInput = document.getElementById("program-input");
const draftStatus = document.getElementById("draft-status");
const message = document.getElementById("workspace-message");

const saveButton = document.getElementById("save-draft");
const runButton = document.getElementById("run-code");
const submitButton = document.getElementById("submit-code");
const resetButton = document.getElementById("reset-code");

const resetDialog = document.getElementById("reset-dialog");
const cancelReset = document.getElementById("cancel-reset");
const confirmReset = document.getElementById("confirm-reset");

const draftKey = `codementor-demo-code-${taskId}`;

let saveTimer;
let hasUnsavedChanges = false;
let tabCanLeaveEditor = false;
let draftLoaded = false;
let workspaceOwner;
let accountChanged = false;
function currentOwner() {
    const raw = window.cmStorage.getItem("codementor-demo-session");
    if (raw === null) return "guest";
    const account = JSON.parse(raw);
    if (account?.role !== "student" || !account.email?.trim()) throw new Error("Your student profile is unavailable.");
    return account.email.trim().toLowerCase() + ":" + window.cmStorage.activeLanguage();
}
try { workspaceOwner = currentOwner(); } catch { accountChanged = true; }
function assertWorkspaceOwner() {
    let activeOwner; try { activeOwner = currentOwner(); } catch { activeOwner = null; }
    if (accountChanged || activeOwner !== workspaceOwner) {
        accountChanged = true;
        clearTimeout(saveTimer);
        hasUnsavedChanges = false;
        draftLoaded = false;
        window.learningRunner?.stop();
        editor.value = "";
        programInput.value = "";
        document.getElementById("program-output").textContent = "";
        document.getElementById("submission-completion").hidden = true;
        [editor, programInput, saveButton, runButton, submitButton, resetButton].forEach(node => node.disabled = true);
        draftStatus.textContent = "Account changed — reload required";
        throw new Error("Your account changed. Reload this page before editing or submitting. The previous account's records were kept.");
    }
    const level = window.pythonCurriculum?.levels.find(level => level.tasks.includes(taskId));
    if (level && !window.subscriptionStore.canAccessLevel(level.id)) throw new Error("Premium access is required for this task. Your saved code was kept.");
}
function checkWorkspaceOwner() {
    try { assertWorkspaceOwner(); } catch (error) { showMessage(error.message, true); }
}
window.addEventListener("storage", event => { if (["codementor-profile-v1", "codementor-platform-v1", null].includes(event.key) || event.key?.includes("codementor-demo-language")) checkWorkspaceOwner(); });
window.addEventListener("student-account-changed", checkWorkspaceOwner);
window.addEventListener("focus", checkWorkspaceOwner);
window.addEventListener("pageshow", checkWorkspaceOwner);

function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("is-error", isError);
}

function saveDraft(showConfirmation = false) {
    if (!task || !draftLoaded) {
        return false;
    }

    clearTimeout(saveTimer);

    try {
        assertWorkspaceOwner();
        window.cmStorage.setItem(
            draftKey,
            JSON.stringify({
                version: 1,
                taskId: taskId,
                code: editor.value,
                input: programInput.value,
                updatedAt: new Date().toISOString()
            })
        );

        hasUnsavedChanges = false;
        draftStatus.textContent = "Draft saved";

        if (showConfirmation) {
            showMessage(`Your code and input are saved ${window.cmServerSync?.active() ? "to your account" : "on this device"}.`);
        }

        return true;
    } catch {
        draftStatus.textContent = "Draft not saved";

        showMessage(
            "Couldn’t save your draft. Keep this page open and try Save draft again.",
            true
        );

        return false;
    }
}

function scheduleSave() {
    hasUnsavedChanges = true;
    draftStatus.textContent = "Saving…";
    showMessage("");

    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
        saveDraft();
    }, 500);
}

function loadTask() {
    document.getElementById("editor-title").textContent = "main." + (window.pythonCurriculum.extension || "py");
    if (window.pythonCurriculum.id === "csharp") {
        const runtimeHelp = [...document.querySelectorAll(".coding-help")].find(p => p.textContent.includes("runs on your device"));
        if (runtimeHelp) runtimeHelp.textContent = "C# executes in a separately configured isolated runtime. Code is never executed on the application host.";
    }
    document.title = `${task.title} | CodeMentor AI`;
    const level = window.pythonCurriculum.levels.find(level => level.tasks.includes(taskId));
    if (level) {
        document.querySelector(".coding-task-panel > .eyebrow").textContent = `LEVEL ${level.id} / PRACTICE TASK`;
        const back = document.getElementById("task-level-back");
        back.href = `module.html?level=${level.id}`; back.textContent = `Back to ${level.title}`;
    }
    const needsInput = task.tests.some(test => Boolean(test.input));
    programInput.hidden = !needsInput;
    document.querySelector('label[for="program-input"]').hidden = !needsInput;
    document.getElementById("task-title").textContent = task.title;
    document.getElementById("task-description").textContent =
        task.description;

    const requirements = document.getElementById("task-requirements");

    task.requirements.forEach(function (text) {
        const item = document.createElement("li");
        item.textContent = text;
        requirements.append(item);
    });

    document.getElementById("example-input").textContent =
        task.input || "No input required.";

    document.getElementById("expected-output").textContent =
        task.output;

    document.getElementById("mentor-link").href =
        `../student/mentor.html?task=${encodeURIComponent(taskId)}`;

    editor.value = task.starter;
    programInput.value = task.input;

    try {
        const saved = window.cmStorage.getItem(draftKey);

        if (saved) {
            const draft = JSON.parse(saved);

            if (
                draft?.version !== 1 ||
                draft.taskId !== taskId ||
                typeof draft.code !== "string" ||
                typeof draft.input !== "string"
            ) {
                throw new Error("Invalid draft");
            }

            editor.value = draft.code;
            programInput.value = draft.input;
            draftStatus.textContent = "Saved draft loaded";
        } else {
            draftStatus.textContent = "Starter code loaded";
        }

        draftLoaded = true;
    } catch {
        draftStatus.textContent = "Draft unavailable";

        editor.disabled = true;
        programInput.disabled = true;
        saveButton.disabled = true;
        runButton.disabled = true;
        submitButton.disabled = true;

        showMessage(
            "Your saved draft could not be loaded. It has not been overwritten. " +
            "Use Reset code only if you want to replace it.",
            true
        );
    }
}

editor.addEventListener("input", scheduleSave);
programInput.addEventListener("input", scheduleSave);
window.addEventListener("cm-accessibility-beforechange", event => {
    if (hasUnsavedChanges && !saveDraft()) event.preventDefault();
});

editor.addEventListener("keydown", function (event) {
    if (!window.cmAccessibility?.confirmed() || window.cmAccessibility.preferences().learningMode !== "standard") return;
    if (event.key === "Escape") {
        tabCanLeaveEditor = true;
        return;
    }

    if (event.key === "Tab") {
        if (tabCanLeaveEditor || event.shiftKey) {
            tabCanLeaveEditor = false;
            return;
        }

        event.preventDefault();

        editor.setRangeText(
            "    ",
            editor.selectionStart,
            editor.selectionEnd,
            "end"
        );

        scheduleSave();
        return;
    }

    tabCanLeaveEditor = false;
});

editor.addEventListener("blur", function () {
    tabCanLeaveEditor = false;
});

saveButton.addEventListener("click", function () {
    saveDraft(true);
});

let running = false;
const stopButton = document.getElementById("stop-code");
const outputPanel = document.getElementById("program-output");
function busy(value) {
    running = value;
    [runButton, submitButton, resetButton, saveButton, editor, programInput].forEach(element => element.disabled = value || accountChanged);
    stopButton.hidden = !value;
}
// Grading and recording rules live in js/domain/learning.js; storage in js/data/learning-repository.js (Slice 1).
// Client-side grading is not tamper-resistant: results are stored with the demo labels already shown on this page.
function saveTestResult(passed, cases, solution) {
    assertWorkspaceOwner();
    window.cmData.learning.update(
        progress => window.cmDomain.learning.applyTaskResult(progress, taskId, { passed, total: task.tests.length, cases, code: solution, now: new Date().toISOString() }),
        { unreadableMessage: "Saved progress is unavailable. Your solution was kept, but results could not be recorded." }
    );
    window.dispatchEvent(new CustomEvent("task-attempt-recorded", { detail: { taskId } }));
}
async function execute(submit) {
    if (running || !task || !draftLoaded) return;
    if (!editor.value.trim()) {
        showMessage("Write your solution first.", true); editor.focus(); return;
    }
    if (!saveDraft()) return;
    const solution = editor.value;
    let executionStarted = false;
    function executionStatus(text) {
        if (text === `Running ${window.pythonCurriculum.name}...`) executionStarted = true;
        showMessage(text);
    }
    busy(true); outputPanel.textContent = "";
    try {
        if (!submit) {
            const result = await window.learningRunner.execute(solution, programInput.value, executionStatus);
            assertWorkspaceOwner();
            window.dispatchEvent(new CustomEvent("task-attempt-recorded", { detail: { taskId } }));
            outputPanel.textContent = result.output + (result.error ? `\n${result.error}` : "");
            showMessage(result.error ? `${window.pythonCurriculum.name} found an error. Review the details below and try again.` : "Program finished.", Boolean(result.error));
            return;
        }
        let passed = 0;
        const cases = [];
        if (window.pythonCurriculum.id === "csharp") {
            const result = await window.csharpRunner.submit(solution, programInput.value, executionStatus);
            assertWorkspaceOwner();
            outputPanel.textContent = result.cases.map((item,index) => `Test ${index+1}: ${item.passed ? "Passed" : "Needs work"}${item.error ? "\n"+item.error : ""}`).join("\n") + "\n" + result.output + (result.error ? "\n"+result.error : "");
            const session = await fetch("/api/auth/status",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json());
            const response = await fetch("/api/student/learning/csharp/record",{credentials:"same-origin",headers:{"X-CSRF-Token":session.csrfToken},cache:"no-store"});
            if (!response.ok) throw new Error("The evaluation was saved, but progress could not be refreshed. Reload before submitting again.");
            const record = await response.json(); assertWorkspaceOwner();
            window.cmStorage.setItem("codementor-demo-learning",JSON.stringify(record));
            window.dispatchEvent(new CustomEvent("task-attempt-recorded",{detail:{taskId}}));
            showMessage(result.passed ? "All checks passed. Your C# submission was evaluated and saved by the server." : "Some checks need work. Review the output and ask the tutor for a hint.",!result.passed);
            return;
        }
        for (const [index, test] of task.tests.entries()) {
            showMessage(`Checking test ${index + 1} of ${task.tests.length}...`);
            const result = await window.learningRunner.execute(solution + (task.verify || ""), test.input, text => { if (text === `Running ${window.pythonCurriculum.name}...`) executionStarted = true; showMessage(`Test ${index + 1}: ${text}`); });
            assertWorkspaceOwner();
            const correct = window.cmDomain.learning.isCaseCorrect(result, test);
            cases.push({ passed: correct, input: test.input, expected: test.output, output: result.output, error: result.error });
            outputPanel.textContent += `Test ${index + 1}: ${correct ? "Passed" : "Needs work"}\n`;
            if (!correct) {
                saveTestResult(passed, cases, solution);
                outputPanel.textContent += `Input:\n${test.input || "(none)"}\nExpected:\n${test.output}\nYour output:\n${result.output || "(empty)"}\n${result.error || ""}\n`;
                showMessage("Some checks did not pass. Use the input and expected output above to improve your solution.", true);
                return;
            }
            passed++;
        }
        saveTestResult(passed, cases, solution);
        // Slice 3: say which lessons this passed task backs as assessed evidence (task.topics), from the saved record.
        let evidenceNote = "";
        try {
            const cover = window.cmDomain.learning.taskCoverage(window.cmData.learning.read().progress, taskId, window.pythonCurriculum.taskTopics);
            const title = id => window.pythonCurriculum.allLessons.find(lesson => lesson.id === id)?.title || id;
            if (cover.backed.length) evidenceNote += ` It now backs ${cover.backed.map(title).join(", ")} as assessed task evidence.`;
            if (cover.pending.length) evidenceNote += ` Complete ${cover.pending.map(title).join(", ")} so this task counts as evidence there.`;
        } catch { /* the saved result above is unaffected */ }
        showMessage(`All ${passed} checks passed! Task completion saved ${window.cmServerSync?.active() ? "to your account" : "on this device"}.${evidenceNote}`);
    } catch (error) {
        if (executionStarted && !accountChanged) window.dispatchEvent(new CustomEvent("task-attempt-recorded", { detail: { taskId } }));
        showMessage(error.message, true);
    } finally {
        busy(false);
    }
}
runButton.addEventListener("click", () => execute(false));
submitButton.addEventListener("click", () => execute(true));
stopButton.addEventListener("click", () => window.learningRunner.stop());

resetButton.addEventListener("click", function () {
    if (task) {
        resetDialog.showModal();
    }
});

cancelReset.addEventListener("click", function () {
    resetDialog.close();
});

confirmReset.addEventListener("click", function () {
    try {
        assertWorkspaceOwner();
        window.cmStorage.setItem(
            draftKey,
            JSON.stringify({
                version: 1,
                taskId: taskId,
                code: task.starter,
                input: task.input,
                updatedAt: new Date().toISOString()
            })
        );
    } catch {
        resetDialog.close();
        showMessage("Couldn’t reset your saved draft. Try again.", true);
        return;
    }

    clearTimeout(saveTimer);

    editor.value = task.starter;
    programInput.value = task.input;
    editor.disabled = false;
    programInput.disabled = false;

    saveButton.disabled = false;
    runButton.disabled = false;
    submitButton.disabled = false;

    draftLoaded = true;
    hasUnsavedChanges = false;
    draftStatus.textContent = "Starter code saved";

    document.getElementById("program-output").textContent =
        "Your program output will appear here after execution.";

    resetDialog.close();
    showMessage("Your code has been reset.");
    editor.focus();
});

window.addEventListener("beforeunload", function (event) {
    if (!hasUnsavedChanges) {
        return;
    }

    if (!saveDraft()) {
        event.preventDefault();
        event.returnValue = "";
    }
});

if (task) {
    loadTask();
    const reviewLink = document.getElementById("open-code-review");
    reviewLink.href = `../student/code-review.html?task=${encodeURIComponent(taskId)}`;
    reviewLink.addEventListener("click", event => { if (!saveDraft()) event.preventDefault(); });
} else {
    document.getElementById("task-title").textContent = "Task not found";
    draftStatus.textContent = "Unknown task";

    editor.disabled = true;
    programInput.disabled = true;

    [saveButton, runButton, submitButton, resetButton].forEach(
        function (button) {
            button.disabled = true;
        }
    );

    showMessage(
        `Return to the ${window.pythonCurriculum.name} learning path and choose an available task.`,
        true
    );
    // Lessons-only languages (Java, C#, C++) have no code runner: do not claim one, and do not show a Python file name.
    if (window.pythonCurriculum.runner === "none") {
        const help = [...document.querySelectorAll(".coding-help")].find(p => p.textContent.includes("runs on your device"));
        if (help) help.textContent = `${window.pythonCurriculum.name} has lessons and a level quiz for now. Coding tasks and running code are coming soon.`;
        const fileName = document.getElementById("editor-title");
        if (fileName) fileName.textContent = window.pythonCurriculum.name;
    }
    const reviewLink = document.getElementById("open-code-review");

reviewLink.href =
    `../student/code-review.html?task=${encodeURIComponent(taskId)}`;

reviewLink.addEventListener("click", function (event) {
    if (!saveDraft()) {
        event.preventDefault();
    }
});
}
})();
