// Phase 8 integration test: Student -> Admin -> Student Tutor -> learner, with SEPARATE real authenticated accounts.
// Needs the app running (dev database). Creates one disposable admin through the real command-line tool.
// Usage: node tools/mentoring-smoke.mjs [base]   |   node tools/mentoring-smoke.mjs [base] verify <learnerEmail> <mentorEmail>
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
const args = process.argv.slice(2);
const base = args[0] && args[0].startsWith("http") ? args.shift() : "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  -> " + String(x).slice(0, 300))); };
const PW = "MentoringSmoke#2026x";
const project = decodeURIComponent(new URL("../src/CodeMentorAI.Mvc", import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, "$1");
const sql = q => spawnSync("sqlcmd", ["-S", process.env.SMOKE_SQL_SERVER || ".", "-d", process.env.SMOKE_SQL_DB || "CodeMentorAI_Mvc_Dev", "-b", "-Q", q], { encoding: "utf8" });
class Client {
    cookie = ""; csrf = "";
    async call(method, path, body) {
        const h = { cookie: this.cookie, origin: base }; if (this.csrf) h["x-csrf-token"] = this.csrf; if (body !== undefined) h["content-type"] = "application/json";
        const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
        const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) this.cookie = sc;
        let j = null; try { j = await r.json(); } catch { /* none */ } if (j?.csrfToken) this.csrf = j.csrfToken; return { s: r.status, j };
    }
    async signup(role, name) { this.email = `m8-${role}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.test`; this.name = name; await this.call("POST", "/api/auth/signup", { role, name, email: this.email, age: 22, password: PW }); return this; }
    async login(email, role) { this.email = email; return this.call("POST", "/api/auth/login", { email, password: PW, role }); }
    async state() { const r = await this.call("GET", "/api/mentoring/state"); return r.s === 200 ? { s: 200, v: JSON.parse(r.j.value) } : r; }
    async push(mutate) { const g = await this.state(); if (g.s !== 200) return g; const copy = JSON.parse(JSON.stringify(g.v)); mutate(copy); const r = await this.call("PUT", "/api/mentoring/state", { value: JSON.stringify(copy) }); return { s: r.s, j: r.j, v: r.s === 200 ? JSON.parse(r.j.value) : null, sent: copy }; }
}
const myApp_ = (v, c) => v.applications.find(a => a.owner === c.email), mySess = (v, c) => v.sessions.find(x => x.owner === c.email);
import vm from "node:vm"; import fs from "node:fs";
const storeSource = fs.readFileSync(new URL("../src/CodeMentorAI.Mvc/wwwroot/js/peer-mentoring-store.js", import.meta.url), "utf8");
/** Loads the real js/peer-mentoring-store.js with the given store JSON and calls publicSessions()/mine() (or adminSnapshot()): throws if the browser code rejects the data. */
function browserAccepts(view, client, isAdmin = false) {
    const mem = new Map([["codementor-peer-mentoring-v1", JSON.stringify(view)]]); const session = new Map();
    if (isAdmin) session.set("codementor-admin-session", JSON.stringify({ role: "admin", isDemo: true, signedInAt: Date.now() }));
    const win = { cmStorage: { getItem: k => (k === "codementor-demo-session" ? JSON.stringify({ role: "student", isDemo: true, name: client.name, email: client.email }) : null) }, languageCatalog: { names: ["Python", "JavaScript"] }, platformStore: { assertAccess() {} }, dispatchEvent() {}, addEventListener() {} };
    win.window = win; const ctx = { window: win, localStorage: { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) }, sessionStorage: { getItem: k => (session.has(k) ? session.get(k) : null), setItem: () => {}, removeItem: () => {} }, navigator: { locks: { request: (n, f) => f() } }, crypto, CustomEvent: class {}, XMLHttpRequest: class { open() { throw new Error("no network"); } }, console, Date, JSON, Math, Number, String, Object, Array, Set, Map, URL, Error, Promise };
    vm.createContext(ctx); vm.runInContext(storeSource, ctx);
    const api = win.peerMentoringStore; if (isAdmin) { api.adminSnapshot(); return true; } api.publicSessions(); api.mine(); return true;
}
const id = p => `${p}-${crypto.randomUUID()}`, iso = (ms) => new Date(Date.now() + ms).toISOString();
const app = (c, over = {}) => ({ id: id("mentor"), owner: c.email, name: c.name, language: "Python", bio: "I enjoy explaining Python basics with small worked examples and guided practice for beginners.", experience: "I helped classmates with loops and functions during two semesters and wrote practice sheets.", topics: "Python loops and functions", outline: "Explain one idea, trace an example together, then let the learner try an independent exercise.", portfolio: "https://example.com/my-portfolio", status: "Pending", revision: 1, createdAt: iso(0), updatedAt: iso(0), feedback: "", ...over });
const sess = (c, over = {}) => ({ id: id("peer"), owner: c.email, mentorName: c.name, title: "Python functions step by step", language: "Python", description: "We trace function calls together, then write a small function from a short problem statement.", outcome: "Explain what a function returns.", requirements: "Variables and print().", level: "Beginner", duration: 30, price: 5, currency: "JOD", slots: [], status: "Draft", revision: 1, createdAt: iso(0), updatedAt: iso(0), ...over });
const booking = (learner, session, slot, over = {}) => ({ id: id("peer-booking"), revision: 1, sessionId: session.id, slotId: slot.id, student: learner.email, studentName: learner.name, mentor: session.owner, mentorName: session.mentorName, title: session.title, startAt: slot.startAt, duration: session.duration, price: session.price, currency: "JOD", notes: "I need help understanding return values in functions.", status: "Requested", meetingUrl: "", reason: "", createdAt: iso(0), updatedAt: iso(0), ...over });

if (args[0] === "verify") {
    const [, learnerEmail, mentorEmail] = args; const l = new Client(), m = new Client();
    ok("learner and mentor can sign in after the restart", (await l.login(learnerEmail, "student")).s === 200 && (await m.login(mentorEmail, "student")).s === 200);
    const a = await m.state(), b = await l.state();
    ok("the mentor's application, session and booking survived the restart", a.v.applications.some(x => x.owner === mentorEmail && x.status === "Approved") && a.v.sessions.some(x => x.owner === mentorEmail) && a.v.bookings.some(x => x.status === "Completed"), JSON.stringify(a.v).slice(0, 200));
    ok("the learner's completed booking and review survived the restart", b.v.bookings.some(x => x.student === learnerEmail && x.status === "Completed") && b.v.reviews.some(x => x.owner === learnerEmail && x.rating === 5));
    console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
}

// ---------- accounts ----------
const mentor = await new Client().signup("student", "Mona Mentor"), learner = await new Client().signup("student", "Layla Learner"), other = await new Client().signup("student", "Omar Other");
const company = await new Client().signup("company", "Acme Company");
const adminEmail = `m8-admin-${Date.now()}@example.test`;
let cli = spawnSync("dotnet", ["run", "--no-build", "--project", project, "--", "--create-admin", "--allow-additional", "--email", adminEmail, "--name", "Ada Admin"], { env: { ...process.env, ASPNETCORE_ENVIRONMENT: "Development", CM_ADMIN_PASSWORD: PW }, encoding: "utf8" });
ok("a real admin account exists (created with the command-line tool)", cli.status === 0, cli.stdout + cli.stderr);
const admin = new Client(); ok("admin signs in", (await admin.login(adminEmail, "admin")).s === 200);

// ---------- access ----------
let r = await company.state(); ok("a company account cannot use the mentoring API (403)", r.s === 403, JSON.stringify(r));
r = await new Client().state(); ok("signed out: 401", r.s === 401);
r = await mentor.state(); ok("a new student starts with an empty store (no sample data from the server)", r.s === 200 && !myApp_(r.v, mentor) && !mySess(r.v, mentor) && !r.v.bookings.some(b => b.student === mentor.email || b.mentor === mentor.email) && JSON.stringify(r.v).indexOf('"sample"') < 0);

// ---------- tutor application ----------
r = await other.push(s => s.applications.push(app(other, { status: "Approved" }))); ok("a student cannot create an application that is already Approved", r.s === 400, JSON.stringify(r.j));
r = await other.push(s => s.applications.push(app(mentor))); ok("a student cannot create an application for another account", r.s === 403, JSON.stringify(r.j));
r = await mentor.push(s => s.applications.push(app(mentor, { bio: "too short" }))); ok("an incomplete application is refused", r.s === 400, JSON.stringify(r.j));
r = await mentor.push(s => s.applications.push(app(mentor, { portfolio: "http://insecure.example" }))); ok("a non-HTTPS portfolio link is refused", r.s === 400, JSON.stringify(r.j));
r = await mentor.push(s => s.applications.push(app(mentor, { sample: true }))); ok("sample records are never stored on the server", r.s === 400 && r.j.error.code === "sample_not_stored", JSON.stringify(r.j));
r = await mentor.push(s => s.applications.push(app(mentor))); ok("the student submits a Pending tutor application", r.s === 200 && myApp_(r.v, mentor)?.status === "Pending", JSON.stringify(r.j));
const myApp = myApp_(r.v, mentor);
r = await mentor.push(s => { const a = s.applications.find(x => x.id === myApp.id); a.status = "Approved"; a.revision++; a.feedback = "I approve myself, thank you."; }); ok("a student cannot approve their own application", r.s === 403, JSON.stringify(r.j));
r = await learner.state(); ok("another student does not see the pending application", !r.v.applications.some(a => a.id === myApp.id));
r = await admin.state(); ok("the admin sees the pending application with the full text", r.v.applications.some(a => a.id === myApp.id && a.bio.startsWith("I enjoy explaining") && a.owner === mentor.email));
r = await admin.push(s => { const a = s.applications.find(x => x.id === myApp.id); a.status = "Approved"; a.revision += 2; a.feedback = "Looks good, approved."; }); ok("a stale revision is refused (409)", r.s === 409, JSON.stringify(r.j));
r = await admin.push(s => { const a = s.applications.find(x => x.id === myApp.id); a.status = "Approved"; a.revision++; a.feedback = "short"; }); ok("a decision needs a review note of 10+ characters", r.s === 400, JSON.stringify(r.j));
r = await admin.push(s => { const a = s.applications.find(x => x.id === myApp.id); a.status = "Changes requested"; a.revision++; a.feedback = "Please add a concrete example to the lesson plan."; }); ok("admin: Pending -> Changes requested", r.s === 200 && r.v.applications.find(a => a.id === myApp.id).status === "Changes requested", JSON.stringify(r.j));
r = await mentor.push(s => { const a = s.applications.find(x => x.id === myApp.id); a.status = "Pending"; a.revision++; a.outline = "Explain one idea, trace an example together with a concrete worked case, then let the learner try."; a.feedback = ""; }); ok("the student resubmits after Changes requested -> Pending", r.s === 200 && r.v.applications.find(a => a.id === myApp.id).status === "Pending", JSON.stringify(r.j));
r = await admin.push(s => { const a = s.applications.find(x => x.id === myApp.id); a.status = "Rejected"; a.revision++; a.feedback = "Not suitable at this time, try again later."; }); ok("admin: Pending -> Rejected", r.s === 200, JSON.stringify(r.j));
r = await admin.push(s => { const a = s.applications.find(x => x.id === myApp.id); a.status = "Approved"; a.revision++; a.feedback = "Reviewed again and approved."; }); ok("admin: Rejected -> Approved is not a valid transition (409)", r.s === 409, JSON.stringify(r.j));
r = await mentor.push(s => { const a = s.applications.find(x => x.id === myApp.id); a.status = "Pending"; a.revision++; a.feedback = ""; }); ok("the student resubmits after Rejected -> Pending", r.s === 200, JSON.stringify(r.j));
r = await admin.push(s => { const a = s.applications.find(x => x.id === myApp.id); a.status = "Approved"; a.revision++; a.feedback = "Approved for Python beginner sessions."; }); ok("admin: Pending -> Approved", r.s === 200 && r.v.applications.find(a => a.id === myApp.id).status === "Approved", JSON.stringify(r.j));

// ---------- Student Tutor creates and publishes a session ----------
r = await learner.push(s => s.sessions.push(sess(learner))); ok("a student without an approved application cannot create a session", r.s === 403, JSON.stringify(r.j));
r = await mentor.push(s => s.sessions.push(sess(mentor, { language: "JavaScript" }))); ok("a session must use the approved language", r.s === 400, JSON.stringify(r.j));
r = await mentor.push(s => s.sessions.push(sess(mentor, { price: 900 }))); ok("a price above 250 JOD is refused", r.s === 400, JSON.stringify(r.j));
r = await mentor.push(s => s.sessions.push(sess(mentor))); ok("the approved tutor creates a Draft session", r.s === 200 && mySess(r.v, mentor)?.status === "Draft", JSON.stringify(r.j));
let session = mySess(r.v, mentor);
r = await mentor.push(s => { const x = s.sessions.find(y => y.id === session.id); x.status = "Published"; x.revision++; }); ok("publishing without a future appointment is refused", r.s === 409, JSON.stringify(r.j));
const slot1 = { id: id("slot"), startAt: iso(2 * 3600e3) }, slot2 = { id: id("slot"), startAt: iso(4 * 3600e3) };
r = await mentor.push(s => { const x = s.sessions.find(y => y.id === session.id); x.slots.push({ id: id("slot"), startAt: iso(5 * 60e3) }); x.revision++; }); ok("an appointment less than 15 minutes ahead is refused", r.s === 400, JSON.stringify(r.j));
r = await mentor.push(s => { const x = s.sessions.find(y => y.id === session.id); x.slots.push(slot1, slot2); x.revision++; }); ok("two future appointments are added", r.s === 200 && r.v.sessions.find(y => y.id === session.id).slots.length === 2, JSON.stringify(r.j));
r = await mentor.push(s => { const x = s.sessions.find(y => y.id === session.id); x.slots.push({ id: id("slot"), startAt: iso(2 * 3600e3 + 10 * 60e3) }); x.revision++; }); ok("an overlapping appointment is refused", r.s === 409, JSON.stringify(r.j));
r = await learner.state(); ok("an unpublished session is invisible to other students", !r.v.sessions.some(x => x.id === session.id));
r = await mentor.push(s => { const x = s.sessions.find(y => y.id === session.id); x.status = "Published"; x.revision++; }); ok("the tutor publishes the session", r.s === 200 && r.v.sessions.find(y => y.id === session.id).status === "Published", JSON.stringify(r.j));
r = await mentor.push(s => { const x = s.sessions.find(y => y.id === session.id); x.title = "A changed title while published"; x.revision++; }); ok("a published session cannot be edited (pause it first)", r.s === 409, JSON.stringify(r.j));
r = await learner.push(s => { const x = s.sessions.find(y => y.id === session.id); x.price = 0; x.revision++; }); ok("another student cannot change the tutor's session", r.s === 403, JSON.stringify(r.j));
session = mySess((await mentor.state()).v, mentor);

// ---------- learner books ----------
r = await learner.state(); ok("the learner sees the published session; the tutor's application is redacted", r.v.sessions.some(x => x.id === session.id) && myApp_(r.v, mentor)?.portfolio === "https://hidden.invalid/" && !JSON.stringify(r.v).includes("helped classmates"));
const sl1 = session.slots.find(x => x.id === slot1.id);
r = await mentor.push(s => s.bookings.push(booking(mentor, session, sl1))); ok("a tutor cannot book their own session", r.s === 400 || r.s === 403, JSON.stringify(r.j));
r = await learner.push(s => s.bookings.push(booking(learner, session, sl1, { price: 0 }))); ok("a booking with a tampered price is refused", r.s === 400, JSON.stringify(r.j));
r = await learner.push(s => s.bookings.push(booking(learner, session, sl1, { notes: "short" }))); ok("a booking needs real notes (15+ characters)", r.s === 400, JSON.stringify(r.j));
r = await learner.push(s => s.bookings.push(booking(learner, session, sl1))); ok("the learner books an appointment: Requested", r.s === 200 && r.v.bookings.some(b => b.sessionId === session.id && b.slotId === slot1.id && b.status === "Requested"), JSON.stringify(r.j));
const bk = r.v.bookings.find(b => b.sessionId === session.id && b.slotId === slot1.id);
r = await other.push(s => s.bookings.push(booking(other, session, sl1))); ok("a second learner cannot take the same appointment (409)", r.s === 409, JSON.stringify(r.j));
r = await other.state(); ok("other students see the taken appointment but not the learner's name, email or notes", r.v.bookings.filter(b => b.id === bk.id).length === 1 && r.v.bookings.find(b => b.id === bk.id).student.endsWith("@hidden.invalid") && !JSON.stringify(r.v).includes(learner.email) && !JSON.stringify(r.v).includes("return values"));
r = await other.push(s => { const b = s.bookings.find(x => x.id === bk.id); b.status = "Cancelled"; b.revision++; b.reason = "Cancelled by someone else"; }); ok("another student cannot touch the booking (403)", r.s === 403, JSON.stringify(r.j));
r = await learner.push(s => { const b = s.bookings.find(x => x.id === bk.id); b.status = "Confirmed"; b.revision++; b.meetingUrl = "https://meet.example.com/abc"; }); ok("the learner cannot confirm their own booking (403)", r.s === 403, JSON.stringify(r.j));
r = await mentor.push(s => { const b = s.bookings.find(x => x.id === bk.id); b.status = "Confirmed"; b.revision++; b.meetingUrl = "http://insecure.example/x"; }); ok("confirming needs an HTTPS meeting link", r.s === 400, JSON.stringify(r.j));
r = await mentor.push(s => { const b = s.bookings.find(x => x.id === bk.id); b.status = "Confirmed"; b.revision++; b.meetingUrl = "https://meet.example.com/abc"; }); ok("the tutor confirms: Requested -> Confirmed", r.s === 200 && r.v.bookings.find(x => x.id === bk.id).status === "Confirmed", JSON.stringify(r.j));
r = await learner.state(); ok("the learner sees the meeting link of their own confirmed booking", r.v.bookings.find(x => x.id === bk.id).meetingUrl === "https://meet.example.com/abc");
r = await mentor.push(s => { const b = s.bookings.find(x => x.id === bk.id); b.status = "Declined"; b.revision++; b.reason = "Sorry, no time"; }); ok("a Confirmed booking cannot be Declined by the tutor (cancel instead)", r.s === 403, JSON.stringify(r.j));
r = await mentor.push(s => { const b = s.bookings.find(x => x.id === bk.id); b.status = "Completed"; b.revision++; }); ok("a booking cannot be completed before its scheduled end", r.s === 409, JSON.stringify(r.j));

// ---------- admin controls ----------
r = await admin.state(); ok("the admin sees the whole workflow (application, session, booking with the real names)", r.v.applications.some(a => a.id === myApp.id) && r.v.bookings.some(b => b.id === bk.id && b.student === learner.email && b.notes.includes("return values")));
r = await admin.push(s => { const x = s.sessions.find(y => y.id === session.id); x.status = "Draft"; x.adminHold = "Under review by the learning team"; x.revision++; }); ok("admin pauses a published session with a reason", r.s === 200 && r.v.sessions.find(x => x.id === session.id).adminHold, JSON.stringify(r.j));
r = await mentor.push(s => { const x = s.sessions.find(y => y.id === session.id); x.status = "Published"; x.revision++; }); ok("the tutor cannot publish a session under an admin hold", r.s === 403, JSON.stringify(r.j));
r = await learner.state(); ok("a paused session is no longer offered as Published to learners", !r.v.sessions.some(x => x.id === session.id && x.status === "Published"));
r = await admin.push(s => { const x = s.sessions.find(y => y.id === session.id); x.adminHold = ""; x.revision++; }); ok("admin releases the hold", r.s === 200 && !r.v.sessions.find(x => x.id === session.id).adminHold, JSON.stringify(r.j));
r = await mentor.push(s => { const x = s.sessions.find(y => y.id === session.id); x.status = "Published"; x.revision++; }); ok("the tutor publishes again", r.s === 200, JSON.stringify(r.j));
r = await admin.push(s => { const b = s.bookings.find(x => x.id === bk.id); b.status = "Cancelled"; b.revision++; b.reason = "Administrator: duplicate request"; b.meetingUrl = ""; }); ok("admin cancels an active booking with a reason", r.s === 200 && r.v.bookings.find(x => x.id === bk.id).status === "Cancelled", JSON.stringify(r.j));
r = await admin.push(s => s.sessions.push(sess(admin, { owner: admin.email }))); ok("an admin does not create tutor sessions", r.s === 403, JSON.stringify(r.j));

// ---------- completion and review (the appointment is moved into the past with a database fixture) ----------
const sl2 = session.slots.find(x => x.id === slot2.id);
r = await learner.push(s => s.bookings.push(booking(learner, session, sl2))); ok("the learner books the second appointment", r.s === 200, JSON.stringify(r.j));
const bk2 = r.v.bookings.find(x => x.startAt === sl2.startAt && x.status === "Requested");
r = await mentor.push(s => { const b = s.bookings.find(x => x.id === bk2.id); b.status = "Confirmed"; b.revision++; b.meetingUrl = "https://meet.example.com/second"; }); ok("the tutor confirms the second booking", r.s === 200, JSON.stringify(r.j));
const fixture = sql(`UPDATE dbo.MentorBookings SET StartAtUtc = DATEADD(HOUR, -6, StartAtUtc) WHERE ClientId = '${bk2.id}'; UPDATE dbo.MentorSlots SET StartAtUtc = DATEADD(HOUR, -6, StartAtUtc) WHERE ClientId = '${bk2.slotId}'`);
ok("(test fixture) the second appointment is moved 6 hours into the past in the dev database", fixture.status === 0, fixture.stdout + fixture.stderr);
r = await learner.state(); const pastBooking = r.v.bookings.find(x => x.id === bk2.id);
r = await learner.push(s => { const b = s.bookings.find(x => x.id === bk2.id); b.status = "Completed"; b.revision++; }); ok("after the scheduled end the learner (a party of the booking) can complete it", r.s === 200 && r.v.bookings.find(x => x.id === bk2.id).status === "Completed", JSON.stringify(r.j));
r = await mentor.push(s => s.reviews.push({ id: id("review"), revision: 1, bookingId: bk2.id, owner: mentor.email, rating: 5, comment: "Great learner", createdAt: iso(0) })); ok("the tutor cannot review their own session", r.s === 403, JSON.stringify(r.j));
r = await learner.push(s => s.reviews.push({ id: id("review"), revision: 1, bookingId: bk2.id, owner: learner.email, rating: 9, comment: "x", createdAt: iso(0) })); ok("a rating outside 1-5 is refused", r.s === 400, JSON.stringify(r.j));
r = await learner.push(s => s.reviews.push({ id: id("review"), revision: 1, bookingId: bk2.id, owner: learner.email, rating: 5, comment: "Clear explanation and a good practice exercise.", createdAt: iso(0) })); ok("the learner reviews the completed session", r.s === 200 && r.v.reviews.some(x => x.bookingId === bk2.id && x.owner === learner.email), JSON.stringify(r.j));
r = await learner.push(s => s.reviews.push({ id: id("review"), revision: 1, bookingId: bk2.id, owner: learner.email, rating: 4, comment: "Again", createdAt: iso(0) })); ok("a session can be reviewed only once", r.s === 409, JSON.stringify(r.j));
r = await other.state(); ok("other students see the review of the completed session", r.v.reviews.some(x => x.bookingId === bk2.id));

// ---------- the browser's own validation accepts what each account receives ----------
for (const [label, c, isAdmin] of [["tutor", mentor, false], ["learner", learner, false], ["another student", other, false], ["admin", admin, true]]) {
    const g = await c.state(); let accepted = false, why = ""; try { accepted = browserAccepts(g.v, c, isAdmin); } catch (e) { why = e.message; }
    ok("the real browser store accepts the view the server gives the " + label + " (relationships, links, reviews)", accepted, why);
}

// ---------- persistence ----------
const again = new Client(); await again.login(learner.email, "student"); r = await again.state(); ok("after logging in again the learner's bookings and review are still there", r.v.bookings.some(x => x.id === bk2.id && x.status === "Completed") && r.v.reviews.some(x => x.bookingId === bk2.id));
r = await mentor.push(s => { s.applications = []; s.sessions = []; s.bookings = []; }); ok("sending an empty store deletes nothing (the server never deletes by omission)", r.s === 200 && !!myApp_(r.v, mentor) && !!mySess(r.v, mentor), JSON.stringify(r.v).slice(0, 120));
const counts = sql("SET NOCOUNT ON; SELECT (SELECT COUNT(*) FROM MentorApplications), (SELECT COUNT(*) FROM MentorSessions), (SELECT COUNT(*) FROM MentorBookings), (SELECT COUNT(*) FROM MentorReviews)");
console.log("VERIFY_ARGS", learner.email, mentor.email);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
