// Reads the ORIGINAL database/schema.sql (read-only) and writes the SQL assets used by the BusinessRules migration:
//   01_checks.sql          every CHECK constraint, as ALTER TABLE ... ADD CONSTRAINT
//   02_programmability.sql views, functions, procedures, triggers (PART 2, unchanged)
const fs = require("fs"), path = require("path");
const src = process.argv[2], out = process.argv[3];
const lines = fs.readFileSync(src, "utf8").split(/\r?\n/);
const p2 = lines.findIndex(l => l.startsWith("-- ===== PART 2"));
const part1 = lines.slice(0, p2), part2 = lines.slice(p2);
const checks = []; let table = null;
for (const l of part1) {
    const t = l.match(/^CREATE TABLE dbo\.\[(\w+)\]/); if (t) { table = t[1]; continue; }
    const c = l.match(/^\s*CONSTRAINT \[(\w+)\] CHECK (\(.*\))\s*,?\s*$/);
    if (c && table) checks.push(`ALTER TABLE dbo.[${table}] ADD CONSTRAINT [${c[1]}] CHECK ${c[2].replace(/,\s*$/, "")};\nGO`);
}
fs.writeFileSync(path.join(out, "01_checks.sql"), checks.join("\n") + "\n");
fs.writeFileSync(path.join(out, "02_programmability.sql"), part2.join("\n"));
console.log("checks", checks.length, "part2 lines", part2.length);
