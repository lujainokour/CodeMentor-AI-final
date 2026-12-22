// Extracts the placement banks (read-only) from the ORIGINAL js/placement-banks.js into Data/Sql/placement-seed.json.
// Usage: node tools/extract-placement-seed.cjs <original root> <output json>. Stops with an error instead of guessing.
const fs = require("fs"), vm = require("vm"), path = require("path");
const [root, out] = process.argv.slice(2);
const ctx = { console, Object, Map, Set, URLSearchParams, location: { search: "", pathname: "/x" }, document: {} };
ctx.window = ctx; ctx.cmStorage = { getItem: () => null, activeLanguage: () => "python" }; vm.createContext(ctx);
for (const f of ["js/language-catalog.js", "js/placement-banks.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
const problems = [], banks = [];
for (const bank of ctx.placementBanks.all ? ctx.placementBanks.all() : []) {
    const ids = new Set();
    for (const q of bank.questions) {
        if (!q.id || ids.has(q.id) || !Number.isInteger(q.level) || !q.topic || !Array.isArray(q.options) || q.options.length < 2 || !Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length) problems.push(`${bank.id}: invalid question ${q.id}`);
        ids.add(q.id);
    }
    banks.push({ language: bank.id, version: bank.version, levelCount: bank.levelCount, questions: bank.questions.map(q => ({ id: q.id, level: q.level, topic: q.topic, prompt: q.title, code: q.code ?? null, options: q.options.map(String), correct: q.correct })) });
}
if (!banks.length) problems.push("no placement bank found");
if (problems.length) { console.error("PLACEMENT MISMATCH:\n - " + problems.join("\n - ")); process.exit(2); }
fs.writeFileSync(out, JSON.stringify({ banks }, null, 1));
for (const b of banks) console.log(b.language, "version", b.version, "levels", b.levelCount, "questions", b.questions.length);
