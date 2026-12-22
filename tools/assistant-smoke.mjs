// Assistant smoke test against a running MVC app (dev database). Needs GEMINI_API_KEY in the SERVER's environment for the live reply.
const base = process.argv[2] || "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : " " + x)); };
let cookie = "", csrf = "";
async function call(method, path, body, { csrfToken = csrf, ck = cookie, origin = base } = {}) {
    const h = { cookie: ck, origin }; if (csrfToken) h["x-csrf-token"] = csrfToken; if (body !== undefined) h["content-type"] = "application/json";
    const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session="));
    let j = null; try { j = await r.json(); } catch {} return { s: r.status, j, sc };
}
let r = await call("GET", "/api/assistant/status", undefined, { ck: "" }); ok("status without session is 401", r.s === 401);
r = await call("POST", "/api/auth/signup", { role: "student", name: "Assistant Smoke", email: `asst-${Date.now()}@example.test`, age: 21, password: "AssistSmoke#2026ok" }, { ck: "" });
cookie = r.sc; csrf = r.j.csrfToken;
r = await call("GET", "/api/assistant/status"); ok("status with session", r.s === 200 && r.j.role === "student" && typeof r.j.available === "boolean"); const live = r.j.available; console.log("   provider configured on server:", live);
r = await call("POST", "/api/assistant/chat", { question: "hi", consent: true }, { csrfToken: "" }); ok("chat without CSRF is 403", r.s === 403);
r = await call("POST", "/api/assistant/chat", { question: "hi", consent: false });
ok(live ? "chat without consent is 400" : "chat reports unavailable (503) when no key", live ? (r.s === 400 && r.j.error.code === "consent_required") : r.s === 503);
if (live) {
    r = await call("POST", "/api/assistant/chat", { question: "   ", consent: true }); ok("empty message is 400", r.s === 400);
    r = await call("POST", "/api/assistant/chat", { question: "x".repeat(2001), consent: true }); ok("2001-character message is 400", r.s === 400);
    r = await call("POST", "/api/assistant/chat", { question: "In one sentence, what does a Python for loop do?", consent: true, lang: "en" });
    ok("REAL model reply (mode=model, text, conversationId)", r.s === 200 && r.j.mode === "model" && r.j.text?.length > 10 && r.j.conversationId, JSON.stringify(r.j).slice(0, 200));
    console.log("   reply:", String(r.j?.text).slice(0, 160)); const cid = r.j?.conversationId;
    await new Promise(z => setTimeout(z, 1200));
    r = await call("POST", "/api/assistant/chat", { question: "And a while loop?", consent: true, conversationId: cid }); ok("follow-up in the same conversation", r.s === 200 && r.j.conversationId === cid, JSON.stringify(r.j).slice(0, 160));
    r = await call("POST", "/api/assistant/chat", { question: "hi", consent: true, conversationId: "00000000-0000-0000-0000-000000000000" }); ok("unknown conversation is 404", r.s === 404 && r.j.error.code === "conversation_expired");
    // another user cannot reuse this conversation
    const first = { cookie, csrf }; const o = await call("POST", "/api/auth/signup", { role: "student", name: "Other Smoke", email: `asst2-${Date.now()}@example.test`, age: 22, password: "AssistSmoke#2026ok" }, { ck: "" });
    cookie = o.sc; csrf = o.j.csrfToken;
    r = await call("POST", "/api/assistant/chat", { question: "hi", consent: true, conversationId: cid }); ok("another user cannot use the conversation", r.s === 404);
}
r = await call("POST", "/api/assistant/tool", {}); ok("tool endpoint rejects a request without a tool (404)", r.s === 404);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
