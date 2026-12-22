// Assistant role-tools smoke test against a running MVC app (dev database). Live model steps need GEMINI_API_KEY in the SERVER's environment.
const base = process.argv[2] || "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : " " + x)); };
class Client {
    cookie = ""; csrf = "";
    async call(method, path, body) {
        const h = { cookie: this.cookie, origin: base }; if (this.csrf) h["x-csrf-token"] = this.csrf; if (body !== undefined) h["content-type"] = "application/json";
        const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
        const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) this.cookie = sc;
        let j = null; try { j = await r.json(); } catch {} return { s: r.status, j };
    }
    async signup(role) { const r = await this.call("POST", "/api/auth/signup", { role, name: `Tools ${role}`, email: `tools-${role}-${Date.now()}@example.test`, age: 21, password: "ToolsSmoke#2026ok" }); this.csrf = r.j.csrfToken; return r; }
    tool(body) { return this.call("POST", "/api/assistant/tool", body); }
}
const st = new Client(); await st.signup("student");
let r = await st.call("GET", "/api/assistant/status"); const ids = r.j.tools.map(t => t.id);
ok("student sees the 8 student tools, hidden attempt-help not listed", r.s === 200 && ids.length === 8 && ids.includes("practice-check") && !ids.includes("attempt-help") && !ids.includes("learning-insights"), ids.join());
ok("tool descriptors keep fields and consent mode", r.j.tools.find(t => t.id === "cv-review").consent === "required" && r.j.tools.find(t => t.id === "practice-hint").fields[0].options.length === 2);
r = await st.tool({ tool: "my-progress" }); ok("my-progress with no records", r.s === 200 && /no saved assistant practice/.test(r.j.text));
r = await st.tool({ tool: "practice-hint", exercise: "boundary", level: "0" }); ok("first hint (approved text, not last)", r.s === 200 && r.j.last === false && r.j.text.length > 10);
r = await st.tool({ tool: "practice-hint", exercise: "boundary", level: "1" }); ok("second hint is last", r.j.last === true);
r = await st.tool({ tool: "practice-hint", exercise: "boundary", level: "2" }); ok("hint past the end is 400", r.s === 400);
r = await st.tool({ tool: "practice-hint", exercise: "nope" }); ok("unknown exercise is 404", r.s === 404);
r = await st.tool({ tool: "practice-check", exercise: "boundary", answer: "No" }); ok("wrong objective answer scores 0 (server key)", r.s === 200 && r.j.score === 0 && r.j.max === 1);
const attemptId = crypto.randomUUID();
r = await st.tool({ tool: "practice-check", exercise: "boundary", answer: "Yes.", attemptId }); ok("correct objective answer scores 1", r.j.score === 1);
await st.tool({ tool: "practice-check", exercise: "boundary", answer: "Yes", attemptId }); 
r = await st.tool({ tool: "my-progress" }); ok("progress counts 2 attempts (duplicate attemptId ignored)", /Server-checked practice: 2 · 1\/2 points/.test(r.j.text), r.j.text);
r = await st.tool({ tool: "practice-coach", exercise: "loops", question: "Can you give me an example?" }); ok("coaching without consent uses the approved cue (no model)", r.s === 200 && /no model used/.test(r.j.label));
r = await st.tool({ tool: "practice-check", exercise: "loops", answer: "ok", consent: false }); ok("open answer without consent is 400", r.s === 400 && r.j.error.code === "consent_required");
r = await st.tool({ tool: "cv-review", resume: "x", consent: false }); ok("CV review without consent is 400", r.s === 400);
r = await st.tool({ tool: "application-preview", resume: "My CV", coverLetter: "Hello" }); ok("application preview sends nothing", r.s === 200 && /PREVIEW ONLY/.test(r.j.text));
r = await st.tool({ tool: "portfolio-draft", title: "My app", brief: "I built the login", extra: "http://insecure.example" }); ok("portfolio rejects non-HTTPS link", r.s === 400);
r = await st.tool({ tool: "portfolio-draft", title: "My app", brief: "I built the login", essential: "C#", extra: "https://example.com/x" }); ok("portfolio draft uses the student's own words", r.s === 200 && r.j.text.includes("I built the login") && r.j.text.includes("Tools: C#"));
r = await st.tool({ tool: "proposal-draft", title: "Site", brief: "A landing page" }); ok("proposal template without AI", r.s === 200 && /Template draft/.test(r.j.label));
r = await st.tool({ tool: "attempt-help", attempt: { language: "Python", task: "loops-1", skill: "loops", passed: 1, total: 3, submittedAt: "2026-11-22T10:00:00Z" } }); ok("attempt help from a browser summary", r.s === 200 && /1\/3/.test(r.j.text) && r.j.link.path);
r = await st.tool({ tool: "attempt-help", attempt: { language: "Ruby", task: "x", skill: "loops", passed: 1, total: 3, submittedAt: "2026-11-22T10:00:00Z" } }); ok("invalid attempt summary rejected", r.s === 400);
r = await st.tool({ tool: "learning-insights" }); ok("student cannot use admin insights (403)", r.s === 403);
r = await st.tool({ tool: "opportunity-draft", title: "x", brief: "y" }); ok("student cannot use company tool (403)", r.s === 403);
r = await st.tool({ tool: "does-not-exist" }); ok("unknown tool is 404", r.s === 404);
const noCsrf = new Client(); noCsrf.cookie = st.cookie; r = await noCsrf.tool({ tool: "my-progress" }); ok("tool call without CSRF is 403", r.s === 403);
const co = new Client(); await co.signup("company"); r = await co.call("GET", "/api/assistant/status"); ok("company sees only its job-post tool", r.j.tools.length === 1 && r.j.tools[0].id === "opportunity-draft");
r = await co.tool({ tool: "opportunity-draft", title: "Intern", brief: "Help our team" }); ok("company job post template", r.s === 200 && /Essential requirements/.test(r.j.text));
r = await co.tool({ tool: "my-progress" }); ok("company cannot use student tools (403)", r.s === 403);
const live = (await st.call("GET", "/api/assistant/status")).j.available; console.log("   provider configured on server:", live);
if (live) {
    r = await st.tool({ tool: "practice-check", exercise: "loops", consent: true, answer: "When the list is empty the loop body runs zero times, so the counter stays at zero because it is never incremented." });
    ok("REAL model rubric check returns a formative score with quoted evidence", r.s === 200 && Number.isInteger(r.j.score) && r.j.max === 4 && r.j.items?.length === 2, JSON.stringify(r.j).slice(0, 200)); console.log("   ", String(r.j.text).split("\n")[0]);
    r = await st.tool({ tool: "proposal-draft", title: "Landing page", brief: "One page for a bakery", consent: true }); ok("REAL model proposal draft", r.s === 200 && /AI draft/.test(r.j.label) && r.j.text.length > 40, JSON.stringify(r.j).slice(0, 160));
    r = await st.tool({ tool: "cv-review", consent: true, resume: "Jane Doe. I built a small Python calculator and a to-do list app while studying at CodeMentor AI. I completed all lessons of Level 1." });
    ok("REAL model CV review (strengths verified as exact excerpts)", r.s === 200 && /Strengths/.test(r.j.text) && r.j.editable, JSON.stringify(r.j).slice(0, 160));
}
console.log("\n" + pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
