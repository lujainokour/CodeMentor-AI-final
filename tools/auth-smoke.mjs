// Auth smoke test against a running MVC app (dev database only). Usage: node tools/auth-smoke.mjs [base]
const base = process.argv[2] || "http://localhost:5190"; let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log((cond ? "PASS " : "FAIL ") + name + (cond ? "" : " " + extra)); };
const stamp = Date.now(), email = `smoke-${stamp}@example.test`, pw = "SmokeTest#Pass2026", pw2 = "SmokeTest#Other2027";
let cookie = "", csrf = "";
async function call(method, path, body, { origin = base, csrfToken = csrf, ck = cookie, type = "application/json" } = {}) {
    const h = { cookie: ck }; if (origin) h.origin = origin; if (csrfToken) h["x-csrf-token"] = csrfToken; if (body !== undefined) h["content-type"] = type;
    const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : (type === "application/json" ? JSON.stringify(body) : body) });
    const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session="));
    let j = null; try { j = await r.json(); } catch {}
    return { s: r.status, j, sc, r };
}
let r = await call("GET", "/api/auth/status"); ok("status anonymous", r.s === 200 && r.j.user === null && r.j.server === true && r.j.passkeys === false);
r = await call("POST", "/api/auth/signup", { role: "student", name: "Smoke Test", email, age: 20, password: pw }, { origin: "http://evil.example" }); ok("signup from a foreign origin is blocked", r.s === 403 && r.j.error.code === "bad_origin");
r = await call("POST", "/api/auth/signup", { role: "student", name: "Smoke Test", email, age: 20, password: pw }, { type: "text/plain" }); ok("signup without JSON is 415", r.s === 415);
r = await call("POST", "/api/auth/signup", { role: "student", name: "Smoke Test", email, age: 20, password: "short" }); ok("weak password rejected", r.s === 400 && r.j.error.code === "weak_password");
r = await call("POST", "/api/auth/signup", { role: "admin", name: "Smoke Test", email, password: pw }); ok("admin cannot self-sign-up", r.s === 400 && r.j.error.code === "invalid_role");
r = await call("POST", "/api/auth/signup", { role: "student", name: "Smoke Test", email: "student@example.com", age: 20, password: pw }); ok("reserved email rejected", r.s === 400 && r.j.error.code === "reserved_email");
r = await call("POST", "/api/auth/signup", { role: "student", name: "Smoke Test", email, age: 20, password: pw });
ok("student signup 201 with user + csrf", r.s === 201 && r.j.user.role === "student" && r.j.user.email === email && r.j.csrfToken && r.sc);
cookie = r.sc; csrf = r.j.csrfToken;
r = await call("POST", "/api/auth/signup", { role: "student", name: "Smoke Test", email, age: 20, password: pw }, { ck: "" }); ok("duplicate email is 409", r.s === 409 && r.j.error.code === "account_exists");
r = await call("GET", "/api/auth/status"); ok("status with session returns user and csrf", r.j.user?.email === email && r.j.csrfToken === csrf);
r = await call("POST", "/api/auth/reauth", { password: pw }, { csrfToken: "" }); ok("reauth without CSRF token is 403", r.s === 403 && r.j.error.code === "bad_csrf");
r = await call("POST", "/api/auth/reauth", { password: "wrong-password-123" }); ok("reauth wrong password 401", r.s === 401);
r = await call("POST", "/api/auth/reauth", { password: pw }); ok("reauth ok", r.s === 200 && r.j.reauthValidUntil > Date.now());
r = await call("POST", "/api/auth/reauth", { password: pw }, { ck: "", csrfToken: "x" }); ok("reauth without session is 401", r.s === 401 && r.j.error.code === "not_signed_in");
r = await call("POST", "/api/auth/change-password", { currentPassword: pw, newPassword: pw }); ok("same password rejected", r.s === 400 && r.j.error.code === "same_password");
const oldCookie = cookie;
r = await call("POST", "/api/auth/change-password", { currentPassword: pw, newPassword: pw2 }); ok("change password ok, new session issued", r.s === 200 && r.j.csrfToken && r.sc && r.sc !== oldCookie);
const old = await call("GET", "/api/auth/status", undefined, { ck: oldCookie }); ok("old session is dead after password change (fixation defence)", old.j.user === null);
cookie = r.sc; csrf = r.j.csrfToken;
r = await call("POST", "/api/auth/logout", {}); ok("logout ok", r.s === 200);
r = await call("GET", "/api/auth/status"); ok("session is gone after logout", r.j.user === null);
r = await call("POST", "/api/auth/login", { email, password: pw }, { ck: "" }); ok("old password no longer works", r.s === 401 && r.j.error.code === "invalid_credentials");
r = await call("POST", "/api/auth/login", { email, password: pw2, role: "company" }, { ck: "" }); ok("wrong role looks like bad credentials", r.s === 401 && r.j.error.code === "invalid_credentials");
r = await call("POST", "/api/auth/login", { email, password: pw2, role: "student" }, { ck: "" }); ok("login ok", r.s === 200 && r.j.user.email === email && r.sc);
cookie = r.sc; csrf = r.j.csrfToken;
const cemail = `smoke-co-${stamp}@example.test`;
r = await call("POST", "/api/auth/signup", { role: "company", name: "Smoke Co", email: cemail, password: pw }, { ck: "" }); ok("company signup 201", r.s === 201 && r.j.user.role === "company");
r = await call("GET", "/api/nope"); ok("unknown API path is JSON 404", r.s === 404 && r.j.error.code === "not_found");
r = await call("POST", "/api/passkeys/login/options", {}); ok("passkeys honestly report 501", r.s === 501);
let limited = false; for (let i = 0; i < 14 && !limited; i++) { const x = await call("POST", "/api/auth/login", { email: `rl-${stamp}@example.test`, password: "x".repeat(12) }, { ck: "" }); limited = x.s === 429; }
ok("login rate limit returns 429", limited);
console.log(`\n${pass} passed, ${fail} failed`); console.log(JSON.stringify({ email, cemail })); process.exit(fail ? 1 : 0);
