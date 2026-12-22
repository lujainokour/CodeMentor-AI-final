// Student services (listings, requests, booking simulations) with separate real student accounts. Usage: node tools/services-smoke.mjs [base]
import crypto from "node:crypto";
const args = process.argv.slice(2); const base = args[0] && args[0].startsWith("http") ? args.shift() : "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  -> " + String(x).slice(0, 300))); };
const PW = "ServicesSmoke#2026";
class Client {
    cookie = ""; csrf = "";
    async call(m, p, b) { const h = { cookie: this.cookie, origin: base }; if (this.csrf) h["x-csrf-token"] = this.csrf; if (b !== undefined) h["content-type"] = "application/json"; const r = await fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) }); const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) this.cookie = sc; let j = null; try { j = await r.json(); } catch { /* none */ } if (j?.csrfToken) this.csrf = j.csrfToken; return { s: r.status, j }; }
    async signup(role = "student") { this.email = `s9-${role}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.test`; await this.call("POST", "/api/auth/signup", { role, name: "S9 " + role, email: this.email, age: 22, password: PW }); return this; }
    async view(t) { const r = await this.call("GET", "/api/services/" + t); return r.s === 200 ? { s: 200, v: JSON.parse(r.j.value) } : r; }
    async push(t, fn) { const g = await this.view(t); if (g.s !== 200) return g; const c = JSON.parse(JSON.stringify(g.v)); fn(c); const r = await this.call("PUT", "/api/services/" + t, { value: JSON.stringify(c) }); return { s: r.s, j: r.j, v: r.s === 200 ? JSON.parse(r.j.value) : null }; }
}
const id = () => "local-" + crypto.randomUUID(), now = () => new Date().toISOString();
const draft = (c, over = {}) => ({ title: "Landing page build", description: "I build a responsive one-page website from your content.", skills: "HTML, CSS", language: "JavaScript", price: 40, days: 5, status: "draft", id: id(), owner: c.email, createdAt: now(), ...over });
const request = (c, to, over = {}) => ({ serviceId: "published-x", brief: "I need a one-page site for my bakery.", status: "local-simulation", recipientEmail: to, id: id(), owner: c.email, createdAt: now(), ...over });
const P = await new Client().signup(), R = await new Client().signup(), X = await new Client().signup(), CO = await new Client().signup("company");
let r = await CO.view("draft"); ok("a company account cannot use the student services API (403)", r.s === 403); r = await new Client().view("draft"); ok("signed out: 401", r.s === 401);
r = await P.push("draft", s => s.records.push(draft(P, { sample: true }))); ok("sample records are never stored", r.s === 400 && r.j.error.code === "sample_not_stored", JSON.stringify(r.j));
r = await P.push("draft", s => s.records.push(draft(R))); ok("a record for another owner is refused (403)", r.s === 403, JSON.stringify(r.j));
r = await P.push("draft", s => s.records.push(draft(P, { price: 0 }))); ok("a listing with an invalid price is refused", r.s === 400, JSON.stringify(r.j));
r = await P.push("draft", s => s.records.push(draft(P, { language: "Klingon" }))); ok("an unknown language is refused", r.s === 400, JSON.stringify(r.j));
const d = draft(P); r = await P.push("draft", s => s.records.push(d)); ok("a student saves a service draft", r.s === 200 && r.v.records.some(x => x.id === d.id), JSON.stringify(r.j));
r = await X.view("draft"); ok("other students do not see an unpublished draft", !r.v.records.some(x => x.id === d.id));
r = await P.push("draft", s => { const x = s.records.find(y => y.id === d.id); x.status = "published"; }); ok("the owner publishes it", r.s === 200 && r.v.records.find(x => x.id === d.id).status === "published", JSON.stringify(r.j));
r = await X.view("draft"); ok("other students see the published listing", r.v.records.some(x => x.id === d.id && x.status === "published"));
r = await X.push("draft", s => { s.records.find(y => y.id === d.id).status = "draft"; }); ok("another student cannot unpublish it (403)", r.s === 403, JSON.stringify(r.j));
r = await P.push("draft", s => { s.records.find(y => y.id === d.id).title = "Changed"; }); ok("only the listing status can change", r.s === 400, JSON.stringify(r.j));
const q = request(R, P.email); r = await R.push("request", s => s.records.push(q)); ok("a student sends a service request to the provider", r.s === 200 && r.v.records.some(x => x.id === q.id), JSON.stringify(r.j));
r = await R.push("request", s => s.records.push(request(R, P.email, { workflowStatus: "Accepted" }))); ok("a request cannot start already Accepted", r.s === 400, JSON.stringify(r.j));
r = await P.view("request"); ok("the provider sees the incoming request", r.v.records.some(x => x.id === q.id));
r = await X.view("request"); ok("other students do not see it", !r.v.records.some(x => x.id === q.id));
r = await R.push("request", s => { const x = s.records.find(y => y.id === q.id); x.workflowStatus = "Accepted"; x.updatedAt = now(); }); ok("the requester cannot decide on their own request (403)", r.s === 403, JSON.stringify(r.j));
r = await P.push("request", s => { const x = s.records.find(y => y.id === q.id); x.workflowStatus = "Completed"; x.updatedAt = now(); }); ok("New -> Completed is not allowed (409)", r.s === 409, JSON.stringify(r.j));
for (const step of ["In discussion", "Accepted", "Completed"]) { r = await P.push("request", s => { const x = s.records.find(y => y.id === q.id); x.workflowStatus = step; x.updatedAt = now(); }); ok("the provider moves the request to " + step, r.s === 200 && r.v.records.find(x => x.id === q.id).workflowStatus === step, JSON.stringify(r.j)); }
r = await P.push("request", s => { const x = s.records.find(y => y.id === q.id); x.workflowStatus = "Declined"; x.updatedAt = now(); }); ok("a Completed request cannot change (409)", r.s === 409, JSON.stringify(r.j));
const bk = { mentorId: "mentor-1", slot: "slot-9", notes: "Please help with loops.", status: "local-simulation", id: id(), owner: R.email, createdAt: now() };
r = await R.push("booking", s => s.records.push(bk)); ok("a booking simulation is saved", r.s === 200, JSON.stringify(r.j));
r = await R.push("booking", s => s.records.push({ ...bk, id: id() })); ok("the same demo slot cannot be requested twice (409)", r.s === 409, JSON.stringify(r.j));
r = await X.view("booking"); ok("other students never see someone else's booking simulations", r.v.records.length === 0);
const email = R.email; await R.call("POST", "/api/auth/logout", {}); const again = new Client(); again.email = email; await again.call("POST", "/api/auth/login", { email, password: PW }); r = await again.view("request"); ok("after logging in again the request is still there", r.v.records.some(x => x.id === q.id));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
