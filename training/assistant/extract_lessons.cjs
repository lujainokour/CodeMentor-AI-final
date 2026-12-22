/* Step 1 of the CodeMentor assistant pipeline: read the site's own lesson files and write data/lessons.json.
   The lesson scripts are run in a sandbox with a fake `window`, exactly as the browser would load them.
   Practice solutions are never copied: the assistant must give hints, not solutions. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const js = path.join(__dirname, "../../src/CodeMentorAI.Mvc/wwwroot/js");
const registered = {}; const window = { curriculumRegistry: { register: c => { registered[c.id] = c; } } }; const ctx = vm.createContext({ window, console, document: { currentScript: null } });
const files = ["python-lessons.js", "curricula/python.js", "curricula/javascript.js", "curricula/lessons-only.js",
  ...fs.readdirSync(path.join(js, "lesson-depth")).map(f => "lesson-depth/" + f)];
for (const f of files) { try { vm.runInContext(fs.readFileSync(path.join(js, f), "utf8"), ctx, { filename: f }); } catch (e) { console.warn("skip", f, e.message); } }

const NAMES = { python: "Python", javascript: "JavaScript", java: "Java", csharp: "C#", cpp: "C++", typescript: "TypeScript", c: "C", php: "PHP", ruby: "Ruby" };
const chunks = []; const seen = new Set();
const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const add = c => { const key = c.language + ":" + c.lessonId; if (seen.has(key)) { const old = chunks.find(x => x.language + ":" + x.lessonId === key); old.text = clean(old.text + " " + c.text); old.mistakes.push(...c.mistakes); old.keyPoints.push(...c.keyPoints); return; } seen.add(key); chunks.push(c); };

// Curricula: title, paragraphs, quiz explanation (never the correct option index).
const registry = registered;
for (const [langId, course] of Object.entries(registry)) {
  const levels = course.levels || course;
  for (const level of Array.isArray(levels) ? levels : Object.values(levels)) for (const l of level?.lessons || []) {
    if (!l?.id) continue;
    add({ language: NAMES[langId] || langId, langId, lessonId: l.id, title: clean(l.title), goal: clean(l.conceptTitle || l.objectives?.[0]),
      text: clean([...(l.paragraphs || [l.intro])].join(" ")), keyPoints: [], mistakes: [], example: l.code ? { code: String(l.code), output: String(l.output ?? "") } : null });
  }
}
// Lesson depth: paragraphs, key points, mistakes (wrong code + why). practice.solution is skipped on purpose.
for (const [langKey, lessons] of Object.entries(window.lessonDepth || {})) {
  const langId = langKey.replace(/-advanced$/, "");
  for (const [lessonId, d] of Object.entries(lessons)) add({ language: NAMES[langId] || langId, langId, lessonId, title: clean(d.title || lessonId.replace(/-/g, " ")), goal: "",
    text: clean((d.paragraphs || []).join(" ")), keyPoints: (d.keyPoints || []).map(clean),
    mistakes: (d.mistakes || []).map(m => ({ title: clean(m.title), wrong: String(m.wrong || ""), why: clean(m.why), fix: clean(m.fix || m.right || "") })),
    example: d.examples?.[0] ? { code: String(d.examples[0].code), output: String(d.examples[0].output ?? "") } : null });
}
for (const c of chunks) { c.id = `${c.langId}:${c.lessonId}`; c.url = `pages/student/lesson.html?lesson=${encodeURIComponent(c.lessonId)}`; if (!c.title) c.title = c.lessonId.replace(/-/g, " "); }
fs.writeFileSync(path.join(__dirname, "data/lessons.json"), JSON.stringify(chunks, null, 1));
const by = chunks.reduce((m, c) => (m[c.language] = (m[c.language] || 0) + 1, m), {});
console.log(`lessons.json: ${chunks.length} lesson chunks, ${chunks.reduce((n, c) => n + c.mistakes.length, 0)} mistakes`, by);
