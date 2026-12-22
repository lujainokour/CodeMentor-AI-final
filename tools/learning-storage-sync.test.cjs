// Regression test for the server-persistence hook inside wwwroot/js/learning-storage.js (no browser, no server needed).
// Run: node tools/learning-storage-sync.test.cjs
const fs = require("fs"), vm = require("vm"), path = require("path"), assert = require("assert");
const source = fs.readFileSync(path.join(__dirname, "../src/CodeMentorAI.Mvc/wwwroot/js/learning-storage.js"), "utf8");
let count = 0; const check = (name, fn) => { fn(); count++; console.log("PASS " + name); };

function storage(initial = {}) { const m = new Map(Object.entries(initial)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; }, _m: m }; }
function run({ profile, local = {}, server = null, refuse = false }) {
    // server = { user, csrf, records } or null (static mode / signed out). Calls are recorded in `calls`.
    const calls = [], remote = server ? { ...server.records } : {};
    class XHR {
        open(method, url) { this.method = method; this.url = url; }
        setRequestHeader() { }
        send(body) {
            calls.push([this.method, this.url, body ? JSON.parse(body) : null]);
            const reply = (status, json) => { this.status = status; this.responseText = JSON.stringify(json); };
            if (!server) return reply(404, {});
            if (this.url === "/api/auth/status") return reply(200, { server: true, user: server.user, csrfToken: server.csrf });
            if (this.url === "/api/student/records" && this.method === "GET") return reply(200, { records: remote });
            const key = decodeURIComponent(this.url.replace("/api/student/records/", ""));
            if (this.method === "PUT" && refuse) return reply(400, { error: { code: "unknown_item", message: "Unknown lesson." } });
            if (this.method === "PUT") { remote[key] = { value: JSON.parse(body).value, revision: 1 }; return reply(200, { revision: 1 }); }
            if (this.method === "DELETE") { delete remote[key]; return reply(200, { ok: true }); }
            reply(404, {});
        }
    }
    const ls = storage(local); if (profile) ls.setItem("codementor-profile-v1", JSON.stringify(profile));
    const win = { dispatchEvent() { }, platformStore: null }; win.window = win;
    const ctx = { window: win, localStorage: ls, sessionStorage: storage(), XMLHttpRequest: XHR, CustomEvent: class { constructor(t, d) { this.type = t; this.detail = d?.detail; } }, console, encodeURIComponent, Object, JSON, RegExp, Number, String, Error };
    vm.createContext(ctx); vm.runInContext(source, ctx);
    return { win, ls, calls, remote };
}
const student = { role: "student", email: "Learner@Example.test", name: "L" };
const prefix = "codementor-learning-v1:" + encodeURIComponent("learner@example.test") + ":";
const rec = (revision, lessons = []) => JSON.stringify({ version: 1, lessons, tasks: [], assessments: {}, revision });
const serverFor = (records, email = "learner@example.test") => ({ user: { role: "student", email }, csrf: "tok", records });

check("no server (static mode): nothing is synced and nothing breaks", () => {
    const t = run({ profile: student, local: { [prefix + "codementor-demo-learning"]: rec(1) }, server: null });
    assert.strictEqual(t.win.cmServerSync.active(), false);
    assert.strictEqual(t.ls.getItem(prefix + "codementor-demo-learning"), rec(1));
});
check("no local student profile: the server is not even contacted", () => {
    const t = run({ profile: null, server: serverFor({}) });
    assert.strictEqual(t.calls.length, 0); assert.strictEqual(t.win.cmServerSync.active(), false);
});
check("profile of a different account than the server session: no sync, no mixing", () => {
    const t = run({ profile: student, server: serverFor({ "codementor-demo-learning": { value: rec(9, ["variables"]), revision: 9 } }, "someone-else@example.test") });
    assert.strictEqual(t.win.cmServerSync.status(), "identity-mismatch");
    assert.strictEqual(t.ls.getItem(prefix + "codementor-demo-learning"), null);
    assert.ok(!t.calls.some(c => c[0] === "PUT"));
});
check("server record is loaded into an empty browser", () => {
    const t = run({ profile: student, server: serverFor({ "codementor-demo-learning": { value: rec(4, ["variables"]), revision: 4 } }) });
    assert.strictEqual(t.ls.getItem(prefix + "codementor-demo-learning"), rec(4, ["variables"]));
    assert.strictEqual(t.win.cmServerSync.status(), "synced");
});
check("a local record the server does not have is uploaded, not dropped", () => {
    const t = run({ profile: student, local: { [prefix + "codementor-demo-learning"]: rec(2, ["variables"]) }, server: serverFor({}) });
    assert.ok(t.calls.some(c => c[0] === "PUT" && c[1].includes("codementor-demo-learning")));
    assert.strictEqual(t.ls.getItem(prefix + "codementor-demo-learning"), rec(2, ["variables"]));
});
check("a newer local learning record (higher revision) is uploaded instead of being replaced", () => {
    const t = run({ profile: student, local: { [prefix + "codementor-demo-learning"]: rec(5, ["variables", "data-types"]) }, server: serverFor({ "codementor-demo-learning": { value: rec(3, ["variables"]), revision: 3 } }) });
    assert.strictEqual(t.ls.getItem(prefix + "codementor-demo-learning"), rec(5, ["variables", "data-types"]));
    assert.ok(t.calls.some(c => c[0] === "PUT" && JSON.parse(c[2].value).revision === 5));
});
check("a differing local copy is saved as a backup before the newer server copy replaces it", () => {
    const local = rec(1, ["variables"]);
    const t = run({ profile: student, local: { [prefix + "codementor-demo-learning"]: local }, server: serverFor({ "codementor-demo-learning": { value: rec(6, ["variables", "data-types"]), revision: 6 } }) });
    assert.strictEqual(t.ls.getItem(prefix + "codementor-demo-learning"), rec(6, ["variables", "data-types"]));
    assert.strictEqual(t.ls.getItem("codementor-sync-backup:" + prefix + "codementor-demo-learning"), local);
});
check("records outside the allow-list are never uploaded", () => {
    const t = run({ profile: student, local: { [prefix + "codementor-demo-secret-notes"]: "x", [prefix + "codementor-demo-onboarding"]: "{}" }, server: serverFor({}) });
    assert.ok(t.calls.every(c => !c[1].includes("secret-notes")));
    assert.ok(t.calls.some(c => c[0] === "PUT" && c[1].includes("codementor-demo-onboarding")));
});
check("saving through cmStorage also PUTs the record; removing DELETEs it", () => {
    const t = run({ profile: student, server: serverFor({}) });
    t.win.cmStorage.setItem("codementor-demo-learning", rec(1, ["variables"]));
    assert.ok(t.calls.some(c => c[0] === "PUT" && c[1].endsWith(encodeURIComponent("codementor-demo-learning"))));
    t.win.cmStorage.removeItem("codementor-demo-learning");
    assert.ok(t.calls.some(c => c[0] === "DELETE"));
});
check("a server that refuses a record keeps the local copy and reports why", () => {
    const key = prefix + "codementor-demo-learning", local = rec(2, ["made-up"]);
    const t = run({ profile: student, local: { [key]: local }, server: serverFor({}), refuse: true });
    assert.strictEqual(t.ls.getItem(key), local);
    assert.strictEqual(t.win.cmServerSync.status(), "rejected");
    assert.strictEqual(t.win.cmServerSync.rejected()["codementor-demo-learning"], "Unknown lesson.");
});
check("a code draft key is synced too (regression: the allow-list pattern once never matched code-<task> keys)", () => {
    const t = run({ profile: student, server: serverFor({}) });
    t.win.cmStorage.setItem("codementor-demo-code-list-summary", JSON.stringify({ version: 1, taskId: "list-summary", code: "x", input: "", updatedAt: new Date().toISOString() }));
    assert.ok(t.calls.some(c => c[0] === "PUT" && c[1].endsWith(encodeURIComponent("codementor-demo-code-list-summary"))));
    const local = run({ profile: student, local: { [prefix + "codementor-demo-code-list-summary"]: "{}" }, server: serverFor({}) });
    assert.ok(local.calls.some(c => c[0] === "PUT" && c[1].includes("codementor-demo-code-list-summary")), "a local-only draft is uploaded on load");
});


