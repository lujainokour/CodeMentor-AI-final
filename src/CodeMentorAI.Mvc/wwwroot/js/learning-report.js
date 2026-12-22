(() => {
    if (window.learningUnavailable) return;
    "use strict";
    const report = document.getElementById("learning-report");
    const status = document.getElementById("report-message");
    const print = document.getElementById("print-report");
    const trackChip = document.getElementById("lr-track");
    const labels = window.languageCatalog.labels;
    const lessons = Object.fromEntries(window.pythonCurriculum.allLessons.map(lesson => [lesson.id, lesson.title]));
    const tasks = { "student-profile": "Create a student profile", receipt: "Build a simple receipt", "grade-checker": "Check a grade", "sum-numbers": "Sum a range", "list-summary": "Summarise a list", "task-manager": "Study Task Manager project" };
    Object.keys(tasks).forEach(id => delete tasks[id]);
    Object.assign(tasks, Object.fromEntries(Object.values(window.pythonCurriculum.tasks).map(task => [task.id, task.title])));
    const object = value => value && typeof value === "object" && !Array.isArray(value);
    const PASS_MARK = 70;   // the existing quiz threshold; shown here, never changed
    function read(key) {
        const raw = window.cmStorage.getItem(key);
        return raw === null ? null : JSON.parse(raw);
    }
    function el(tag, text, cls, parent) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; if (parent) parent.append(node); return node; }
    function card(title, sub, cls = "") { const node = el("section", undefined, `lr-card ${cls}`.trim(), report); const head = el("div", undefined, "lr-card-head", node); el("h2", title, "lr-card-title", head); if (sub) el("p", sub, "lr-card-sub", head); return node; }
    function chips(parent, values, empty, cls) {
        if (!values.length) { el("p", empty, "lr-empty", parent); return; }
        const ul = el("ul", undefined, "lr-chips", parent); values.forEach(value => el("li", value, cls, ul));
    }
    const finite = value => typeof value === "number" && Number.isFinite(value);
    function load() {
        report.hidden = true; print.disabled = true; report.replaceChildren(); status.textContent = ""; status.classList.remove("is-error");
        if (trackChip) trackChip.hidden = true;
        try {
            const session = read("codementor-demo-session");
            if (!object(session) || session.role !== "student" || session.isDemo !== true || typeof session.name !== "string" || !session.name.trim()) {
                status.textContent = "Sign in to a student account to view your learning report."; return;
            }
            const preferences = read("codementor-demo-onboarding");
            if (preferences !== null && (!object(preferences) || !Object.hasOwn(labels, preferences.language))) throw new Error("Invalid preferences");
            const learning = read("codementor-demo-learning");
            if (learning !== null && (!object(learning) || learning.version !== 1 || !Array.isArray(learning.lessons) || !learning.lessons.every(value => typeof value === "string") || !Array.isArray(learning.tasks) || !learning.tasks.every(value => typeof value === "string") || !object(learning.assessments))) throw new Error("Invalid learning data");
            if (learning && !Object.values(learning.assessments).every(value => object(value) && typeof value.score === "number" && Number.isFinite(value.score) && value.score >= 0 && value.score <= 100)) throw new Error("Invalid assessment data");

            const course = window.pythonCurriculum, progress = learning || { version: 1, lessons: [], tasks: [], assessments: {} };
            const trackName = preferences || read("codementor-demo-language") ? labels[window.cmStorage.activeLanguage()] : "Not selected";
            // Slice 3: each lesson says how it was completed (check passed / task passed / self-checked), from the shared domain rules.
            // Declared here, not inside a nested block, because several sections below use it.
            const kindOf = id => window.cmDomain.learning.lessonEvidence(learning, id, window.pythonCurriculum.taskTopics), evidenceUi = window.cmUi.evidence;
            // The same read-only model My Progress renders. The report still works without it (older pages, tests): sections that need it say so.
            let model = null; try { model = window.studentOverview.build(); } catch { model = null; }
            const modelOk = Boolean(model && model.ready && !model.learningError);

            const done = learning ? Object.keys(lessons).filter(id => learning.lessons.includes(id)) : [];
            const passed = learning ? Object.keys(tasks).filter(id => learning.tasks.includes(id)) : [];
            const levels = course.levels.map(level => {
                const saved = learning && Object.hasOwn(learning.assessments, String(level.id)) ? learning.assessments[level.id] : null;
                return { id: level.id, title: level.title, completed: Boolean(learning) && course.completed(level, progress), score: saved ? saved.score : null, saved };
            });
            const levelsDone = levels.filter(level => level.completed).length, allDone = levels.length > 0 && levelsDone === levels.length;
            const lessonsDone = done.length, lessonsTotal = Object.keys(lessons).length;
            const quizzes = levels.filter(level => level.saved);
            const dated = quizzes.filter(level => Number.isFinite(Date.parse(level.saved.submittedAt))).sort((a, b) => Date.parse(b.saved.submittedAt) - Date.parse(a.saved.submittedAt));
            const latest = dated[0] || quizzes[quizzes.length - 1] || null;
            const latestScore = latest ? (finite(latest.saved.lastScore) && dated[0] ? latest.saved.lastScore : latest.score) : null;
            const partial = Boolean(window.languageCatalog?.get?.(course.id)?.lessonsOnly);
            const status_ = !learning ? "Not started" : allDone ? (partial ? "All available levels completed" : "Track completed") : (lessonsDone || quizzes.length) ? "In progress" : "Not started";
            const current = levels.find(level => !level.completed);
            // Completion badge eligibility: the exact requirement already used by the Completion badge page (certificates.js), read-only.
            const badgeLevels = course.levels.filter(level => level.id <= 3);
            const eligible = Boolean(learning) && badgeLevels.flatMap(level => level.lessons).every(lesson => learning.lessons.includes(lesson.id)) && badgeLevels.every(level => course.completed(level, progress)) && Boolean(course.projectTask) && badgeLevels.flatMap(level => level.tasks).length > 0 && badgeLevels.flatMap(level => level.tasks).every(id => learning.tasks.includes(id));
            const earnedBadges = modelOk ? model.achievements.filter(item => item.earned) : null;

            if (trackChip) { trackChip.textContent = trackName === "Not selected" ? "No track selected" : `${trackName} track`; trackChip.hidden = false; }

            // ---- document header (the title is visible in print; on screen the page heading carries it) ----
            const head = el("header", undefined, "lr-doc-head", report);
            el("p", "CODEMENTOR AI · FRONTEND DEMO", "eyebrow", head);
            el("h2", "Learning Report", "lr-doc-title", head);
            const meta = el("dl", undefined, "lr-meta", head);
            [["Student", session.name.trim()], ["Selected path", trackName], ["Prepared", new Date().toLocaleString("en-GB")]].forEach(([term, value]) => { const row = el("div", undefined, undefined, meta); el("dt", term, undefined, row); el("dd", value, undefined, row); });
            el("p", "Notice: this report is built from learning records kept by your browser, which can be edited by the user and are not verified achievements. It is not an official certificate.", "services-notice lr-notice", report);
            el("p", "Learning records are saved in this browser and synced to your account while you are signed in. They are not verified by an instructor.", "lr-small", report);

            // ---- summary cards ----
            const summary = el("div", undefined, "lr-summary", report);
            [["Levels completed", `${levelsDone} / ${levels.length}`, allDone ? "All levels passed" : "Lessons done and quiz passed (70%)"],
             ["Achievements earned", earnedBadges ? `${earnedBadges.length} / ${model.achievements.length}` : "—", earnedBadges ? "Badges from your own work" : "Open My Progress for badge details"],
             ["Latest quiz result", latest ? `${latestScore}%` : "No quiz yet", latest ? `Level ${latest.id} · pass mark ${PASS_MARK}%` : "No saved quiz result"],
             ["Completion badge", eligible ? "Eligible" : "Not yet eligible", "Completion badge, not a verified certificate"]].forEach(([label, value, sub]) => {
                const item = el("article", undefined, "lr-stat", summary); el("p", label, "lr-stat-label", item); el("p", value, "lr-stat-value", item); el("p", sub, "lr-stat-sub", item);
            });

            // ---- learning summary + level performance ----
            const row = el("div", undefined, "lr-grid", report);
            const sumCard = card("Learning summary", "Your overall learning results and current status.");
            row.append(sumCard);
            const facts = el("dl", undefined, "lr-facts", sumCard);
            const fact = (term, value) => { const item = el("div", undefined, undefined, facts); el("dt", term, undefined, item); el("dd", value, undefined, item); };
            fact("Active language", trackName);
            fact("Current level", !learning && !current ? "—" : allDone ? (partial ? "All available levels completed (more coming soon)" : "All levels completed") : current ? `Level ${current.id} · ${current.title}` : "—");
            fact("Levels completed", `${levelsDone} of ${levels.length}`);
            fact("Learning status", status_);
            fact("Lessons completed", `${lessonsDone} of ${lessonsTotal}`);
            fact("Coding tasks passed", `${passed.length} of ${Object.keys(tasks).length}`);
            const choice = course.placementChoice();
            if (choice) fact("Placement starting choice", `Level ${choice.startLevel} (separate from completed work)`);
            if (choice) {
                const placedOut = course.levels.filter(level => course.placedOut(level, progress)).map(level => level.title);
                fact("Placed out — not completed", placedOut.length ? placedOut.join(", ") : "None currently");
            }
            el("h3", "Recorded accomplishments", "lr-subtitle", sumCard);
            if (!learning) el("p", "No learning progress has been saved in this tab.", "lr-empty", sumCard);
            else {
                chips(sumCard, done.map(id => `${lessons[id]} (${evidenceUi.label(kindOf(id))})`), "No completed lessons recorded.", "lr-chip");
                chips(sumCard, passed.map(id => tasks[id]), "No passed tasks recorded.", "lr-chip lr-chip-task");
                const unknown = learning.lessons.filter(id => !Object.hasOwn(lessons, id)).length + learning.tasks.filter(id => !Object.hasOwn(tasks, id)).length;
                if (unknown) el("p", `${unknown} unrecognised activity records were excluded from this summary. Saved data was not changed.`, "lr-small", sumCard);
            }

            const perf = card("Level performance", "Saved quiz scores per level.", "lr-perf");
            row.append(perf);
            const chart = el("div", undefined, "lr-chart", perf); chart.setAttribute("role", "list"); chart.setAttribute("aria-label", "Saved quiz score for each level");
            levels.forEach(level => {
                const has = level.saved !== null, col = el("div", undefined, "lr-col", chart); col.setAttribute("role", "listitem");
                col.setAttribute("aria-label", has ? `Level ${level.id} quiz: ${level.score}%` : `Level ${level.id} quiz: no result saved`);
                el("span", has ? `${level.score}%` : "No result", `lr-col-value${has ? "" : " is-missing"}`, col);
                const track = el("span", undefined, "lr-col-track", col);
                const bar = el("span", undefined, `lr-bar${has ? "" : " is-missing"}${has && level.score === 0 ? " is-zero" : ""}`, track);
                if (has) bar.style.setProperty("--h", `${level.score}%`);
                el("span", `L${level.id}`, "lr-col-label", col);
            });
            // QA-002: best / last score and recorded attempts per level, as before the redesign (shared domain summary, read-only).
            if (quizzes.length) {
                el("h3", "Saved quiz results", "lr-subtitle", perf);
                const results = el("ul", undefined, "lr-results", perf);
                quizzes.forEach(level => {
                    let text;
                    try { const quiz = window.cmDomain.learning.quizSummary(learning, Number(level.id)); text = `Level ${level.id}: best ${quiz.best}% · last ${quiz.last}% · ${quiz.hasHistory ? `${quiz.attempts} recorded ${quiz.attempts === 1 ? "attempt" : "attempts"}` : "earlier attempts not recorded"} (saved result)`; }
                    catch { text = `Level ${level.id}: best ${level.score}% (saved result)`; }
                    el("li", text, "lr-small", results);
                });
            }
            el("p", `Solid bar: a saved quiz score (0% is a real score of zero). Dashed outline: no quiz result saved. Pass mark ${PASS_MARK}%.`, "lr-small", perf);

            // ---- insights ----
            const insight = el("div", undefined, "lr-grid", report);
            const strong = card("Strengths", "Supported by a passed lesson check, coding task or quiz.");
            insight.append(strong);
            const strengths = [...done.filter(id => ["check_passed", "task_passed"].includes(kindOf(id))).map(id => lessons[id]), ...levels.filter(level => level.completed).map(level => `Level ${level.id} quiz passed (${level.score}%)`)];
            chips(strong, strengths, "No strengths are recorded yet. Pass a lesson check or a level quiz to build evidence.", "lr-chip lr-chip-good");
            const review = card("Areas to review", "Topics you can revisit to strengthen your skills.");
            insight.append(review);
            let revisit = [];
            if (modelOk && Array.isArray(model.reviewPlan)) revisit = model.reviewPlan.map(topic => ({ id: topic.id, text: topic.title }));
            else if (learning && object(learning.checks)) revisit = Object.keys(lessons).filter(id => object(learning.checks[id]) && learning.checks[id].correct === false && !learning.lessons.includes(id)).map(id => ({ id, text: lessons[id] }));
            const belowPass = levels.filter(level => level.saved && level.score < PASS_MARK).map(level => ({ text: `Level ${level.id} quiz: ${level.score}% (below the ${PASS_MARK}% pass mark)` }));
            const revisitAll = [...revisit, ...belowPass];
            chips(review, revisitAll.map(item => item.text), "Nothing needs review right now based on your saved answers.", "lr-chip lr-chip-warn");

            // ---- achievements + next steps ----
            const lower = el("div", undefined, "lr-grid", report);
            const badges = card("Achievements", earnedBadges ? `${earnedBadges.length} of ${model.achievements.length} earned` : "Badge details are shown on My Progress.");
            lower.append(badges);
            if (earnedBadges) {
                chips(badges, earnedBadges.map(item => item.title), "No badges earned yet. Badges come only from your own completed work.", "lr-chip lr-chip-badge");
                const more = el("a", "View achievement details", "lr-link lr-screen-only", badges); more.href = "progress.html#achievements";
            } else { const more = el("a", "Open My Progress for achievement details", "lr-link lr-screen-only", badges); more.href = "progress.html#achievements"; }
            const next = card("Next steps", "Recommended from your saved learning state.");
            lower.append(next);
            if (modelOk && model.next) {
                el("p", model.next.title, "lr-next-title", next); el("p", model.next.description, "lr-small", next);
                const go = el("a", model.next.label, "button button-primary lr-screen-only", next); go.href = model.next.href;
            } else el("p", "Open My Progress to see your recommended next activity.", "lr-small", next);
            if (revisit.length && revisit[0].id) { const again = el("a", `Review: ${revisit[0].text}`, "lr-link lr-screen-only", next); again.href = `lesson.html?lesson=${encodeURIComponent(revisit[0].id)}`; }

            // ---- projects + scope ----
            const scope = card("Projects and report scope");
            el("p", learning && learning.tasks.includes("task-manager") ? "Study Task Manager: passed the automated browser checks." : "Study Task Manager: no passing solution recorded yet. Build and submit the project in the coding workspace.", "lr-small", scope);
            el("p", "Source: your account, selected learning path and learning activities. Age, email, password and private requests are excluded. No official certificates are inferred.", "lr-small", scope);
            report.hidden = false; print.disabled = false;
        } catch {
            report.replaceChildren();
            status.textContent = "Your saved report data could not be read. No records were deleted or replaced. Check your profile and progress before trying again.";
            status.classList.add("is-error");
        }
    }
    print.addEventListener("click", () => { if (!print.disabled) window.print(); });
    window.addEventListener("pageshow", load);
})();
