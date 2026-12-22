// Phase 6 integration test: placement, onboarding/profile and code drafts in SQL Server, plus the starting-level authority.
// Needs the app running (dev database). Usage: node tools/phase6-smoke.mjs [base]   |   node tools/phase6-smoke.mjs [base] verify <email> <language>
import fs from "node:fs";
const args = process.argv.slice(2);
const base = args[0] && args[0].startsWith("http") ? args.shift() : "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  -> " + x)); };
const placementSeed = JSON.parse(fs.readFileSync(new URL("../src/CodeMentorAI.Mvc/Data/Sql/placement-seed.json", import.meta.url), "utf8"));
const curriculum = JSON.parse(fs.readFileSync(new URL("../src/CodeMentorAI.Mvc/Data/Sql/curriculum-seed.json", import.meta.url), "utf8"));
const bank = lang => placementSeed.banks.find(b => b.language === lang);
const PW = "PhaseSix#Smoke2026";
class Client {
    cookie = ""; csrf = "";
    async call(method, path, body) {
        const h = { cookie: this.cookie, origin: base }; if (this.csrf) h["x-csrf-token"] = this.csrf; if (body !== undefined) h["content-type"] = "application/json";
        const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
        const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) this.cookie = sc;
        let j = null; try { j = await r.json(); } catch { /* no body */ } return { s: r.status, j };
    }
    async signup() { const email = `p6-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.test`; const r = await this.call("POST", "/api/auth/signup", { role: "student", name: "Phase Six", email, age: 21, password: PW }); this.csrf = r.j.csrfToken; this.email = email; return this; }
    async login(email) { const r = await this.call("POST", "/api/auth/login", { email, password: PW }); this.csrf = r.j?.csrfToken; return r; }
    key(lang, name) { return (lang === "python" ? "" : lang + ":") + name; }
    put(key, value) { return this.call("PUT", "/api/student/records/" + encodeURIComponent(key), { value: typeof value === "string" ? value : JSON.stringify(value) }); }
    records() { return this.call("GET", "/api/student/records"); }
    progress(lang) { return this.call("GET", `/api/student/learning/${lang}/progress`); }
    onboard(language = "python", experience = "beginner", goal = "foundations") { return this.put("codementor-demo-onboarding", { language, experience, goal }); }
}
const attempt = (lang, answers, status = "submitted", id = "placement-" + crypto.randomUUID(), currentQuestion = 0) => ({ version: 1, id, revision: 1, languageId: lang, bankVersion: bank(lang).version, status, currentQuestion, answers, startedAt: new Date(Date.now() - 60000).toISOString(), ...(status === "submitted" ? { submittedAt: new Date().toISOString() } : {}) });
const choice = (lang, attemptId, startLevel, mode = "recommended") => ({ version: 1, ruleVersion: 1, languageId: lang, bankVersion: bank(lang).version, startLevel, mode, attemptId, selectedAt: new Date().toISOString() });
const correctUpTo = (lang, level) => bank(lang).questions.map(q => (q.level <= level ? q.correct : (q.correct + 1) % q.options.length));

if (args[0] === "verify") {
    const [, email, lang] = args; const c = new Client(); ok("login works after restart", (await c.login(email)).s === 200);
    const g = await c.records(); const ch = g.j.records[c.key(lang, "codementor-demo-placement-choice")];
    ok("placement choice survived the restart (validated, stored in SQL Server)", !!ch && JSON.parse(ch.value).startLevel === 3, JSON.stringify(ch));
    const pr = await c.progress(lang); ok("start level 3 still decides the unlocks after the restart", pr.j.levels[2].available === true && pr.j.levels[3].available === false);
    ok("onboarding comes from the profile table after the restart", JSON.parse(g.j.records["codementor-demo-onboarding"].value).goal === "problem-solving");
    console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
}

const lang = "python", PLACE = "codementor-demo-placement", CHOICE = "codementor-demo-placement-choice";
const c = await new Client().signup();
let r = await c.put(PLACE, attempt(lang, bank(lang).questions.map(q => q.correct)));
ok("placement is refused until onboarding exists (nothing invented)", r.s === 409 && r.j.error.code === "onboarding_required", JSON.stringify(r.j));
r = await c.put("codementor-demo-onboarding", { language: "python", experience: "expert", goal: "foundations" }); ok("an experience the application does not offer is refused", r.s === 400, JSON.stringify(r.j));
r = await c.put("codementor-demo-onboarding", { language: "klingon", experience: "beginner", goal: "foundations" }); ok("an unknown language is refused", r.s === 400, JSON.stringify(r.j));
r = await c.onboard("python", "basics", "problem-solving"); ok("onboarding is saved (stored in StudentProfiles)", r.s === 200, JSON.stringify(r.j));
let g = await c.records(); const ob = JSON.parse(g.j.records["codementor-demo-onboarding"].value);
ok("onboarding is read back from the profile table", ob.language === "python" && ob.experience === "basics" && ob.goal === "problem-solving", JSON.stringify(ob));

// in-progress attempt: save, resume, submit
const id = "placement-" + crypto.randomUUID(); const answers = Array(bank(lang).questions.length).fill(null);
answers[0] = bank(lang).questions[0].correct; answers[1] = "unsure";
r = await c.put(PLACE, attempt(lang, answers, "in-progress", id, 2)); ok("an in-progress placement attempt (one answer, one unsure) is saved", r.s === 200, JSON.stringify(r.j));
g = await c.records(); const resumed = JSON.parse(g.j.records[PLACE].value); ok("the saved attempt resumes with the same answers", resumed.status === "in-progress" && resumed.answers[0] === answers[0] && resumed.answers[1] === "unsure" && resumed.answers[2] === null, JSON.stringify(resumed.answers));
r = await c.put(PLACE, attempt(lang, answers, "submitted", id)); ok("submitting with unanswered questions is refused", r.s === 400, JSON.stringify(r.j));
const full = correctUpTo(lang, 2);
r = await c.put(PLACE, attempt(lang, full, "submitted", id)); ok("the finished attempt is submitted and graded on the server", r.s === 200, JSON.stringify(r.j));
r = await c.put(PLACE, attempt(lang, bank(lang).questions.map(q => (q.correct + 1) % q.options.length), "submitted", id)); ok("a submitted attempt cannot be rewritten (409)", r.s === 409 && r.j.error.code === "attempt_immutable", JSON.stringify(r.j));
r = await c.put(PLACE, attempt(lang, full, "submitted", id)); ok("saving the identical submitted attempt again is harmless", r.s === 200, JSON.stringify(r.j));

// choice authority
r = await c.put(CHOICE, choice(lang, "placement-" + crypto.randomUUID(), 3)); ok("a choice that points to no saved attempt is refused", r.s === 409 && r.j.error.code === "choice_mismatch", JSON.stringify(r.j));
r = await c.put(CHOICE, choice(lang, id, 1, "override")); ok("an override from level 1 is accepted", r.s === 200, JSON.stringify(r.j));
let pr = await c.progress(lang); ok("override: level 1 current, level 2 locked", pr.j.levels[0].available === true && pr.j.levels[1].available === false && pr.j.levels[0].placedOut === false);
r = await c.put(CHOICE, choice(lang, id, 2, "override")); ok("an override that starts above level 1 is refused", r.s === 400, JSON.stringify(r.j));
r = await c.put(CHOICE, choice(lang, id, 4)); ok("starting above the maximum skip (level 3) is refused", r.s === 400, JSON.stringify(r.j));
const weak = attempt(lang, bank(lang).questions.map(q => (q.correct + 1) % q.options.length)); r = await c.put(PLACE, weak); ok("a second (retake) attempt with weak answers is saved", r.s === 200);
r = await c.put(CHOICE, choice(lang, weak.id, 3)); ok("forging start level 3 for a weak attempt is refused, the server recommends level 1", r.s === 409 && r.j.error.code === "choice_mismatch", JSON.stringify(r.j));
pr = await c.progress(lang); ok("the refused forgery changed nothing (still the override)", pr.j.levels[1].available === false);
r = await c.put(CHOICE, choice(lang, id, 3)); ok("the genuine recommendation (level 3, 75%+ on levels 1 and 2) is accepted", r.s === 200, JSON.stringify(r.j));
pr = await c.progress(lang); ok("start level 3: levels 1-2 placed out, level 3 available, level 4 locked", pr.j.levels[0].placedOut && pr.j.levels[1].placedOut && pr.j.levels[2].available === true && pr.j.levels[3].available === false, JSON.stringify(pr.j.levels.slice(0, 4).map(x => [x.id, x.available, x.placedOut])));
g = await c.records(); ok("the choice comes back from SQL Server", JSON.parse(g.j.records[CHOICE].value).startLevel === 3 && JSON.parse(g.j.records[CHOICE].value).attemptId === id);

// another student cannot use this attempt, and a stored (forged) choice is never trusted
const d = await new Client().signup(); await d.onboard();
r = await d.put(CHOICE, choice(lang, id, 3)); ok("another student cannot use this placement attempt", r.s === 409, JSON.stringify(r.j));
r = await d.put(PLACE, attempt(lang, full, "submitted", id)); ok("another student cannot take over this attempt id", r.s === 409, JSON.stringify(r.j));
pr = await d.progress(lang); ok("another student has no placement effect", pr.j.levels[0].placedOut === false && pr.j.levels[2].available === false);

// lessons of a placed-out level are not needed, level 3 content is accepted, level 4 refused (same rule as before, now fed by the validated choice)
const lv3 = curriculum.courses.find(x => x.language === "python").levels[2], lv4 = curriculum.courses.find(x => x.language === "python").levels[3];
const rec = { version: 1, lessons: [lv3.lessons[0].id], tasks: [], assessments: {}, checks: { [lv3.lessons[0].id]: { correct: true, answer: lv3.lessons[0].check.correct, checkedAt: new Date().toISOString() } }, revision: 1 };
r = await c.put("codementor-demo-learning", rec); ok("a level 3 lesson is accepted after the validated placement", r.s === 200, JSON.stringify(r.j));
r = await c.put("codementor-demo-learning", { ...rec, lessons: [...rec.lessons, lv4.lessons[0].id], revision: 2 }); ok("a level 4 lesson is still refused", r.s === 409 && r.j.error.code === "level_locked", JSON.stringify(r.j));

// code drafts in TaskWorkspaceState
const task = curriculum.courses.find(x => x.language === "python").levels[0].tasks[0];
const draft = (taskId, code, input = "") => ({ version: 1, taskId, code, input, updatedAt: new Date().toISOString() });
r = await c.put("codementor-demo-code-" + task.id, draft(task.id, "print('draft v1')", "7")); ok("a code draft (the browser's JSON) is saved (TaskWorkspaceState)", r.s === 200, JSON.stringify(r.j));
r = await c.put("codementor-demo-code-" + task.id, draft(task.id, "print('draft v2')", "8")); ok("the draft is updated in place", r.s === 200);
g = await c.records(); ok("the draft comes back from SQL Server", (() => { const d = JSON.parse(g.j.records["codementor-demo-code-" + task.id].value); return d.version === 1 && d.taskId === task.id && d.code === "print('draft v2')" && d.input === "8"; })(), JSON.stringify(g.j.records["codementor-demo-code-" + task.id]));
r = await c.put("codementor-demo-code-no-such-task", draft("no-such-task", "x")); ok("a draft for an unknown task is refused", r.s === 400, JSON.stringify(r.j));
r = await c.put("codementor-demo-code-" + task.id, "print(1)"); ok("a draft that is not the browser's draft format is refused", r.s === 400, JSON.stringify(r.j));
r = await c.put("codementor-demo-code-" + task.id, draft("other-task", "x")); ok("a draft whose task id does not match its key is refused", r.s === 400, JSON.stringify(r.j));
const other = await d.records(); ok("another student does not see this student's draft", !other.j.records["codementor-demo-code-" + task.id]);

// JavaScript placement (12 questions, 3 levels)
const j = await new Client().signup(); await j.onboard("javascript", "beginner", "projects");
const ja = attempt("javascript", correctUpTo("javascript", 2)); r = await j.put(j.key("javascript", PLACE), ja); ok("a JavaScript placement attempt is accepted", r.s === 200, JSON.stringify(r.j));
r = await j.put(j.key("javascript", CHOICE), choice("javascript", ja.id, 3)); ok("JavaScript recommended start level 3 is accepted", r.s === 200, JSON.stringify(r.j));
pr = await j.progress("javascript"); ok("JavaScript level 3 available, level 1 placed out", pr.j.levels[2].available === true && pr.j.levels[0].placedOut === true);
const pyp = await j.progress("python"); ok("the JavaScript choice does not affect the Python path", pyp.j.levels[2].available === false);
console.log("VERIFY_ARGS", c.email, lang);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
