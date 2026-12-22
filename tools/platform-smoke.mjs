// Phase 8: Admin platform sessions, schedule, bookings, students and real analytics, with separate real accounts.
// Usage: node tools/platform-smoke.mjs [base]
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import vm from "node:vm";
import fs from "node:fs";
const args = process.argv.slice(2); const base = args[0] && args[0].startsWith("http") ? args.shift() : "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  -> " + String(x).slice(0, 300))); };
const PW = "PlatformSmoke#2026x"; const project = decodeURIComponent(new URL("../src/CodeMentorAI.Mvc", import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, "$1");
const sql = q => spawnSync("sqlcmd", ["-S", process.env.SMOKE_SQL_SERVER || ".", "-d", process.env.SMOKE_SQL_DB || "CodeMentorAI_Mvc_Dev", "-b", "-Q", q], { encoding: "utf8" });
class Client {
    cookie = ""; csrf = "";
    async call(m, p, b) { const h = { cookie: this.cookie, origin: base }; if (this.csrf) h["x-csrf-token"] = this.csrf; if (b !== undefined) h["content-type"] = "application/json"; const r = await fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) this.cookie = sc; let j = null; try { j = await r.json(); } catch { /* none */ } if (j?.csrfToken) this.csrf = j.csrfToken; return { s: r.status, j }; }
    async signup(role, name) { this.email = `p8-${role}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.test`; this.name = name; await this.call("POST", "/api/auth/signup", { role, name, email: this.email, age: 22, password: PW }); return this; }
    async state() { const r = await this.call("GET", "/api/platform/state"); return r.s === 200 ? { s: 200, v: JSON.parse(r.j.value) } : r; }
    async push(fn) { const g = await this.state(); if (g.s !== 200) return g; const c = JSON.parse(JSON.stringify(g.v)); fn(c); const r = await this.call("PUT", "/api/platform/state", { value: JSON.stringify(c) }); return { s: r.s, j: r.j, v: r.s === 200 ? JSON.parse(r.j.value) : null }; }
}
const storeSrc = fs.readFileSync(new URL("../src/CodeMentorAI.Mvc/wwwroot/js/admin-sessions-store.js", import.meta.url), "utf8");
function browserAccepts(view, client, isAdmin) {
    const mem = new Map([["codementor-teacher-store-v1", JSON.stringify(view)]]); const ses = new Map(); if (isAdmin) ses.set("codementor-admin-session", JSON.stringify({ role: "admin", isDemo: true, signedInAt: Date.now() }));
    const win = { platformStore: { student: () => ({ name: client.name, email: client.email }), assertAccess() {} } }; win.window = win;
    const ctx = { window: win, localStorage: { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) }, sessionStorage: { getItem: k => (ses.has(k) ? ses.get(k) : null) }, navigator: { locks: { request: (n, f) => f() } }, XMLHttpRequest: class { open() { throw new Error("no network"); } }, crypto, console, Date, JSON, Math, Number, String, Object, Array, Set, Map, URL, Error, Promise, Intl, isFinite };
    vm.createContext(ctx); vm.runInContext(storeSrc, ctx); const api = win.adminSessionsStore;
    api.getPublicSessions(); if (isAdmin) { api.getBookings(); api.getStudents(); api.getSessions(); } else api.getStudentBookings(client.email); return true;
}
const id = p => `${p}-${crypto.randomUUID()}`, iso = ms => new Date(Date.now() + ms).toISOString();
const ymd = d => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
/** the next date (3-9 days ahead) on an active weekday of the default schedule, with its first window */
const takenSlots = new Set();   // date|window already used by an earlier run (a Completed booking keeps blocking its date, as in the original store)
function futureSlot(offset = 3, which = 0) { const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"]; const windows = { Sunday: ["10:00 AM - 11:30 AM", "02:00 PM - 03:30 PM"], Monday: ["11:00 AM - 12:30 PM", "04:00 PM - 05:30 PM"], Tuesday: ["10:00 AM - 11:30 AM", "02:00 PM - 03:30 PM"], Wednesday: ["01:00 PM - 02:30 PM", "04:00 PM - 05:30 PM"], Thursday: ["10:00 AM - 11:30 AM", "03:00 PM - 04:30 PM"] }; for (let d = offset; d < offset + 14; d++) { const day = new Date(Date.now() + d * 86400e3); const w = windows[["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day.getUTCDay()]]; if (w) { const t = w[which]; if (takenSlots.has(ymd(day) + "|" + t)) continue; const [h, m, ap] = t.split(" - ")[0].match(/(\d+):(\d+) (AM|PM)/).slice(1); const hh = (+h % 12) + (ap === "PM" ? 12 : 0); const at = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hh, +m)); return { date: ymd(day), time: t, startsAt: at.toISOString() }; } } }
const bookingFor = (c, session, slot, over = {}) => ({ id: id("bk"), sessionId: session.id, studentName: c.name, studentEmail: c.email, studentInitials: "XX", sessionTitle: session.title, requestedDate: slot.date, requestedTime: slot.time, startsAt: slot.startsAt, duration: session.duration, price: session.price, currency: "USD", notes: "I want to practise recursion before my exam.", status: "Pending", linkedStudent: true, createdAt: iso(0), ...over });

const admin = new Client(), a = await new Client().signup("student", "Alia Student"), b = await new Client().signup("student", "Bassam Student"), co = await new Client().signup("company", "Acme");
const adminEmail = `p8-admin-${Date.now()}@example.test`;
let cli = spawnSync("dotnet", ["run", "--no-build", "--project", project, "--", "--create-admin", "--allow-additional", "--email", adminEmail, "--name", "Ada Admin"], { env: { ...process.env, ASPNETCORE_ENVIRONMENT: "Development", CM_ADMIN_PASSWORD: PW }, encoding: "utf8" });
ok("a real admin exists (command-line tool)", cli.status === 0, cli.stdout + cli.stderr);
await admin.call("POST", "/api/auth/login", { email: adminEmail, password: PW, role: "admin" }); admin.email = adminEmail; admin.name = "Ada Admin";

let r = await co.state(); ok("a company account cannot use the platform API (403)", r.s === 403);
r = await new Client().state(); ok("signed out: 401", r.s === 401);
r = await a.state(); ok("a student's view has no sample data and no student list", r.s === 200 && !JSON.stringify(r.v).includes('"sample"') && r.v.students.length === 0);
r = await a.push(s => s.sessions.push({ id: id("sess"), title: "Hack", subject: "x", level: "x", duration: 60, type: "1-on-1 Mentoring", price: 0, description: "A student cannot create platform sessions.", status: "Active", enrolledCount: 0, createdAt: iso(0) })); ok("a student cannot create a platform session (403)", r.s === 403, JSON.stringify(r.j));
r = await admin.push(s => s.sessions.push({ id: id("sess"), sample: true, title: "Demo", subject: "x", level: "x", duration: 60, type: "t", price: 1, description: "demo", status: "Active", createdAt: iso(0) })); ok("sample records are never stored", r.s === 400 && r.j.error.code === "sample_not_stored", JSON.stringify(r.j));
r = await admin.push(s => s.sessions.push({ id: id("sess"), title: "", subject: "x", level: "x", duration: 60, type: "t", price: 1, description: "d", status: "Active", createdAt: iso(0) })); ok("an incomplete session is refused", r.s === 400, JSON.stringify(r.j));
const sess = { id: id("sess"), title: "Python Recursion Clinic", subject: "Python Programming", level: "Intermediate", duration: 60, type: "1-on-1 Mentoring", price: 20, description: "Trace recursive calls and base cases together.", status: "Active", enrolledCount: 0, createdAt: iso(0) };
r = await admin.push(s => s.sessions.unshift(sess)); ok("the admin creates a platform session", r.s === 200 && r.v.sessions.some(x => x.id === sess.id), JSON.stringify(r.j));
r = await a.state(); ok("students see Active sessions", r.v.sessions.some(x => x.id === sess.id));
r = await admin.push(s => { s.sessions.find(x => x.id === sess.id).status = "Paused"; }); ok("the admin pauses it", r.s === 200 && r.v.sessions.find(x => x.id === sess.id).status === "Paused", JSON.stringify(r.j));
r = await a.state(); ok("a paused session is hidden from students", !r.v.sessions.some(x => x.id === sess.id));
r = await admin.push(s => { s.sessions.find(x => x.id === sess.id).title = "Changed"; }); ok("only visibility can change (title edit refused)", r.s === 400, JSON.stringify(r.j));
r = await admin.push(s => { s.sessions.find(x => x.id === sess.id).status = "Active"; }); ok("the admin reactivates it", r.s === 200);
// schedule
r = await a.push(s => { s.schedule.defaultRate = 1; }); ok("a student cannot edit the schedule (403)", r.s === 403, JSON.stringify(r.j));
r = await admin.push(s => { s.schedule.meetingPlatform = "Skype"; }); ok("an unknown meeting platform is refused", r.s === 400, JSON.stringify(r.j));
r = await admin.push(s => { s.schedule.availability.Sunday.slots = ["10:00 AM - 11:30 AM", "11:00 AM - 12:00 PM"]; }); ok("overlapping weekly windows are refused", r.s === 400, JSON.stringify(r.j));
r = await admin.push(s => { s.schedule.defaultRate = 30; s.schedule.meetingPlatform = "Zoom"; }); ok("the admin saves a valid schedule", r.s === 200 && r.v.schedule.meetingPlatform === "Zoom" && r.v.schedule.defaultRate === 30, JSON.stringify(r.j));
// bookings
for (const b of (await admin.state()).v.bookings) if (["Pending", "Confirmed", "Completed"].includes(b.status)) takenSlots.add(b.requestedDate + "|" + b.requestedTime);
const slot = futureSlot(3, 0); takenSlots.add(slot.date + "|" + slot.time); const slot2 = futureSlot(3, 1); takenSlots.add(slot2.date + "|" + slot2.time);
r = await a.push(s => s.bookings.push(bookingFor(a, sess, { ...slot, time: "09:00 AM - 10:30 AM" }))); ok("a time outside the weekly schedule is refused", r.s === 409, JSON.stringify(r.j));
r = await a.push(s => s.bookings.push(bookingFor(b, sess, slot))); ok("a student cannot book as someone else (403)", r.s === 403, JSON.stringify(r.j));
r = await a.push(s => s.bookings.push(bookingFor(a, sess, slot, { notes: "" }))); ok("booking notes are required", r.s === 400, JSON.stringify(r.j));
r = await a.push(s => s.bookings.push(bookingFor(a, sess, slot))); ok("a student requests a booking: Pending", r.s === 200 && r.v.bookings.some(x => x.studentEmail === a.email && x.status === "Pending"), JSON.stringify(r.j));
const bk = r.v.bookings.find(x => x.studentEmail === a.email);
r = await b.push(s => s.bookings.push(bookingFor(b, sess, slot))); ok("the same appointment cannot be requested twice (409)", r.s === 409, JSON.stringify(r.j));
r = await b.state(); ok("another student sees the taken appointment but not the learner or the notes", r.v.bookings.some(x => x.id === bk.id && x.studentName === "Another learner" && x.notes === "") && !JSON.stringify(r.v).includes(a.email));
r = await b.push(s => { s.bookings.find(x => x.id === bk.id).status = "Cancelled"; }); ok("another student cannot cancel it (403)", r.s === 403, JSON.stringify(r.j));
r = await a.push(s => { s.bookings.find(x => x.id === bk.id).status = "Confirmed"; s.bookings.find(x => x.id === bk.id).meetingUrl = "https://meet.example.com/x"; }); ok("the student cannot confirm their own booking (403)", r.s === 403, JSON.stringify(r.j));
r = await admin.push(s => { const x = s.bookings.find(y => y.id === bk.id); x.status = "Confirmed"; x.meetingUrl = "http://insecure.example"; }); ok("confirming needs an HTTPS meeting link", r.s === 400, JSON.stringify(r.j));
r = await admin.push(s => { const x = s.bookings.find(y => y.id === bk.id); x.status = "Completed"; }); ok("Pending -> Completed is not allowed (409)", r.s === 409, JSON.stringify(r.j));
r = await admin.push(s => { const x = s.bookings.find(y => y.id === bk.id); x.status = "Confirmed"; x.meetingUrl = "https://meet.example.com/clinic"; }); ok("the admin confirms: Pending -> Confirmed", r.s === 200 && r.v.bookings.find(x => x.id === bk.id).status === "Confirmed", JSON.stringify(r.j));
r = await a.state(); ok("the student sees the meeting link of their own booking", r.v.bookings.find(x => x.id === bk.id).meetingUrl === "https://meet.example.com/clinic");
r = await admin.push(s => { s.sessions = s.sessions.filter(x => x.id !== sess.id); }); ok("a session with an active booking cannot be removed (409)", r.s === 409, JSON.stringify(r.j));
r = await admin.push(s => { s.bookings.find(y => y.id === bk.id).status = "Completed"; }); ok("a session cannot be completed before its scheduled end (409)", r.s === 409, JSON.stringify(r.j));
const fx = sql(`UPDATE dbo.PlatformBookings SET StartsAtUtc = DATEADD(DAY, -10, StartsAtUtc) WHERE ClientId = '${bk.id}'`); ok("(test fixture) the appointment is moved 10 days into the past in the dev database", fx.status === 0, fx.stderr);
r = await admin.push(s => { s.bookings.find(y => y.id === bk.id).status = "Completed"; }); ok("after its end the admin completes it: Confirmed -> Completed", r.s === 200 && r.v.bookings.find(x => x.id === bk.id).status === "Completed", JSON.stringify(r.j));
r = await admin.state(); const st = r.v.students.find(x => x.email === a.email); ok("the admin's student list is derived from real bookings (1 completed session)", st && st.sessionsCompleted === 1 && st.enrolledCourse === sess.title, JSON.stringify(r.v.students));
r = await a.push(s => { }); r = await a.state(); ok("students never receive the student list", r.v.students.length === 0);
r = await a.push(s => s.students.push({ id: "student-1", progressNotes: [{ date: "2026-11-22", text: "x" }] })); ok("a student cannot add progress notes (403)", r.s === 403 || r.s === 200 && false, JSON.stringify(r.j));
r = await admin.push(s => { s.students.find(x => x.email === a.email).progressNotes.unshift({ date: ymd(new Date()), text: "Good grasp of base cases; practise tracing." }); }); ok("the admin adds a progress note", r.s === 200 && r.v.students.find(x => x.email === a.email).progressNotes.length === 1, JSON.stringify(r.j));
// second booking by B, declined with a reason
r = await b.push(s => s.bookings.push(bookingFor(b, sess, slot2))); const bk2 = r.v.bookings.find(x => x.studentEmail === b.email);
r = await admin.push(s => { const x = s.bookings.find(y => y.id === bk2.id); x.status = "Declined"; x.reason = "no"; }); ok("declining needs a reason of 5+ characters", r.s === 400, JSON.stringify(r.j));
r = await admin.push(s => { const x = s.bookings.find(y => y.id === bk2.id); x.status = "Declined"; x.reason = "The mentor is not available at that time."; }); ok("the admin declines: Pending -> Declined", r.s === 200 && r.v.bookings.find(x => x.id === bk2.id).status === "Declined", JSON.stringify(r.j));
r = await b.state(); ok("the student sees the decline reason", r.v.bookings.find(x => x.id === bk2.id).reason.includes("not available"));
const slot3 = futureSlot(5, 1); r = await b.push(s => s.bookings.push(bookingFor(b, sess, slot3))); const bk3 = r.v.bookings.find(x => x.requestedDate === slot3.date && x.studentEmail === b.email && x.status === "Pending");
r = await b.push(s => { s.bookings.find(x => x.id === bk3.id).status = "Cancelled"; }); ok("a student cancels their own Pending booking", r.s === 200 && r.v.bookings.find(x => x.id === bk3.id).status === "Cancelled", JSON.stringify(r.j));
// the browser's own store accepts every view
for (const [label, c, isAdmin] of [["admin", admin, true], ["student", a, false]]) { const g = await c.state(); let good = false, why = ""; try { good = browserAccepts(g.v, c, isAdmin); } catch (e) { why = e.message; } ok("the real browser store accepts the view the server gives the " + label, good, why); }
// analytics
r = await admin.call("GET", "/api/admin/analytics"); ok("real SQL analytics for the admin (no sample data counted)", r.s === 200 && r.j.source === "sql-server" && r.j.includesSampleData === false && r.j.platformBookings.length >= 3 && r.j.users.length >= 2, JSON.stringify(r.j));
r = await a.call("GET", "/api/admin/analytics"); ok("analytics are admin-only (403 for a student)", r.s === 403);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
