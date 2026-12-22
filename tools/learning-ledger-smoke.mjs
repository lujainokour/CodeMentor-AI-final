// Phase 5 integration test: the relational learning backend (grading, unlocks, history, isolation) through the real HTTP API.
// Needs the app running (dev database). The answer keys are read from the seed file only to play the role of a student who answers correctly.
// Usage: node tools/learning-ledger-smoke.mjs [base]   |   node tools/learning-ledger-smoke.mjs [base] verify <email> <password> <language>
import fs from "node:fs";
const args = process.argv.slice(2);
const base = args[0] && args[0].startsWith("http") ? args.shift() : "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  -> " + x)); };
const seed = JSON.parse(fs.readFileSync(new URL("../src/CodeMentorAI.Mvc/Data/Sql/curriculum-seed.json", import.meta.url), "utf8"));
const course = lang => seed.courses.find(c => c.language === lang);
const PW = "LedgerSmoke#2026";

class Client {
    cookie = ""; csrf = "";
    async call(method, path, body) {
        const h = { cookie: this.cookie, origin: base }; if (this.csrf) h["x-csrf-token"] = this.csrf; if (body !== undefined) h["content-type"] = "application/json";
        const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
        const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) this.cookie = sc;
        let j = null; try { j = await r.json(); } catch { /* no body */ } return { s: r.status, j };
    }
    async signup() { const email = `ledger-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.test`; const r = await this.call("POST", "/api/auth/signup", { role: "student", name: "Ledger Student", email, age: 21, password: PW }); this.csrf = r.j.csrfToken; this.email = email; return this; }
    async login(email) { const r = await this.call("POST", "/api/auth/login", { email, password: PW }); this.csrf = r.j?.csrfToken; return r; }
    key(lang, name) { return (lang === "python" ? "" : lang + ":") + name; }
    put(key, value) { return this.call("PUT", "/api/student/records/" + encodeURIComponent(key), { value: JSON.stringify(value) }); }
    records() { return this.call("GET", "/api/student/records"); }
    progress(lang) { return this.call("GET", `/api/student/learning/${lang}/progress`); }
    onboard(language = "python", experience = "beginner", goal = "foundations") { return this.put("codementor-demo-onboarding", { language, experience, goal }); }
}

// A tiny model of the browser's own record (same shapes as js/domain/learning.js).
class Rec {
    constructor(lang) { this.lang = lang; this.p = { version: 1, lessons: [], tasks: [], assessments: {}, checks: {}, taskResults: {}, submissions: {}, revision: 0 }; }
    clone() { const r = new Rec(this.lang); r.p = JSON.parse(JSON.stringify(this.p)); return r; }
    bump() { this.p.revision += 1; return this; }
    check(lesson, answer, correct) { this.p.checks[lesson.id] = { correct, answer, checkedAt: new Date().toISOString() }; if (correct && !this.p.lessons.includes(lesson.id)) this.p.lessons.push(lesson.id); return this.bump(); }
    manual(lesson) { if (!this.p.lessons.includes(lesson.id)) this.p.lessons.push(lesson.id); return this.bump(); }
    quiz(levelId, answers, claimedScore) {
        const prev = this.p.assessments[levelId] || {}, now = new Date().toISOString();
        const key = course(this.lang).levels.find(l => l.id === levelId).quiz.map(q => q.correct);
        const correct = answers.filter((a, i) => a === key[i]).length, score = claimedScore ?? Math.round(correct / key.length * 100);
        this.p.assessments[levelId] = { ...prev, score: Math.max(prev.score || 0, score), lastScore: score, answers, bestAnswers: score >= (prev.score || 0) ? answers : prev.bestAnswers || prev.answers, kind: "local-quiz-demo", submittedAt: now };
        this.p.quizAttempts = [...(this.p.quizAttempts || []), { attempt: (this.p.quizAttempts || []).filter(a => a.levelId === levelId).length + 1, levelId, language: this.lang, score, correct, total: key.length, passed: score >= 70, answers, at: now }];
        return this.bump();
    }
    task(task, { tamper = false, failAt = null, claimPassedWithoutProof = false } = {}) {
        const cases = []; let passed = 0;
        for (const [i, t] of task.tests.entries()) {
            const good = failAt === null || i < failAt, output = good ? t.output : "wrong output";
            cases.push({ passed: good, input: tamper && i === 0 ? t.input + "x" : t.input, expected: t.output, output, error: null });
            if (good) passed++; else break;
        }
        const at = new Date().toISOString();
        if (claimPassedWithoutProof) { if (!this.p.tasks.includes(task.id)) this.p.tasks.push(task.id); return this.bump(); }
        this.p.taskResults[task.id] = { passed, total: task.tests.length, cases, code: task.solution, submittedAt: at };
        if (passed === task.tests.length) { if (!this.p.tasks.includes(task.id)) this.p.tasks.push(task.id); this.p.submissions[task.id] = { code: task.solution, passed, total: passed, submittedAt: at }; }
        return this.bump();
    }
}
const L = lang => course(lang).levels;
const wrongAnswer = (q) => (q.correct + 1) % 3;
async function completeLevelLessons(c, rec, lang, levelId, { viaChecks = true } = {}) {
    for (const [i, lesson] of L(lang).find(l => l.id === levelId).lessons.entries()) {
        if (viaChecks && i % 2 === 0) rec.check(lesson, lesson.check.correct, true); else rec.manual(lesson);
        const r = await c.put(c.key(lang, "codementor-demo-learning"), rec.p); if (r.s !== 200) return r;
    }
    return { s: 200 };
}

if (args[0] === "verify") {
    const [, email, , lang] = args; const c = new Client(); const l = await c.login(email); ok("login works after restart", l.s === 200);
    const pr = await c.progress(lang); ok("progress decided by the server survived the restart", pr.s === 200 && pr.j.levels[0].completed === true && pr.j.levels[1].available === true && pr.j.levels[0].attempts === 2 && pr.j.levels[0].best === 100, JSON.stringify(pr.j).slice(0, 300));
    const g = await c.records(); const rec = JSON.parse(g.j.records[c.key(lang, "codementor-demo-learning")].value);
    ok("learning record rebuilt from SQL Server keeps lessons, best/last score and two attempts", rec.lessons.length === 4 && rec.assessments[1].score === 100 && rec.assessments[1].lastScore === 100 && rec.quizAttempts.length === 2, JSON.stringify(rec).slice(0, 300));
    console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
}

// ---------------- Python ----------------
{
    const c = await new Client().signup();
    let r = await c.put("codementor-demo-learning", new Rec("python").check(L("python")[0].lessons[0], L("python")[0].lessons[0].check.correct, true).p);
    ok("learning progress is refused until onboarding exists (nothing invented)", r.s === 409 && r.j.error.code === "onboarding_required", JSON.stringify(r.j));
    await c.onboard();
    const rec = new Rec("python"); const lv1 = L("python")[0], lv2 = L("python")[1];
    r = await c.put("codementor-demo-learning", rec.check(lv1.lessons[0], lv1.lessons[0].check.correct, true).p);
    ok("a correct lesson check is accepted and stored", r.s === 200, JSON.stringify(r.j));
    let pr = await c.progress("python"); ok("server snapshot: 1 of 4 lessons, level 1 available, level 2 locked", pr.s === 200 && pr.j.levels[0].lessonsDone === 1 && pr.j.levels[0].available === true && pr.j.levels[1].available === false, JSON.stringify(pr.j.levels.slice(0, 2)));
    ok("the snapshot never contains answer keys", !JSON.stringify(pr.j).includes('"correct"') && !JSON.stringify(pr.j).includes("answerKey"));

    const bad = rec.clone().check(lv1.lessons[1], (lv1.lessons[1].check.correct + 1) % 3, true);
    r = await c.put("codementor-demo-learning", bad.p); ok("a lesson check claimed correct with a wrong answer is refused", r.s === 409 && r.j.error.code === "score_mismatch", JSON.stringify(r.j));
    const locked = rec.clone().manual(lv2.lessons[0]); r = await c.put("codementor-demo-learning", locked.p); ok("a lesson of a locked level is refused (server unlock rule)", r.s === 409 && r.j.error.code === "level_locked", JSON.stringify(r.j));
    const early = rec.clone().quiz(1, lv1.quiz.map(q => q.correct)); r = await c.put("codementor-demo-learning", early.p); ok("a quiz before all lessons are done is refused", r.s === 409 && r.j.error.code === "quiz_locked", JSON.stringify(r.j));

    r = await completeLevelLessons(c, rec, "python", 1); ok("the other three lessons are accepted (checks and self-checked)", r.s === 200, JSON.stringify(r.j));
    // failed attempt: first two right, last two wrong -> 50%
    const failAnswers = lv1.quiz.map((q, i) => (i < 2 ? q.correct : wrongAnswer(q)));
    r = await c.put("codementor-demo-learning", rec.clone().quiz(1, failAnswers).p); ok("a failed quiz attempt (50%) is graded and stored", r.s === 200, JSON.stringify(r.j));
    rec.quiz(1, failAnswers);
    pr = await c.progress("python"); ok("after 50%: level 1 NOT completed, best 50, 1 attempt, level 2 still locked", pr.j.levels[0].completed === false && pr.j.levels[0].best === 50 && pr.j.levels[0].attempts === 1 && pr.j.levels[1].available === false, JSON.stringify(pr.j.levels[0]));
    const inflated = rec.clone().quiz(1, failAnswers, 100); r = await c.put("codementor-demo-learning", inflated.p); ok("an inflated score (100% claimed for a 50% answer sheet) is refused", r.s === 409 && r.j.error.code === "score_mismatch", JSON.stringify(r.j));
    const sixtyNine = rec.clone().quiz(1, lv1.quiz.map((q, i) => (i < 3 ? q.correct : wrongAnswer(q)))); // 75% passes; 69% is not reachable with 4 questions, 50% fails
    pr = await c.progress("python"); ok("the refused inflation changed nothing", pr.j.levels[0].attempts === 1 && pr.j.levels[0].best === 50);
    r = await c.put("codementor-demo-learning", rec.clone().task(L("python")[0].tasks[0], { claimPassedWithoutProof: true }).p); ok("a task listed as passed without a result is refused", r.s === 409 && r.j.error.code === "task_unproven", JSON.stringify(r.j));
    // retry and pass at 75%, then 100%
    void sixtyNine; const passAnswers = lv1.quiz.map(q => q.correct);
    r = await c.put("codementor-demo-learning", rec.quiz(1, passAnswers).p); ok("a passing retry (100%) is accepted", r.s === 200, JSON.stringify(r.j));
    pr = await c.progress("python"); ok("level 1 completed, best 100, last 100, 2 attempts; level 2 now available", pr.j.levels[0].completed === true && pr.j.levels[0].best === 100 && pr.j.levels[0].last === 100 && pr.j.levels[0].attempts === 2 && pr.j.levels[1].available === true && pr.j.levels[2].available === false, JSON.stringify(pr.j.levels.slice(0, 3)));
    // coding tasks
    const t1 = lv1.tasks[0];
    r = await c.put("codementor-demo-learning", rec.clone().task(t1, { tamper: true }).p); ok("a task result whose test input was altered is refused", r.s === 409 && r.j.error.code === "task_mismatch", JSON.stringify(r.j));
    r = await c.put("codementor-demo-learning", rec.task(t1, { failAt: 0 }).p); ok("a failed task run (browser-reported) is stored as a failed attempt", r.s === 200, JSON.stringify(r.j));
    pr = await c.progress("python"); ok("a failed run does not pass the task", pr.j.levels[0].tasksPassed === 0, JSON.stringify(pr.j.levels[0]));
    await new Promise(z => setTimeout(z, 15)); r = await c.put("codementor-demo-learning", rec.task(t1).p); ok("a passing run is accepted and the task counts as passed", r.s === 200, JSON.stringify(r.j));
    pr = await c.progress("python"); ok("snapshot: 1 of 2 tasks passed on level 1", pr.j.levels[0].tasksPassed === 1, JSON.stringify(pr.j.levels[0]));
    r = await c.put("codementor-demo-learning", rec.p); ok("saving the same record again changes nothing and succeeds (idempotent)", r.s === 200);
    // the record the server returns
    const g = await c.records(); const back = JSON.parse(g.j.records["codementor-demo-learning"].value);
    ok("the returned record carries the server's facts: 4 lessons, scores 100/100, two attempts with the original answers, 1 passed task", back.lessons.length === 4 && back.assessments[1].score === 100 && back.assessments[1].lastScore === 100 && back.quizAttempts.length === 2 && JSON.stringify(back.quizAttempts[0].answers) === JSON.stringify(failAnswers) && back.tasks.length === 1, JSON.stringify(back).slice(0, 400));
    // a browser that sends a tampered "everything done" record gets the server's version back
    const tampered = { version: 1, lessons: L("python")[1].lessons.map(l => l.id), tasks: [], assessments: { 2: { score: 100, lastScore: 100, answers: [0, 0, 0, 0], bestAnswers: [0, 0, 0, 0], kind: "local-quiz-demo", submittedAt: new Date().toISOString() } }, revision: 99 };
    r = await c.put("codementor-demo-learning", { ...rec.p, lessons: [...rec.p.lessons, ...tampered.lessons], assessments: { ...rec.p.assessments, 2: tampered.assessments[2] }, revision: 99 });
    ok("a tampered record claiming level 2 done without evidence is refused", r.s === 409 || r.s === 400, JSON.stringify(r.j));

    // (placement choice and start levels moved to tools/phase6-smoke.mjs: a choice is only accepted when the server validated a placement attempt)

    // isolation
    const e = await new Client().signup(); await e.onboard(); pr = await e.progress("python");
    ok("another student has none of this student's progress", pr.j.levels.every(x => x.lessonsDone === 0 && x.attempts === 0 && x.best === null));
    const eg = await e.records(); ok("another student's record list does not include learning data", !eg.j.records["codementor-demo-learning"]);
    // logout / login
    const email = c.email; await c.call("POST", "/api/auth/logout", {}); pr = await c.progress("python"); ok("progress is not readable after logout", pr.s === 401);
    const again = new Client(); await again.login(email); pr = await again.progress("python"); ok("after logging in again the server still holds the progress", pr.j.levels[0].completed === true && pr.j.levels[0].attempts === 2);
    console.log("VERIFY_ARGS", email, PW, "python");
}

// ---------------- JavaScript (3 levels) ----------------
{
    const lang = "javascript"; const c = await new Client().signup(); await c.onboard("javascript", "basics", "problem-solving");
    const rec = new Rec(lang); const lv = L(lang);
    let pr = await c.progress(lang); ok("JavaScript: 3 levels, only level 1 available at the start", pr.s === 200 && pr.j.levels.length === 3 && pr.j.levels[0].available && !pr.j.levels[1].available);
    let r = await completeLevelLessons(c, rec, lang, 1); ok("JavaScript level 1 lessons accepted", r.s === 200, JSON.stringify(r.j));
    const fail = lv[0].quiz.map((q, i) => (i < 1 ? q.correct : wrongAnswer(q)));
    r = await c.put(c.key(lang, "codementor-demo-learning"), rec.quiz(1, fail).p); ok("JavaScript failed attempt (25%) stored", r.s === 200, JSON.stringify(r.j));
    pr = await c.progress(lang); ok("JavaScript after 25%: level 2 locked", pr.j.levels[0].best === 25 && !pr.j.levels[1].available);
    r = await c.put(c.key(lang, "codementor-demo-learning"), rec.quiz(1, lv[0].quiz.map(q => q.correct)).p); ok("JavaScript passing retry accepted", r.s === 200, JSON.stringify(r.j));
    r = await c.put(c.key(lang, "codementor-demo-learning"), rec.task(lv[0].tasks[0]).p); ok("JavaScript task result accepted (own TaskCode namespace, same task id as Python)", r.s === 200, JSON.stringify(r.j));
    r = await completeLevelLessons(c, rec, lang, 2); ok("JavaScript level 2 unlocked and its lessons accepted", r.s === 200, JSON.stringify(r.j));
    r = await c.put(c.key(lang, "codementor-demo-learning"), rec.quiz(2, lv[1].quiz.map(q => q.correct)).p); ok("JavaScript level 2 quiz passed", r.s === 200, JSON.stringify(r.j));
    r = await completeLevelLessons(c, rec, lang, 3); r = await c.put(c.key(lang, "codementor-demo-learning"), rec.quiz(3, lv[2].quiz.map(q => q.correct)).p); ok("JavaScript level 3 quiz passed", r.s === 200, JSON.stringify(r.j));
    pr = await c.progress(lang); ok("JavaScript path completed: 3 of 3 levels, pathCompleted true", pr.j.levels.every(x => x.completed) && pr.j.pathCompleted === true, JSON.stringify(pr.j));
    const py = await c.progress("python"); ok("the Python path of the same student is untouched by JavaScript progress", py.j.levels.every(x => x.lessonsDone === 0));
    console.log("VERIFY_ARGS_JS", c.email, PW, lang);
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
