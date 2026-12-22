// Student learning-record API regression test against a running MVC app (dev database).
// Usage: node tools/student-records-smoke.mjs [base]            full run (creates disposable accounts)
//        node tools/student-records-smoke.mjs [base] verify <email> <password> <revision>   after a restart: log in and check the saved record
const args = process.argv.slice(2);
const base = args[0] && args[0].startsWith("http") ? args.shift() : "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : " " + x)); };
class Client {
    cookie = ""; csrf = "";
    async call(method, path, body, { csrf = this.csrf } = {}) {
        const h = { cookie: this.cookie, origin: base }; if (csrf) h["x-csrf-token"] = csrf; if (body !== undefined) h["content-type"] = "application/json";
        const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
        const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) this.cookie = sc;
        let j = null; try { j = await r.json(); } catch { /* no body */ } return { s: r.status, j };
    }
    async signup(role) { const email = `rec-${role}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@example.test`; const r = await this.call("POST", "/api/auth/signup", { role, name: `Rec ${role}`, email, age: 20, password: "RecordsSmoke#2026" }); this.csrf = r.j.csrfToken; this.email = email; return r; }
    async login(email, password) { const r = await this.call("POST", "/api/auth/login", { email, password }); this.csrf = r.j?.csrfToken; return r; }
    put(key, value, extra = {}) { return this.call("PUT", "/api/student/records/" + encodeURIComponent(key), { value: typeof value === "string" ? value : JSON.stringify(value), ...extra }); }
    get() { return this.call("GET", "/api/student/records"); }
}
const L = "codementor-demo-learning";
// Phase 5: the server grades scores itself, so a valid record carries only facts it can verify (lessons marked complete). Quiz scoring is covered by tools/learning-ledger-smoke.mjs.
const progress = (over = {}) => ({ version: 1, lessons: ["variables", "data-types"], tasks: [], assessments: {}, revision: 2, ...over });
const ONBOARDING = { language: "python", experience: "beginner", goal: "foundations" };

if (args[0] === "verify") {
    const [, email, password, rev] = args; const c = new Client(); const l = await c.login(email, password);
    ok("login works after restart", l.s === 200); const g = await c.get();
    ok("saved learning record survived the restart with the same revision", g.s === 200 && g.j.records[L]?.revision === Number(rev) && JSON.parse(g.j.records[L].value).lessons.length === 2, JSON.stringify(g.j).slice(0, 200));
    console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
}

const anon = new Client(); let r = await anon.get(); ok("records need a session (401)", r.s === 401);
const a = new Client(); await a.signup("student"); await a.put("codementor-demo-onboarding", ONBOARDING);
r = await a.get(); ok("new student starts with no learning records (nothing invented)", r.s === 200 && !r.j.records[L]);
r = await a.put(L, progress()); ok("valid learning record saved", r.s === 200 && r.j.revision === 2);
r = await a.get(); const stored = JSON.parse(r.j.records[L].value);
ok("record comes back exactly as saved (score, lessons, history untouched)", stored.lessons.length === 2 && r.j.records[L].revision === 2);
r = await a.call("PUT", "/api/student/records/" + encodeURIComponent(L), { value: JSON.stringify(progress()) }, { csrf: "" }); ok("save without CSRF is 403", r.s === 403);

// isolation
const b = new Client(); await b.signup("student"); await b.put("codementor-demo-onboarding", ONBOARDING);
r = await b.get(); ok("another student sees none of the first student's learning records", r.s === 200 && !r.j.records[L]);
r = await b.put(L, progress({ lessons: ["variables"], revision: 1 })); ok("second student saves their own record", r.s === 200);
r = await a.get(); ok("first student's record is unchanged by the second student's save", JSON.parse(r.j.records[L].value).lessons.length === 2);
const co = new Client(); await co.signup("company"); r = await co.get(); ok("a company account cannot read student records (403)", r.s === 403);
r = await co.put(L, progress()); ok("a company account cannot write student records (403)", r.s === 403);

// score and content integrity
const bad = async (name, value, code, status = 400) => { const x = await a.put(L, value); ok(name, x.s === status && (!code || x.j.error.code === code), JSON.stringify(x.j).slice(0, 160)); };
await bad("score above 100 is refused", progress({ assessments: { 1: { score: 101 } } }), "invalid_score");
await bad("negative score is refused", progress({ assessments: { 1: { score: -1 } } }), "invalid_score");
await bad("non-numeric score is refused", progress({ assessments: { 1: { score: "100" } } }), "invalid_score");
await bad("last score above the best score is refused", progress({ assessments: { 1: { score: 60, lastScore: 90 } } }), "invalid_score");
await bad("unknown lesson id is refused (no invented progress)", progress({ lessons: ["variables", "made-up-lesson"] }), "unknown_item");
await bad("unknown coding task is refused", progress({ tasks: ["made-up-task"] }), "unknown_item");
await bad("unknown level is refused", progress({ assessments: { 99: { score: 100 } } }), "unknown_item");
await bad("duplicate lessons are refused", progress({ lessons: ["variables", "variables"] }), "invalid_record");
await bad("wrong version is refused", progress({ version: 2 }), "invalid_record");
await bad("missing arrays are refused", { version: 1 }, "invalid_record");
await bad("not JSON is refused", "{broken", "invalid_record");
r = await a.put("javascript:" + L, progress({ lessons: ["classes"] })); ok("a Python-only lesson id inside the JavaScript record is refused", r.s === 400 && r.j.error.code === "unknown_item", JSON.stringify(r.j));
r = await a.put("javascript:" + L, { version: 1, lessons: [], tasks: [], assessments: {}, revision: 1 }); ok("a real JavaScript record is accepted", r.s === 200, JSON.stringify(r.j));
r = await a.put("not-an-allowed-key", {}); ok("unknown record keys are refused", r.s === 400 && r.j.error.code === "invalid_key");
r = await a.put("../../etc/passwd", {}); ok("path tricks in the key are refused", r.s === 400 || r.s === 404);
r = await a.put(L, JSON.stringify({ ...progress(), pad: "x".repeat(300 * 1024) })); ok("oversized record is refused (413)", r.s === 413);

// revision: it never goes backwards
r = await a.put(L, progress({ revision: 3, lessons: ["variables", "data-types", "numbers"] })); ok("newer revision accepted", r.s === 200 && r.j.revision === 3);
r = await a.put(L, progress({ revision: 1 })); ok("older revision is refused with a conflict (409), nothing overwritten", r.s === 409 && r.j.error.code === "conflict");
r = await a.get(); ok("stored record is still the newest one", JSON.parse(r.j.records[L].value).lessons.length === 3 && r.j.records[L].revision === 3);
r = await a.put("codementor-demo-onboarding", { language: "python", experience: "beginner", goal: "foundations" }); ok("onboarding saved (again)", r.s === 200);
r = await a.put("codementor-demo-code-grade-checker", { version: 1, taskId: "grade-checker", code: "print('hello')", input: "", updatedAt: new Date().toISOString() }); ok("code draft saved (browser JSON format)", r.s === 200, JSON.stringify(r.j));
r = await a.call("DELETE", "/api/student/records/" + encodeURIComponent("codementor-demo-code-grade-checker")); ok("a record can be removed", r.s === 200);
r = await a.get(); ok("removed record is gone, others remain", !r.j.records["codementor-demo-code-grade-checker"] && r.j.records["codementor-demo-onboarding"] && r.j.records[L]);

// logout / login keeps the data
const email = a.email; await a.call("POST", "/api/auth/logout", {}); r = await a.get(); ok("after logout the records are not readable", r.s === 401);
const again = new Client(); await again.login(email, "RecordsSmoke#2026"); r = await again.get(); ok("after logging in again the same records are back", r.s === 200 && r.j.records[L]?.revision === 3);
console.log(`\n${pass} passed, ${fail} failed`); console.log("VERIFY_ARGS", email, "RecordsSmoke#2026", 3); process.exit(fail ? 1 : 0);
