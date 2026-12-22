// Phase 7 test: initial Admin bootstrap, legacy account import (dry run, consent, hashes kept) and role isolation.
// Needs the app running on the dev database. Usage: node tools/accounts-smoke.mjs [base] [path to the ORIGINAL data/codementor.db]
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const args = process.argv.slice(2);
const base = args[0] && args[0].startsWith("http") ? args.shift() : "http://localhost:5190";
const originalDb = args[0];
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  -> " + x)); };
const project = decodeURIComponent(new URL("../src/CodeMentorAI.Mvc", import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, "$1");
const cli = (cliArgs, env = {}) => { const r = spawnSync("dotnet", ["run", "--no-build", "--project", project, "--", ...cliArgs], { env: { ...process.env, ASPNETCORE_ENVIRONMENT: "Development", ...env }, encoding: "utf8" }); return { code: r.status, out: (r.stdout || "") + (r.stderr || "") }; };
const scrypt = (password) => { const salt = crypto.randomBytes(16); const N = 32768, r = 8, p = 1; const h = crypto.scryptSync(password.normalize("NFKC"), salt, 32, { N, r, p, maxmem: 128 * N * r * 2 }); return ["scrypt", N, r, p, salt.toString("base64url"), h.toString("base64url")].join("$"); };
async function call(method, p, body, jar = {}) { const h = { origin: base }; if (jar.cookie) h.cookie = jar.cookie; if (jar.csrf) h["x-csrf-token"] = jar.csrf; if (body !== undefined) h["content-type"] = "application/json"; const r = await fetch(base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); const sc = r.headers.getSetCookie?.().map(c => c.split(";")[0]).find(c => c.startsWith("cm_session=")); if (sc) jar.cookie = sc; let j = null; try { j = await r.json(); } catch { /* none */ } if (j?.csrfToken) jar.csrf = j.csrfToken; return { s: r.status, j }; }

// ---------- initial Admin ----------
const stamp = Date.now(), adminEmail = `p7-admin-${stamp}@example.test`, adminPw = "Admin#Bootstrap2026!x";
let r = cli(["--create-admin", "--email", "student@example.com", "--name", "Reserved"], { CM_ADMIN_PASSWORD: adminPw }); ok("a reserved sample email cannot become an admin", r.code === 2, r.out);
r = cli(["--create-admin", "--email", adminEmail, "--name", "Phase Seven Admin"], { CM_ADMIN_PASSWORD: "short" }); ok("a short admin password is refused (exit 2, or 3 when an admin already exists)", r.code === 2 || r.code === 3, r.out);
r = cli(["--create-admin", "--email", adminEmail, "--name", "Phase Seven Admin"], { CM_ADMIN_PASSWORD: adminPw });
const firstAdmin = r.code === 0;   // the first admin of an empty database, or refused because one already exists
ok("the admin tool either creates the admin or refuses because an admin already exists (never both silently)", r.code === 0 || (r.code === 3 && /already exists/.test(r.out)), r.out);
if (!firstAdmin) { r = cli(["--create-admin", "--email", adminEmail, "--name", "Phase Seven Admin", "--allow-additional"], { CM_ADMIN_PASSWORD: adminPw }); ok("an additional admin needs --allow-additional and then works", r.code === 0, r.out); }
ok("the output never prints the password or the full email", !r.out.includes(adminPw) && !r.out.includes(adminEmail), r.out);
r = cli(["--create-admin", "--email", adminEmail, "--name", "Again"], { CM_ADMIN_PASSWORD: adminPw }); ok("creating the same admin again changes nothing (exit 3)", r.code === 3, r.out);
const admin = {};
let l = await call("POST", "/api/auth/login", { email: adminEmail, password: adminPw, role: "admin" }, admin); ok("the new admin can sign in as admin", l.s === 200 && l.j.user.role === "admin", JSON.stringify(l.j));
const wrong = {}; l = await call("POST", "/api/auth/login", { email: adminEmail, password: adminPw, role: "student" }, wrong); ok("the admin cannot sign in through the student role (same error as a bad password)", l.s === 401 && l.j.error.code === "invalid_credentials");
l = await call("POST", "/api/auth/signup", { role: "admin", name: "Self Admin", email: `self-${stamp}@example.test`, password: adminPw, age: 30 }); ok("nobody can sign up as admin through the website", l.s === 400 && l.j.error.code === "invalid_role");
const a1 = await call("GET", "/api/student/records", undefined, admin); ok("an admin cannot use student learning records (403)", a1.s === 403, JSON.stringify(a1.j));
const a2 = await call("PUT", "/api/student/records/codementor-demo-onboarding", { value: "{}" }, admin); ok("an admin cannot write student records (403)", a2.s === 403);

// ---------- legacy accounts (synthetic file shaped like the original server/migrations/001_auth.up.sql) ----------
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cm-legacy-test-")); const legacyPath = path.join(dir, "codementor.db");
const db = new DatabaseSync(legacyPath);
db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, public_id TEXT NOT NULL UNIQUE, email TEXT NOT NULL UNIQUE COLLATE NOCASE, display_name TEXT NOT NULL, role TEXT NOT NULL, age INTEGER, status TEXT NOT NULL DEFAULT 'active', password_hash TEXT NOT NULL, webauthn_user_id TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
const ins = db.prepare("INSERT INTO users (public_id, email, display_name, role, age, status, password_hash, webauthn_user_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)");
const people = [
    { role: "student", email: `legacy-s1-${stamp}@example.test`, name: "Legacy Student One", age: 19, pw: "Legacy#Student1-2026", status: "active" },
    { role: "student", email: `Legacy-S2-${stamp}@Example.Test`, name: "Legacy Student Two", age: null, pw: "Legacy#Student2-2026", status: "suspended" },
    { role: "company", email: `legacy-c1-${stamp}@example.test`, name: "Legacy Company", age: null, pw: "Legacy#Company1-2026", status: "active" },
    { role: "admin", email: `legacy-a1-${stamp}@example.test`, name: "Legacy Admin", age: null, pw: "Legacy#Admin1-2026", status: "active" },
    { role: "student", email: adminEmail, name: "Clash With New Admin", age: 20, pw: "Legacy#Clash-2026", status: "active" },
    { role: "student", email: `legacy-bad-${stamp}@example.test`, name: "Broken Hash", age: 21, pw: null, status: "active" }
];
for (const [i, p] of people.entries()) ins.run(crypto.randomUUID(), p.email, p.name, p.role, p.age, p.status, p.pw ? scrypt(p.pw) : "not-a-hash", crypto.randomBytes(32).toString("base64url"), Date.now() - 86400000 * (i + 1), Date.now());
db.close();
const sha = f => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const before = sha(legacyPath);
r = cli(["--import-legacy-accounts", legacyPath]); ok("dry run: reads 6 accounts and writes nothing", r.code === 0 && /6 accounts read/.test(r.out) && /dry run/i.test(r.out), r.out);
ok("dry run: 3 importable (admin held back, 1 clash, 1 bad hash)", /importable 3/.test(r.out) && /already exists in this database 1/.test(r.out) && /unusable password hash 1/.test(r.out) && /admins held back \(need --include-admins\) 1/.test(r.out), r.out);
ok("dry run: emails are masked in the output", !r.out.includes(people[0].email) && /l\*\*\*@example\.test/.test(r.out), r.out);
l = await call("POST", "/api/auth/login", { email: people[0].email, password: people[0].pw }); ok("dry run created no account", l.s === 401);
r = cli(["--import-legacy-accounts", legacyPath, "--apply"]); ok("--apply alone is refused (personal data needs explicit confirmation)", r.code === 2 && /confirm-personal-data/.test(r.out), r.out);
r = cli(["--import-legacy-accounts", legacyPath, "--apply", "--confirm-personal-data"]); ok("apply + confirmation imports the 3 accounts", r.code === 0 && /imported 3 accounts/.test(r.out), r.out);
const s1 = {}; l = await call("POST", "/api/auth/login", { email: people[0].email, password: people[0].pw, role: "student" }, s1); ok("a legacy student signs in with the SAME password (hash copied, not changed)", l.s === 200 && l.j.user.role === "student" && l.j.user.age === 19, JSON.stringify(l.j));
l = await call("POST", "/api/auth/login", { email: people[2].email, password: people[2].pw, role: "company" }); ok("a legacy company signs in with the same password", l.s === 200 && l.j.user.role === "company", JSON.stringify(l.j));
l = await call("POST", "/api/auth/login", { email: people[1].email.toLowerCase(), password: people[1].pw }); ok("a legacy suspended account stays suspended (403)", l.s === 403 && l.j.error.code === "account_suspended", JSON.stringify(l.j));
l = await call("POST", "/api/auth/login", { email: people[3].email, password: people[3].pw }); ok("the legacy admin was NOT imported without --include-admins", l.s === 401);
l = await call("POST", "/api/auth/login", { email: adminEmail, password: people[4].pw }); ok("the clashing legacy account did not overwrite the existing account", l.s === 401);
l = await call("POST", "/api/auth/login", { email: people[5].email, password: "anything-goes-here" }); ok("the account with an unusable hash was not imported", l.s === 401);
r = cli(["--import-legacy-accounts", legacyPath]); ok("running the import again finds nothing new to import (repeatable)", /importable 0/.test(r.out), r.out);
ok("the legacy file was never modified", sha(legacyPath) === before);
const noCsrf = await call("GET", "/api/student/records", undefined, s1); ok("an imported student can use their own records API (200)", noCsrf.s === 200, JSON.stringify(noCsrf.j));

// ---------- the real original database: dry run only, on a private copy ----------
if (originalDb && fs.existsSync(originalDb)) {
    const beforeOriginal = sha(originalDb);
    r = cli(["--import-legacy-accounts", originalDb]); ok("dry run on the real original database reads its accounts and writes nothing", r.code === 0 && /accounts read/.test(r.out) && /dry run/i.test(r.out), r.out);
    console.log(r.out.split("\n").filter(x => /LEGACY: (\d+ accounts|importable)/.test(x)).join("\n"));
    ok("the original database file is byte-identical afterwards", sha(originalDb) === beforeOriginal);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
