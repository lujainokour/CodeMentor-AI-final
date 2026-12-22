(() => {
    if (window.learningUnavailable) return;
    "use strict";
    const course = window.pythonCurriculum;
    // Preserve the existing Foundations award when the curriculum grows.
    // New levels must never silently revoke a previously earned milestone.
    const certificateLevels = course.levels.filter(level => level.id <= 3);
    const button = document.getElementById("print-certificate");
    const byId = id => document.getElementById(id);
    function readState() {
        const raw = window.cmStorage.getItem("codementor-demo-session");
        const account = raw === null ? null : JSON.parse(raw);
        const signedIn = account?.role === "student" && account.isDemo === true && typeof account.email === "string" && Boolean(account.email.trim()) && typeof account.name === "string" && Boolean(account.name.trim());
        const progress = course.read();
        const tasks = certificateLevels.flatMap(level => level.tasks);
        const lessonsDone = certificateLevels.flatMap(level => level.lessons).every(lesson => progress.lessons.includes(lesson.id));
        const quizzesDone = certificateLevels.every(level => course.completed(level, progress));
        // Lessons-only languages (Java, C#, C++) have no coding tasks or final project yet, so this requirement cannot be met (it must not pass vacuously).
        const tasksDone = tasks.length > 0 && Boolean(course.projectTask) && tasks.every(id => progress.tasks.includes(id));
        const timestamps = [...certificateLevels.map(level => progress.assessments[level.id]?.submittedAt), ...tasks.map(id => progress.taskResults?.[id]?.submittedAt)].map(value => Date.parse(value)).filter(Number.isFinite);
        // Display-only counts for the track summary card (never used for eligibility).
        const levelLessons = certificateLevels.flatMap(level => level.lessons);
        const counts = { levels: certificateLevels.filter(level => course.completed(level, progress)).length, levelsTotal: certificateLevels.length,
            lessons: levelLessons.filter(lesson => progress.lessons.includes(lesson.id)).length, lessonsTotal: levelLessons.length,
            tasks: tasks.filter(id => progress.tasks.includes(id)).length, tasksTotal: tasks.length,
            quizzes: certificateLevels.filter(level => progress.assessments[level.id]?.score >= 70).length };
        return { account, signedIn, lessonsDone, quizzesDone, tasksDone, counts, ready: signedIn && lessonsDone && quizzesDone && tasksDone, date: timestamps.length ? new Date(Math.max(...timestamps)) : null };
    }
    function render() {
        button.disabled = true; document.body.classList.add("certificate-locked");
        try {
            const state = readState();
            const requirements = byId("certificate-requirements"); requirements.replaceChildren(); const remaining = [];
            [[state.signedIn, "Sign in with your student profile"], [state.lessonsDone, `Complete all ${certificateLevels.flatMap(level => level.lessons).length} ${course.name} lessons`], [state.quizzesDone, "Pass each level quiz with at least 70%"], [state.tasksDone, course.projectTask ? "Pass all 6 coding tasks, including the Study Task Manager project" : `Pass the coding tasks and final project (coming soon for ${course.name})`]].forEach(([done, label]) => {
                const item = document.createElement("li"); item.textContent = `${done ? "Done" : "Remaining"}: ${label}`; item.className = done ? "is-done" : "is-remaining"; if (!done) remaining.push(label); requirements.append(item);
            });
            byId("certificate-recipient").textContent = state.signedIn ? state.account.name.trim() : "Your name";
            byId("certificate-recipient").classList.toggle("certificate-name-long", state.signedIn && state.account.name.trim().length > 32);
            byId("certificate-status-title").textContent = state.ready ? "Your Completion badge is ready" : "Your Completion badge is ahead";
            byId("certificate-status-description").textContent = state.ready ? "Your saved records meet the completion requirements. Print your Completion badge or save it as a PDF. It is based on the learning records saved to your account. Online verification is not available yet, so it is not a verifiable credential." : "Preview the design below. Printing becomes available after completing the remaining requirements.";
            byId("certificate-date").textContent = state.ready && state.date ? state.date.toLocaleDateString("en-GB", {day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Amman"}) : state.ready ? "Completion date not recorded" : "—";
            if (state.ready && state.date) byId("certificate-date").dateTime = state.date.toISOString(); else byId("certificate-date").removeAttribute("datetime");
            byId("certificate-preview-label").textContent = state.ready ? "NOT A VERIFIABLE CREDENTIAL" : "COMPLETE THE REQUIREMENTS TO PRINT";
            button.disabled = !state.ready;
            document.body.classList.toggle("certificate-locked", !state.ready);
            // Premium layout: state pill, guidance and a compact summary of the same saved records.
            byId("cb-state").textContent = state.ready ? "Earned" : "Not yet earned"; byId("cb-state").className = state.ready ? "cb-state is-earned" : "cb-state";
            byId("cb-help").textContent = state.ready ? "All requirements are met. Print / Save as PDF opens your browser's print window; no file is saved automatically." : `Still to do: ${remaining.join("; ")}. Continue from your learning path.`;
            const c = state.counts, set = (id, value) => { byId(id).textContent = value; };
            set("cb-sum-lessons", `${c.lessons} / ${c.lessonsTotal}`); set("cb-sum-quizzes", `${c.quizzes} / ${c.levelsTotal}`); set("cb-sum-tasks", `${c.tasks} / ${c.tasksTotal}`); set("cb-sum-status", state.ready ? "Earned" : "In progress");
            byId("workspace-message").textContent = "";
        } catch {
            byId("certificate-status-title").textContent = "Completion badge unavailable";
            byId("workspace-message").textContent = "Your saved profile or progress could not be read. Existing records were kept.";
            byId("certificate-recipient").textContent = "Your name";
            byId("certificate-date").textContent = "—";
            byId("certificate-preview-label").textContent = "PREVIEW — SAVED RECORDS UNAVAILABLE";
            byId("cb-state").textContent = "Unavailable"; byId("cb-state").className = "cb-state"; byId("cb-help").textContent = "Your saved records could not be read, so nothing is shown as earned.";
            for (const id of ["cb-sum-lessons", "cb-sum-quizzes", "cb-sum-tasks", "cb-sum-status"]) byId(id).textContent = "—";
        }
    }
    button.addEventListener("click", () => { render(); if (!button.disabled) window.print(); });
    window.addEventListener("beforeprint", render);
    window.addEventListener("pageshow", render);
    window.addEventListener("learning-progress-changed", render);
    render();
})();
