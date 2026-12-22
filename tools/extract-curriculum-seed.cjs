// Extracts the COMPLETE curriculum (read-only) from the original project's own files into a JSON seed:
// every level, lesson, lesson check, level quiz, answer key, coding task, test case, hint, in the original order.
// Usage: node tools/extract-curriculum-seed.cjs <original root> <output json>
// It stops with an error (instead of guessing) when the curriculum does not fit the SQL schema.
const fs = require("fs"), vm = require("vm"), path = require("path");
const [root, out] = process.argv.slice(2);
const ctx = { console, Object, Map, Set, URLSearchParams, location: { search: "", pathname: "/x" }, document: {} };
ctx.window = ctx; ctx.cmStorage = { getItem: () => null, activeLanguage: () => "python" }; vm.createContext(ctx);
for (const f of ["js/language-catalog.js", "js/python-lessons.js", "js/python-extension.js", "js/curriculum-registry.js", "js/curricula/python.js", "js/curricula/javascript.js", "js/curricula/lessons-only.js"])
    vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { timeout: 3000, filename: f });

const problems = [];
const need = (cond, message) => { if (!cond) problems.push(message); };
const text = (v) => (v == null ? "" : String(v));

const languages = ctx.languageCatalog.entries.map(e => ({ slug: e.id, name: e.name, description: e.description || "", ready: Boolean(e.builtInContent) }));
const courses = [];
for (const course of ctx.curriculumRegistry.all()) {
    const prefix = course.id === "python" ? "" : course.id + ":";           // same convention as the browser storage keys
    const lessonIds = new Set(course.levels.flatMap(l => l.lessons.map(x => x.id)));
    const levels = course.levels.map(level => {
        need(level.lessons.length === 4 && level.quiz.length === 4, `${course.id} level ${level.id}: expected 4 lessons and 4 quiz questions`);
        return {
            id: level.id, title: level.title, description: text(level.goal || level.title),
            objectives: level.lessons.map(x => text(x.conceptTitle || x.title)),
            lessons: level.lessons.map(x => {
                need(Array.isArray(x.options) && x.options.length === 3 && Number.isInteger(x.correct) && x.correct >= 0 && x.correct < x.options.length, `${course.id}/${x.id}: lesson check needs 3 options and a valid key`);
                return {
                    id: x.id, title: x.title, summary: text(x.intro), body: (x.paragraphs || []).join("\n\n"), exampleCode: text(x.code), preparedOutput: text(x.output),
                    minutes: x.minutes, conceptTitle: text(x.conceptTitle),
                    check: { prompt: text(x.question), code: null, options: x.options.map(String), correct: x.correct, explanation: x.explanation == null ? null : String(x.explanation) }
                };
            }),
            quiz: level.quiz.map((q, i) => {
                need(q.options.length === 3 && Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 3, `${course.id} level ${level.id} quiz ${i + 1}: needs 3 options and a valid key`);
                return { prompt: text(q.question), code: q.code == null ? null : String(q.code), options: q.options.map(String), correct: q.correct, explanation: q.explanation == null ? null : String(q.explanation), topic: level.lessons[i].id };
            }),
            tasks: level.tasks.map((id, order) => {
                const t = course.tasks[id];
                const topics = Array.isArray(t.topics) ? t.topics : (t.topic ? [t.topic] : []);
                need(topics.length > 0 && topics.every(x => lessonIds.has(x)), `${course.id}/${id}: task topics must be lessons of the course (${JSON.stringify(topics)})`);
                for (const field of ["title", "description", "starter", "solution", "explanation", "output"]) need(typeof t[field] === "string" && t[field].length > 0, `${course.id}/${id}: task field "${field}" is missing`);
                need(typeof t.input === "string", `${course.id}/${id}: task input is missing`);
                need(Array.isArray(t.requirements) && t.requirements.length > 0, `${course.id}/${id}: task requirements are missing`);
                need(Array.isArray(t.tests) && t.tests.length > 0 && t.tests.every(c => typeof c.input === "string" && typeof c.output === "string"), `${course.id}/${id}: task tests need input and output`);
                need(Array.isArray(t.hints) && t.hints.length > 0, `${course.id}/${id}: task hints are missing`);
                return {
                    id, code: prefix + id, kind: id === course.projectTask ? "FinalProject" : "Exercise", order: order + 1, title: t.title, description: t.description,
                    requirements: t.requirements.map((s, j) => `${j + 1}. ${s}`).join("\n"), input: t.input, output: t.output, starter: t.starter, solution: t.solution, explanation: t.explanation,
                    verify: t.verify == null ? null : String(t.verify), tests: t.tests.map(c => ({ input: c.input, output: c.output })), hints: (t.hints || []).map(String), topics
                };
            })
        };
    });
    courses.push({ language: course.id, slug: course.id + "-core", title: course.name + " learning path", description: `${levels.length} assessed levels from the active application.`, projectTask: course.projectTask || null, levels });
}
if (problems.length) { console.error("CURRICULUM / SCHEMA MISMATCH:\n - " + problems.join("\n - ")); process.exit(2); }
fs.writeFileSync(out, JSON.stringify({ languages, courses }, null, 1));
for (const c of courses) console.log(c.language, "levels", c.levels.length, "lessons", c.levels.reduce((n, l) => n + l.lessons.length, 0), "quiz questions", c.levels.reduce((n, l) => n + l.quiz.length, 0), "tasks", c.levels.reduce((n, l) => n + l.tasks.length, 0), "test cases", c.levels.reduce((n, l) => n + l.tasks.reduce((m, t) => m + t.tests.length, 0), 0));
console.log("languages", languages.length, languages.map(l => l.slug + (l.ready ? "" : "(soon)")).join(" "));
