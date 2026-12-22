// Company portal with separate real accounts: two companies, two students, an admin-free flow. Usage: node tools/company-smoke.mjs [base]
import crypto from "node:crypto";
const args = process.argv.slice(2); const base = args[0] && args[0].startsWith("http") ? args.shift() : "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  -> " + String(x).slice(0, 300))); };
const PW = "CompanySmoke#2026";
class Client {
    cookie = ""; csrf = "";
    async call(m, p, b) { const h = { cookie: this.cookie, origin: base }; if (this.csrf) h["x-csrf-token"] = this.csrf; if (b !== undefined) h["content-type"] = "application/json"; const r = await fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) this.cookie = sc; let j = null; try { j = await r.json(); } catch { /* none */ } if (j?.csrfToken) this.csrf = j.csrfToken; return { s: r.status, j }; }
    async signup(role, name) { this.email = `c9-${role}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.test`; this.name = name; await this.call("POST", "/api/auth/signup", { role, name, email: this.email, age: 22, password: PW }); return this; }
    async state() { const r = await this.call("GET", "/api/company/state"); return r.s === 200 ? { s: 200, v: JSON.parse(r.j.value) } : r; }
    async push(fn) { const g = await this.state(); if (g.s !== 200) return g; const c = JSON.parse(JSON.stringify(g.v)); fn(c); const r = await this.call("PUT", "/api/company/state", { value: JSON.stringify(c) }); return { s: r.s, j: r.j, v: r.s === 200 ? JSON.parse(r.j.value) : null }; }
}
const id = p => `${p}-${crypto.randomUUID()}`, now = () => new Date().toISOString();
const A = await new Client().signup("company", "Acme Labs"), B = await new Client().signup("company", "Beta Works"), S1 = await new Client().signup("student", "Sara Student"), S2 = await new Client().signup("student", "Sam Student"), T = await new Client().signup("student", "Tutor Tom");
const opp = (over = {}) => ({ id: id("opp"), title: "Python Backend Intern", type: "Virtual Internship", department: "Engineering", location: "Remote", duration: "3 Months", stipend: "$300 / month", status: "Active", applicantsCount: 0, skillsRequired: ["Python", "SQL"], description: "Build small REST services with weekly review.", postedAt: now(), ...over });
let r = await new Client().state(); ok("signed out: 401", r.s === 401);
r = await A.push(s => { s.opportunities.unshift(opp({ sample: true })); }); ok("sample records are never stored", r.s === 400 && r.j.error.code === "sample_not_stored", JSON.stringify(r.j));
r = await A.push(s => s.opportunities.unshift(opp())); ok("an opportunity needs the company profile first (409)", r.s === 409, JSON.stringify(r.j));
r = await A.push(s => { s.profile.industry = "Software"; s.profile.about = "We build developer tools."; s.profile.techStack = ["Python", "SQL"]; s.profile.website = "https://acme.example.com"; }); ok("the company saves its profile", r.s === 200 && r.v.profile.name === "Acme Labs" && r.v.profile.industry === "Software" && r.v.profile.email === A.email, JSON.stringify(r.j));
r = await A.push(s => { s.profile.name = "  "; }); ok("a blank company name is refused", r.s === 400, JSON.stringify(r.j));
const o1 = opp({ title: "Python Backend Intern" }), o2 = opp({ title: "SQL Schema Refactoring", type: "Freelance Project" });
r = await A.push(s => { s.opportunities.unshift(o1); s.opportunities.unshift(o2); }); ok("the company posts two opportunities", r.s === 200 && r.v.opportunities.length === 2, JSON.stringify(r.j));
r = await A.push(s => s.opportunities.unshift(opp({ title: "", description: "" }))); ok("an opportunity needs a title and description", r.s === 400, JSON.stringify(r.j));
r = await B.push(s => { s.profile.industry = "Hardware"; }); r = await B.state(); ok("another company sees none of the first company's data", r.v.opportunities.length === 0 && r.v.applications.length === 0);
r = await S1.state(); ok("a student sees the open opportunities with the company name", r.s === 200 && r.v.opportunities.some(o => o.id === o1.id && o.companyName === "Acme Labs") && r.v.opportunities.some(o => o.id === o2.id));
r = await S1.push(s => { s.opportunities.find(o => o.id === o1.id).title = "Hacked"; s.profile.name = "Hacked"; }); r = await A.state(); ok("a student's edits to opportunities/profile are ignored (never applied)", r.v.opportunities.find(o => o.id === o1.id).title === "Python Backend Intern" && r.v.profile.name === "Acme Labs");
r = await B.push(s => { s.opportunities.push({ ...o1, id: o1.id, title: "Stolen" }); }); r = await A.state(); ok("another company cannot take over an opportunity", r.v.opportunities.find(o => o.id === o1.id).title === "Python Backend Intern");
// applications
const app = (c, o, over = {}) => ({ id: id("app"), opportunityId: o.id, opportunityTitle: o.title, opportunityDescription: o.description, companyEmail: "x", companyName: "x", studentEmail: c.email, studentName: c.name, studentInitials: "SS", major: "Local student account", university: "Not shared", gpa: "Not shared", coverNote: "I completed the Python levels and want backend practice.", status: "Under Review", appliedAt: now(), linkedStudent: true, training: { tasks: { plan: "To Do", build: "To Do", test: "To Do", deliver: "To Do" }, submission: null, review: null }, ...over });
r = await S1.push(s => s.applications.push(app(S1, o1, { coverNote: "" }))); ok("an application needs a cover note", r.s === 400, JSON.stringify(r.j));
r = await S1.push(s => s.applications.push(app(S2, o1))); ok("a student cannot apply as someone else (403)", r.s === 403, JSON.stringify(r.j));
r = await S1.push(s => s.applications.push(app(S1, o1, { status: "Accepted" }))); ok("an application cannot start as Accepted (403)", r.s === 403, JSON.stringify(r.j));
const a1 = app(S1, o1); r = await S1.push(s => s.applications.push(a1)); ok("a student applies: Under Review", r.s === 200 && r.v.applications.some(a => a.id === a1.id && a.status === "Under Review"), JSON.stringify(r.j));
r = await S1.push(s => s.applications.push(app(S1, o1))); ok("applying twice to the same opportunity is refused (409)", r.s === 409, JSON.stringify(r.j));
r = await S2.push(s => s.applications.push(app(S2, o1))); ok("a second student applies to the same opportunity", r.s === 200, JSON.stringify(r.j));
r = await S2.state(); ok("a student never sees another student's application", !r.v.applications.some(a => a.studentEmail === S1.email));
r = await A.state(); ok("the company sees both applicants (and the count)", r.v.applications.length === 2 && r.v.opportunities.find(o => o.id === o1.id).applicantsCount === 2, JSON.stringify(r.v.opportunities.map(o => o.applicantsCount)));
r = await B.state(); ok("another company sees no applications to it", r.v.applications.length === 0);
r = await S1.push(s => { s.applications.find(a => a.id === a1.id).status = "Accepted"; }); ok("a student cannot decide on their own application (403)", r.s === 403, JSON.stringify(r.j));
r = await B.push(s => { s.applications.push({ ...a1 }); s.applications[0].status = "Accepted"; }); ok("another company cannot decide on it", r.s === 403 || r.s === 200 && false, JSON.stringify(r.j));
r = await A.push(s => { s.applications.find(a => a.id === a1.id).status = "Declined"; s.applications.find(a => a.id === a1.id).status = "Interview Scheduled"; s.applications.find(a => a.id === a1.id).meetingLink = "http://insecure.example"; }); ok("an interview link must be HTTPS", r.s === 400, JSON.stringify(r.j));
r = await A.push(s => { const a = s.applications.find(x => x.id === a1.id); a.status = "Interview Scheduled"; a.interviewDate = "2026-12-01 at 02:00 PM"; a.meetingLink = "https://meet.example.com/i1"; }); ok("the company schedules an interview: Under Review -> Interview Scheduled", r.s === 200 && r.v.applications.find(a => a.id === a1.id).status === "Interview Scheduled", JSON.stringify(r.j));
r = await S1.state(); ok("the student sees the interview details of their own application", r.v.applications.find(a => a.id === a1.id).meetingLink === "https://meet.example.com/i1");
r = await A.push(s => { s.applications.find(x => x.id === a1.id).status = "Under Review"; }); ok("Interview Scheduled -> Under Review is not allowed (409)", r.s === 409, JSON.stringify(r.j));
r = await S1.push(s => { s.applications.find(x => x.id === a1.id).training.tasks.plan = "Done"; }); ok("training is closed until the company accepts (409)", r.s === 409, JSON.stringify(r.j));
r = await A.push(s => { s.applications.find(x => x.id === a1.id).status = "Accepted"; }); ok("the company accepts: Interview Scheduled -> Accepted", r.s === 200 && r.v.applications.find(a => a.id === a1.id).status === "Accepted", JSON.stringify(r.j));
r = await A.push(s => { s.applications.find(x => x.id === a1.id).status = "Declined"; }); ok("Accepted is final (409)", r.s === 409, JSON.stringify(r.j));
r = await A.push(s => { s.applications.find(x => x.id === a1.id).training.tasks.plan = "Done"; }); ok("the company cannot work on the student's training board (403)", r.s === 403, JSON.stringify(r.j));
// training
const done = { plan: "Done", build: "Done", test: "Done", deliver: "Done" };
r = await S1.push(s => { s.applications.find(x => x.id === a1.id).training.tasks = { plan: "Done", build: "Maybe", test: "To Do", deliver: "To Do" }; }); ok("an invalid task state is refused", r.s === 400, JSON.stringify(r.j));
r = await S1.push(s => { const t = s.applications.find(x => x.id === a1.id).training; t.tasks = { plan: "Done", build: "Done", test: "In Progress", deliver: "To Do" }; }); ok("the student updates the training board", r.s === 200, JSON.stringify(r.j));
r = await S1.push(s => { const t = s.applications.find(x => x.id === a1.id).training; t.tasks = done; t.submission = { url: "https://example.com/not-github", notes: "x", submittedAt: now() }; }); ok("a submission needs a GitHub repository", r.s === 400, JSON.stringify(r.j));
r = await S1.push(s => { const t = s.applications.find(x => x.id === a1.id).training; t.tasks = { ...done, deliver: "In Progress" }; t.submission = { url: "https://github.com/octocat/hello-world", notes: "x", submittedAt: now() }; }); ok("a submission needs the whole board Done", r.s === 400, JSON.stringify(r.j));
r = await A.push(s => { s.applications.find(x => x.id === a1.id).training.review = { status: "Completed", reviewedAt: now() }; }); ok("the company cannot review before a submission exists (409)", r.s === 409, JSON.stringify(r.j));
r = await S1.push(s => { const t = s.applications.find(x => x.id === a1.id).training; t.tasks = done; t.submission = { url: "https://github.com/octocat/hello-world/", notes: "Console app, tests included.", submittedAt: now() }; }); ok("the student submits the project (GitHub link)", r.s === 200 && r.v.applications.find(a => a.id === a1.id).training.submission.url === "https://github.com/octocat/hello-world", JSON.stringify(r.j));
r = await A.push(s => { s.applications.find(x => x.id === a1.id).training.review = { status: "Changes requested", reviewedAt: now() }; }); ok("the company requests changes", r.s === 200 && r.v.applications.find(a => a.id === a1.id).training.review.status === "Changes requested", JSON.stringify(r.j));
r = await S1.push(s => { const t = s.applications.find(x => x.id === a1.id).training; t.submission = { url: "https://github.com/octocat/hello-world", notes: "Fixed the issues.", submittedAt: now() }; }); ok("a resubmission clears the earlier review", r.s === 200 && r.v.applications.find(a => a.id === a1.id).training.review === null, JSON.stringify(r.j));
r = await A.push(s => { s.applications.find(x => x.id === a1.id).training.review = { status: "Completed", reviewedAt: now() }; }); ok("the company completes the review", r.s === 200 && r.v.applications.find(a => a.id === a1.id).training.review.status === "Completed", JSON.stringify(r.j));
r = await S1.push(s => { s.applications.find(x => x.id === a1.id).training.tasks = { ...done, plan: "To Do" }; }); ok("a completed review makes the training read-only (409)", r.s === 409, JSON.stringify(r.j));
// messages
const thread = (c, texts) => ({ id: id("msg"), studentEmail: c.email, studentName: c.name, studentInitials: "SS", lastUpdated: now(), thread: texts.map(t => ({ sender: "company", text: t, time: now() })) });
r = await A.push(s => s.messages.unshift(thread(T, ["Hello"]))); ok("a company cannot message a student who did not apply (403)", r.s === 403, JSON.stringify(r.j));
const th = thread(S1, ["Thank you for applying. When can you interview?"]); r = await A.push(s => s.messages.unshift(th)); ok("the company messages an applicant", r.s === 200 && r.v.messages.some(m => m.id === th.id), JSON.stringify(r.j));
r = await S1.push(s => { s.messages.find(m => m.id === th.id).thread.push({ sender: "student", text: "Next Tuesday works for me.", time: now() }); }); ok("the student replies in their own thread", r.s === 200 && r.v.messages.find(m => m.id === th.id).thread.length === 2, JSON.stringify(r.j));
r = await S1.push(s => { s.messages.find(m => m.id === th.id).thread.push({ sender: "company", text: "Fake company message", time: now() }); }); ok("a student cannot write as the company", r.s === 400, JSON.stringify(r.j));
r = await S2.state(); ok("another student does not see the thread", r.v.messages.length === 0);
r = await B.state(); ok("another company does not see the thread", r.v.messages.length === 0);
r = await S2.push(s => { s.messages.push({ id: id("msg"), studentEmail: S2.email, studentName: "Sam", studentInitials: "S", lastUpdated: now(), thread: [{ sender: "student", text: "Hello?", time: now() }] }); }); ok("a student cannot start a conversation (409)", r.s === 409, JSON.stringify(r.j));
// lifecycle
r = await A.push(s => { s.opportunities.find(o => o.id === o2.id).status = "Paused"; }); r = await S2.state(); ok("a paused opportunity disappears for students", !r.v.opportunities.some(o => o.id === o2.id));
r = await S2.push(s => s.applications.push(app(S2, o2))); ok("applying to a paused opportunity is refused (409)", r.s === 409, JSON.stringify(r.j));
r = await A.push(s => { s.opportunities = s.opportunities.filter(o => o.id !== o1.id); }); r = await S1.state(); ok("deleting an opportunity keeps the applications (history)", r.v.applications.some(a => a.id === a1.id && a.opportunityTitle === "Python Backend Intern"));
// suspension (set by an administrator in the database: there is no company-side way)
const { spawnSync } = await import("node:child_process"); const sus = spawnSync("sqlcmd", ["-S", process.env.SMOKE_SQL_SERVER || ".", "-d", process.env.SMOKE_SQL_DB || "CodeMentorAI_Mvc_Dev", "-b", "-Q", `UPDATE dbo.CompanyProfiles SET Verification='Suspended', VerificationNotes='Under review' WHERE UserId=(SELECT UserId FROM dbo.Users WHERE Email='${B.email}')`], { encoding: "utf8" });
ok("(test fixture) the second company is suspended in the dev database", sus.status === 0, sus.stderr);
r = await B.push(s => s.opportunities.unshift(opp())); ok("a suspended company cannot post (403)", r.s === 403, JSON.stringify(r.j));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
