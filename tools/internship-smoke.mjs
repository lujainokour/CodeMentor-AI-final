// Phase 9 (part) integration test: Virtual Internship records in SQL Server, per student, through /api/student/records.
// Usage: node tools/internship-smoke.mjs [base]   |   node tools/internship-smoke.mjs [base] verify <email>
const args = process.argv.slice(2);
const base = args[0] && args[0].startsWith("http") ? args.shift() : "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  -> " + String(x).slice(0, 300))); };
const PW = "InternshipSmoke#2026", KEY = "codementor-demo-virtual-internship";
class Client {
    cookie = ""; csrf = "";
    async call(method, path, body) { const h = { cookie: this.cookie, origin: base }; if (this.csrf) h["x-csrf-token"] = this.csrf; if (body !== undefined) h["content-type"] = "application/json"; const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) this.cookie = sc; let j = null; try { j = await r.json(); } catch { /* none */ } if (j?.csrfToken) this.csrf = j.csrfToken; return { s: r.status, j }; }
    async signup(role = "student") { this.email = `i9-${role}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.test`; await this.call("POST", "/api/auth/signup", { role, name: "Intern " + role, email: this.email, age: 21, password: PW }); return this; }
    async login(email) { this.email = email; return this.call("POST", "/api/auth/login", { email, password: PW }); }
    put(value) { return this.call("PUT", "/api/student/records/" + encodeURIComponent(KEY), { value: JSON.stringify(value) }); }
    async get() { const r = await this.call("GET", "/api/student/records"); return r.j?.records?.[KEY] ? JSON.parse(r.j.records[KEY].value) : null; }
}
const record = (c, over = {}) => ({ owner: c.email, projectId: "school-manager-csharp", createdAt: new Date().toISOString(), tasks: { plan: "Done", students: "In Progress", classes: "To Do", storage: "To Do", verify: "To Do" }, submission: null, showInPortfolio: false, updatedAt: new Date().toISOString(), ...over });
const store = (...records) => ({ version: 1, records });

if (args[0] === "verify") {
    const c = new Client(); ok("login after the restart", (await c.login(args[1])).s === 200);
    const v = await c.get(); ok("the internship survived the restart exactly as saved", v?.records?.[0]?.tasks?.plan === "Done" && v.records[0].submission?.url === "https://github.com/octocat/school-manager" && v.records[0].showInPortfolio === true, JSON.stringify(v));
    console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
}

const a = await new Client().signup(), b = await new Client().signup(), co = await new Client().signup("company");
let r = await new Client().call("GET", "/api/student/records"); ok("signed out: 401", r.s === 401);
r = await co.call("GET", "/api/student/records"); ok("a company account cannot use student records (403)", r.s === 403);
ok("a new student has no internship (nothing is invented)", (await a.get()) === null);
r = await a.put(store(record(a))); ok("a student saves their own internship (task states)", r.s === 200, JSON.stringify(r.j));
let v = await a.get(); ok("it comes back as saved: 5 task states, no submission, not in the portfolio", v.records[0].tasks.plan === "Done" && v.records[0].tasks.students === "In Progress" && v.records[0].submission === null && v.records[0].showInPortfolio === false, JSON.stringify(v));
r = await a.put(store(record(b))); ok("a student cannot write an internship that belongs to another account (403)", r.s === 403, JSON.stringify(r.j));
r = await a.put(store(record(a, { tasks: { plan: "Done", students: "Maybe", classes: "To Do", storage: "To Do", verify: "To Do" } }))); ok("an invalid task state is refused", r.s === 400, JSON.stringify(r.j));
r = await a.put(store(record(a, { projectId: "other-project" }))); ok("an unknown project is refused", r.s === 400, JSON.stringify(r.j));
r = await a.put(store(record(a, { showInPortfolio: true }))); ok("showing in the portfolio without a saved repository is refused", r.s === 400, JSON.stringify(r.j));
for (const bad of ["http://github.com/octocat/school-manager", "https://gitlab.com/octocat/school-manager", "https://github.com/octocat", "https://user:pw@github.com/octocat/school-manager", "https://github.com/octocat/school-manager?tab=readme", "https://github.com:8443/octocat/school-manager"]) {
    r = await a.put(store(record(a, { submission: { url: bad, notes: "My project", savedAt: new Date().toISOString() } }))); ok("a non-GitHub-repository link is refused: " + bad, r.s === 400, JSON.stringify(r.j));
}
r = await a.put(store(record(a, { submission: { url: "https://github.com/octocat/school-manager/", notes: "x".repeat(3001), savedAt: new Date().toISOString() } }))); ok("notes above 3000 characters are refused", r.s === 400);
r = await a.put(store(record(a, { submission: { url: "https://github.com/octocat/school-manager/", notes: "Console app with JSON storage.", savedAt: new Date().toISOString() }, showInPortfolio: true, tasks: { plan: "Done", students: "Done", classes: "Done", storage: "Done", verify: "In Progress" } }))); ok("a valid GitHub link and the portfolio choice are saved", r.s === 200, JSON.stringify(r.j));
v = await a.get(); ok("the link is normalised (no trailing slash) and the portfolio flag is kept", v.records[0].submission.url === "https://github.com/octocat/school-manager" && v.records[0].showInPortfolio === true && v.records[0].tasks.classes === "Done", JSON.stringify(v));
r = await a.put(store(record(a), record(a))); ok("two records for one student are refused", r.s === 400 || r.s === 403, JSON.stringify(r.j));
ok("another student sees none of it", (await b.get()) === null);
r = await b.put(store(record(b, { tasks: { plan: "In Progress", students: "To Do", classes: "To Do", storage: "To Do", verify: "To Do" } }))); ok("the second student saves their own, independent internship", r.s === 200);
v = await a.get(); ok("the first student's record is unchanged by the second student's save", v.records[0].tasks.plan === "Done");
const email = a.email; await a.call("POST", "/api/auth/logout", {}); const again = new Client(); await again.login(email); v = await again.get(); ok("after logging in again the same record is there", v?.records?.[0]?.submission?.url === "https://github.com/octocat/school-manager");
console.log("VERIFY_ARGS", email); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
