// Reads the ORIGINAL curricula (read-only) and writes the id sets the server uses to refuse records that name
// lessons, tasks or levels which do not exist. Usage: node tools/extract-curriculum-ids.cjs <original root> <output json>
const fs = require("fs"), vm = require("vm"), path = require("path");
const [root, out] = process.argv.slice(2);
const context = { window: {}, console, Object, Map, Set, URLSearchParams, location: { search: "", pathname: "/x" }, document: {} };
context.window = context; vm.createContext(context);
for (const f of ["js/python-lessons.js", "js/python-extension.js", "js/curriculum-registry.js", "js/curricula/python.js", "js/curricula/javascript.js", "js/curricula/lessons-only.js"]) {
    try { vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), context, { timeout: 3000, filename: f }); } catch (e) { console.error("skip", f, e.message); }
}
const result = {};
for (const course of context.curriculumRegistry.all()) {
    result[course.id] = {
        levels: course.levels.map(l => l.id),
        lessons: course.levels.flatMap(l => l.lessons.map(x => x.id)),
        tasks: course.levels.flatMap(l => l.tasks)
    };
}
fs.writeFileSync(out, JSON.stringify(result, null, 1));
for (const [k, v] of Object.entries(result)) console.log(k, "levels", v.levels.length, "lessons", v.lessons.length, "tasks", v.tasks.length);
