/*
 * Voice agent for every signed-in student (Gemini configured on the server). Blind students get it as their main way to use the site.
 * A full-screen call: the student talks, Gemini Live answers by voice and operates the site for them through tools
 * (open lessons and exercises, read/write/run/submit code). The site runs in a same-origin frame under the call screen,
 * so the call survives page changes. The API key never reaches the browser: the server mints a single-use token.
 * Precision rules: the microphone is muted while the assistant speaks (no self-interruption), Escape interrupts it,
 * captions, status and page changes follow the sound the student actually hears, not the moment data arrives,
 * tools only act inside this site, and submitting an exercise needs the student's spoken confirmation (system instruction).
 */
(function (root) {
    'use strict';

    /* ---------- Pure helpers (tested in tools/voice-agent.test.cjs) ---------- */
    function floatToPcm16Base64(samples) {
        const bytes = new Uint8Array(samples.length * 2), view = new DataView(bytes.buffer);
        for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i] || 0)); view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
        let text = ''; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(text);
    }
    function pcm16Base64ToFloat(data) {
        const text = atob(data), out = new Float32Array(text.length >> 1);
        for (let i = 0; i < out.length; i++) { let v = text.charCodeAt(i * 2) | (text.charCodeAt(i * 2 + 1) << 8); if (v >= 0x8000) v -= 0x10000; out[i] = v / 0x8000; }
        return out;
    }
    const fold = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    /** Best lesson for a spoken title: exact id, then the most shared words. Returns null when nothing matches reasonably. */
    function matchLesson(lessons, query) {
        const q = fold(query); if (!q) return null;
        const exact = lessons.find(l => fold(l.id) === q || fold(l.title) === q); if (exact) return exact;
        const words = q.split(' ').filter(w => w.length > 1); let best = null, score = 0;
        for (const l of lessons) { const t = ' ' + fold(l.title) + ' ' + fold(l.id) + ' '; const s = words.filter(w => t.includes(w)).length / words.length; if (s > score) { score = s; best = l; } }
        return score >= 0.5 ? best : null;
    }
    const pages = {
        dashboard: 'dashboard', learning_path: 'learning-path', progress: 'progress', practice: 'practice', code_editor: 'workspace',
        study_plan: 'study-plan', final_project: 'project', badge: 'certificates', ai_mentor: 'mentor', my_bookings: 'requests', teach_a_session: 'mentor-studio',
        portfolio: 'local-portfolio', virtual_internship: 'virtual-internship', jobs_and_training: 'career', company_inbox: 'messages', profile: 'profile', plans: 'subscription',
        community: '/pages/services/community.html', tutoring: '/pages/services/peer-mentoring.html', student_showcase: '/pages/services/showcase.html', student_services: '/pages/services/freelance-services.html', languages: '/pages/public/languages.html'
    };
    /** Spoken call commands, in Arabic or English. Only short, direct requests count: a question about the call is not a command. */
    function callCommand(text) {
        const q = ' ' + fold(text) + ' ';
        if (q.trim().split(' ').length > 9 || /[?؟]/.test(text) || / (كيف|ليش|لماذا|شو|هل|لا|ما|مش|how|why|what|when|can i|do not|don t|dont|not) /.test(q)) return null;
        if (/ (انهي|انه|انهاء|خلص|خلصي|سكر|سكري|اقفل|اقفلي|قفل|قفلي|اغلق|اغلقي|وقف|وقفي|طفي|اطفي) (لي )?(ال)?(مكالمه|اتصال|كول) /.test(q)
            || / (طفي|اطفي|اطفئ|سكر|سكري|اقفل|اقفلي|اغلق|اغلقي) (ال)?(مايك|ميكروفون|مايكروفون|ميك) /.test(q)
            || / (end|stop|close|finish|terminate) (the |this |my )?(voice )?call | hang up | (turn|switch) off (the |my )?(mic|microphone) | turn (the |my )?(mic|microphone) off /.test(q)) return 'end';
        if (/ (اكتم|اكتمي|كتم) (لي )?(ال)?(مايك|ميكروفون|مايكروفون|ميك|صوتي) /.test(q) || / mute (me|(the |my )?(mic|microphone)) /.test(q)) return 'mute';
        return null;
    }
    /** The part of a reply that has been heard so far, cut at a word end: `played` of `total` seconds of its sound. */
    function heardText(text, played, total, complete) {
        if (!text || !(total > 0) || !(played > 0)) return '';
        const ratio = Math.min(1, played / total); if (ratio >= 1 && complete) return text;
        const end = text.indexOf(' ', Math.floor(text.length * ratio)); return end < 0 ? text : text.slice(0, end);
    }
    const SENSITIVE = /\b(pay|checkout|buy|subscribe|delete|remove|log ?out|sign ?out|reset|submit|send|apply|publish|book|cancel)\b/i;
    const S = 'STRING', O = 'OBJECT', I = 'INTEGER', B = 'BOOLEAN';
    const tools = [
        { name: 'navigate', description: 'Open a main page of the site.', parameters: { type: O, properties: { destination: { type: S, enum: Object.keys(pages) } }, required: ['destination'] } },
        { name: 'go_back', description: 'Return to the page that was open before this one.' },
        { name: 'scroll_page', description: 'Scroll the page so the student sees another part: up, down, top, bottom, or to a heading by its text.', parameters: { type: O, properties: { to: { type: S } }, required: ['to'] } },
        { name: 'list_lessons', description: 'List the lessons and exercises of the current course with their ids and titles.' },
        { name: 'open_lesson', description: 'Open a lesson by id or spoken title.', parameters: { type: O, properties: { lesson: { type: S } }, required: ['lesson'] } },
        { name: 'open_exercise', description: 'Open a coding exercise by id or spoken title.', parameters: { type: O, properties: { exercise: { type: S } }, required: ['exercise'] } },
        { name: 'get_page', description: 'Read the current page: title, headings, main text, buttons, code and output.' },
        { name: 'click', description: 'Press a button or link on the current page by its visible label. For anything that sends, pays, books, deletes, resets or signs out, first ask the student, then call it with confirmed true.', parameters: { type: O, properties: { label: { type: S }, confirmed: { type: B } }, required: ['label'] } },
        { name: 'fill_field', description: 'Type a value into a form field, or choose an option, by the label of the field. Never for passwords or card details.', parameters: { type: O, properties: { field: { type: S }, value: { type: S } }, required: ['field', 'value'] } },
        { name: 'end_call', description: 'Hang up and close the call. Use it as soon as the student asks to end, close or finish the call, to turn off the microphone, or says goodbye. Say one short goodbye first. Never only go silent.' },
        { name: 'mute_microphone', description: 'Mute the microphone while the call stays open, only when the student asks to be muted for a while. Tell them first that the M key or the Unmute button turns it back on.' },
        { name: 'set_code', description: 'Replace the code in the editor with code the student dictated.', parameters: { type: O, properties: { code: { type: S } }, required: ['code'] } },
        { name: 'insert_text', description: 'Insert text at the cursor in the code editor.', parameters: { type: O, properties: { text: { type: S } }, required: ['text'] } },
        { name: 'go_to_line', description: 'Move the editor cursor to a line and return that line.', parameters: { type: O, properties: { line: { type: I } }, required: ['line'] } },
        { name: 'run_code', description: 'Run the code in the editor and return the output or error.' },
        { name: 'train_camera', description: 'Train camera hints on this learner (camera must be on). Run the steps in order: neutral, nod, shake, confused, upset, then finish. Before each step tell the learner what to do (neutral: look at the screen and stay still; nod: nod yes a few times; shake: shake your head no a few times; confused: make the face you make when you do not understand; upset: make a frustrated face) and that they do it between the two beeps. finish measures how well each move is recognised and saves the result.', parameters: { type: O, properties: { step: { type: S, enum: ['neutral', 'nod', 'shake', 'confused', 'upset', 'finish', 'reset'] } }, required: ['step'] } },
        { name: 'camera', description: 'Turn camera hints on or off when the student asks (for example: turn on the camera, can you see me?). With camera hints on you receive short notes when the student nods, shakes their head or looks unsure. You never see images.', parameters: { type: O, properties: { on: { type: B } }, required: ['on'] } },
        { name: 'explain_error', description: 'Use when the student asks what is wrong, where the error is or why the code fails. Runs the code if needed, then returns the error type and message, the failing line number with its exact text, the numbered lines around it, and moves the editor cursor to that line.' },
        { name: 'submit_exercise', description: 'Submit the exercise for checking (only after the student confirmed) and return the result.' }
    ];
    // Finds the error and the student's own failing line in Python tracebacks and C# compiler or runtime output.
    const ERROR_HINT = /Traceback|Error\b|Exception|error CS\d{4}|line \d+/;
    function locateError(text) {
        const raw = String(text || '').replace(/\r\n/g, '\n').trim();
        if (!raw || !ERROR_HINT.test(raw)) return null;
        const lines = raw.split('\n').map(x => x.trimEnd()).filter(Boolean);
        const cs = raw.match(/\((\d+),(\d+)\)\s*:\s*error\s+(CS\d{4})\s*:\s*(.+)/);
        if (cs) return { type: cs[3], message: cs[4].trim(), line: Number(cs[1]), column: Number(cs[2]) };
        let type = 'Error', message = lines[lines.length - 1];
        for (let i = lines.length - 1; i >= 0; i--) {
            const m = lines[i].match(/^\s*(?:Unhandled exception\.\s*)?([A-Za-z_.]*(?:Error|Exception|Interrupt|Exit))\s*:?\s*(.*)$/);
            if (m) { type = m[1].split('.').pop(); message = m[2] || message; break; }
        }
        const own = [...raw.matchAll(/File "<exec>", line (\d+)/g)].map(m => Number(m[1]));
        const any = [...raw.matchAll(/(?:line |:line )(\d+)/g)].map(m => Number(m[1]));
        const line = own.length ? own[own.length - 1] : any.length ? any[any.length - 1] : null;
        const caret = raw.match(/\n(\s*)\^+/);
        return { type, message: String(message).trim().slice(0, 300), line, column: null, pointer: caret ? caret[1].length : null };
    }
    function codeContext(code, line, around = 2) {
        const all = String(code || '').replace(/\r\n/g, '\n').split('\n');
        if (!(line >= 1 && line <= all.length)) return null;
        const from = Math.max(1, line - around), to = Math.min(all.length, line + around);
        return { line, text: all[line - 1], lines: all.slice(from - 1, to).map((x, i) => ({ number: from + i, text: x, failing: from + i === line })), totalLines: all.length };
    }
    const api = { callCommand, heardText, pages, floatToPcm16Base64, pcm16Base64ToFloat, matchLesson, fold, tools, locateError, codeContext };
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (!root.document) return;
    // Inside the call screen's frame the page is driven by the agent: no second voice panel there.
    if (root.top !== root && root.top.cmVoiceAgent) return;

    /* ---------- Browser ---------- */
    const prefs = () => root.cmAccessibility?.preferences();
    const ar = () => prefs()?.interactionLanguage === 'ar';
    const t = (en, a) => ar() && a ? a : en;
    const blindMode = () => prefs()?.learningMode === 'accessible' && prefs()?.narrationEnabled === true;
    // Every signed-in student can call the assistant. The learning mode only changes how it talks and what the call screen shows.
    const eligible = () => root.cmAccessibility?.confirmed() === true && (root.cmAccessibility.role?.() ?? 'student') === 'student';
    let voiceTrigger, voiceMenu, dialogWatch, shell, frame, statusEl, logEl, ws, micCtx, micStream, playCtx, playAt = 0, sources = [], speaking = false, ended = true, handle = null, csrf = null, provider = null, muteUntil = 0, callId = 0;
    let captionEl = null, muteButton = null, muted = false, ticker = 0, ending = false;

    const node = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
    function setStatus(state, en, a) { if (!shell) return; shell.dataset.state = state; if (statusEl.textContent !== en) statusEl.textContent = en; }   // the call screen is English like the rest of the site
    function log(who, text) { if (!text) return; const p = node('p'); p.append(node('strong', who + ': '), node('span', text)); p.lastChild.dir = 'auto'; logEl.append(p); while (logEl.childElementCount > 40) logEl.firstElementChild.remove(); logEl.scrollTop = logEl.scrollHeight; }
    async function session() { const s = await (await fetch('/api/auth/status', { credentials: 'same-origin', cache: 'no-store' })).json(); csrf = s.csrfToken; if (!s.user) throw Error('signed out'); return s; }

    /* ----- Page access (inside the frame) ----- */
    const doc = () => frame.contentDocument, win = () => frame.contentWindow;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    /** Resolves when the page has stopped changing for `quiet` ms (or after `max`), so what we read is what the student has in front of them. */
    function settled(quiet = 400, max = 4000) {
        return new Promise(resolve => {
            let d; try { d = doc(); } catch { } if (!d?.documentElement) { setTimeout(resolve, quiet); return; }
            let timer; const finish = () => { clearTimeout(timer); clearTimeout(limit); watch.disconnect(); resolve(); };
            const watch = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(finish, quiet); });
            const limit = setTimeout(finish, max); timer = setTimeout(finish, quiet);
            watch.observe(d.documentElement, { childList: true, subtree: true, characterData: true });
        });
    }
    /** Starts listening before the action, so a page that loads fast is never missed. */
    function nextLoad() {
        const target = frame, state = { loaded: false };
        state.promise = new Promise(resolve => {
            const done = () => { clearTimeout(limit); target.removeEventListener('load', done); state.loaded = true; keepFocus(); settled().then(resolve); };
            const limit = setTimeout(() => { target.removeEventListener('load', done); resolve(); }, 12000);
            target.addEventListener('load', done);
        });
        return state;
    }
    const visited = [];
    async function go(path) {
        const load = nextLoad(); frame.src = path; await load.promise;
        const page = pageSummary();
        return !page.error && !page.text.trim() && !page.headings.length ? { error: 'this page is not available on the site right now' } : page;
    }
    function editor() { const d = doc(); return ['#code-editor', '#topic-exercise-code', '#depth-try-code'].map(s => d.querySelector(s)).find(e => e && !e.closest('[hidden]')) || null; }
    function outputText() { const e = editor(), d = doc(); const id = { 'code-editor': 'program-output', 'topic-exercise-code': 'topic-exercise-output', 'depth-try-code': 'depth-try-output' }[e?.id]; return (d.getElementById(id || 'lesson-output')?.innerText || '').trim(); }
    function visible(el) { return !!el && !el.closest('[hidden],[aria-hidden=true]') && el.getClientRects().length > 0; }
    const fillable = x => !x.disabled && !x.readOnly && !['password', 'hidden', 'file', 'submit', 'button', 'reset', 'image'].includes(x.type) && !/^cc-|card|cvc|cvv/i.test((x.autocomplete || '') + ' ' + (x.name || ''));
    const fieldName = x => (x.labels?.[0]?.innerText || x.getAttribute('aria-label') || x.placeholder || x.name || '').trim().slice(0, 80);
    function pageSummary() {
        const d = doc(); if (!d) return { error: 'page not loaded' };
        const main = d.querySelector('main') || d.body;
        const headings = [...main.querySelectorAll('h1,h2,h3')].filter(visible).map(h => h.innerText.trim()).filter(Boolean).slice(0, 15);
        const buttons = [...main.querySelectorAll('button,a[href]')].filter(visible).map(b => (b.innerText || b.getAttribute('aria-label') || '').trim()).filter(x => x && x.length < 60);
        const e = editor();
        const fields = [...main.querySelectorAll('input,select,textarea')].filter(x => visible(x) && fillable(x) && x !== e).map(fieldName).filter(Boolean).slice(0, 20);
        return { fields, title: d.title, path: win().location.pathname + win().location.search, headings, text: (main.innerText || '').replace(/\n{2,}/g, '\n').slice(0, 3500), buttons: [...new Set(buttons)].slice(0, 40), code: e ? e.value.slice(0, 4000) : null, output: e ? outputText().slice(0, 1500) : null };
    }
    function catalog() {
        const w = win(), d = doc(), lessons = [], exercises = [];
        const cur = w.activeCurriculum || w.pythonCurriculum || w.csharpCurriculum;
        for (const l of cur?.allLessons || []) if (l?.id) lessons.push({ id: String(l.id), title: l.title || String(l.id) });
        for (const lv of cur?.levels || []) for (const x of lv.tasks || []) { const tid = String(x?.id || x); if (!exercises.some(e => e.id === tid)) exercises.push({ id: tid, title: x?.title || tid.replace(/-/g, ' ') }); }
        for (const m of cur?.modules || []) {
            for (const l of m.lessons || []) if (l?.id && !lessons.some(x => x.id === String(l.id))) lessons.push({ id: String(l.id), title: l.title || String(l.id), module: m.title });
            for (const x of m.tasks || []) exercises.push({ id: String(x.id || x), title: x.title || String(x.id || x).replace(/-/g, ' '), module: m.title });
        }
        for (const a of d.querySelectorAll('a[href*="lesson.html?lesson="],a[href*="workspace.html?task="]')) {
            const u = new URL(a.href), lesson = u.searchParams.get('lesson'), task = u.searchParams.get('task'), title = a.innerText.trim() || lesson || task;
            if (lesson && !lessons.some(l => l.id === lesson)) lessons.push({ id: lesson, title }); if (task && !exercises.some(x => x.id === task)) exercises.push({ id: task, title });
        }
        return { lessons, exercises };
    }
    /** Presses Run or Submit and waits for the real end of the run: the page keeps the button disabled until its result is on screen. */
    async function runAndWait(button) {
        const target = doc(), note = () => (target.getElementById('workspace-message')?.innerText || '').trim().slice(0, 300);
        button.click(); const started = button.disabled, until = performance.now() + 60000;
        while (button.disabled && button.isConnected && performance.now() < until) await sleep(80);
        if (doc() !== target) { await settled(); return { page_changed: true, page: pageSummary() }; }
        if (button.disabled) return { still_running: true, output: outputText().slice(0, 2000), message: note() };
        if (!started) return { ran: false, message: note() || 'the page did not start the run' };
        await settled(150, 1000);
        return { output: outputText().slice(0, 2000), message: note(), result: (target.getElementById('attempt-result')?.innerText || '').trim().slice(0, 600) };
    }

    // A head shake is a firm "no": for a few seconds after one, nothing that changes the page or the code may run,
    // even if the speech was heard as "yes". The mentor must ask again first.
    const ACTIONS = new Set(['go_back', 'fill_field', 'navigate', 'open_lesson', 'open_exercise', 'click', 'set_code', 'insert_text', 'run_code', 'submit_exercise']);
    let lastShake = -1e9;
    async function runTool(name, args = {}) {
        if (ACTIONS.has(name) && performance.now() - lastShake < 10000) return { error: 'blocked: the learner shook their head (no) a moment ago. Do not do this. Stop, and ask them what they would like instead.' };
        // The page moves when the student has heard the sentence that announces it, not in the middle of it.
        if (ACTIONS.has(name)) await drained(5000);
        try {
            switch (name) {
                case 'navigate': { const to = Object.hasOwn(pages, args.destination) && pages[args.destination]; return to ? await go(to.startsWith('/') ? to : '/pages/student/' + to + '.html') : { error: 'unknown destination' }; }
                case 'go_back': { if (visited.length < 2) return { error: 'there is no earlier page in this call' }; visited.pop(); return await go(visited.pop()); }
                case 'scroll_page': {
                    const w = win(), d = doc(), to = fold(args.to), step = w.innerHeight * 0.8;
                    if (to === 'top') w.scrollTo(0, 0); else if (to === 'bottom') w.scrollTo(0, d.documentElement.scrollHeight); else if (to === 'up') w.scrollBy(0, -step); else if (to === 'down') w.scrollBy(0, step);
                    else { const h = to && [...d.querySelectorAll('h1,h2,h3,h4,summary,legend')].filter(visible).find(x => fold(x.innerText).includes(to)); if (!h) return { error: 'no heading with that text' }; h.scrollIntoView({ block: 'start' }); return { at: h.innerText.trim() }; }
                    await sleep(150); return { at: Math.round(100 * w.scrollY / Math.max(1, d.documentElement.scrollHeight - w.innerHeight)) + '% of the page' };
                }
                case 'fill_field': {
                    const want = fold(args.field), all = [...doc().querySelectorAll('input,select,textarea')].filter(x => visible(x) && fillable(x));
                    const x = want && (all.find(f => fold(fieldName(f)) === want) || all.find(f => fold(fieldName(f)).includes(want)));
                    if (!x) return { error: 'no field with that label', fields: all.map(fieldName).filter(Boolean) };
                    const value = String(args.value ?? '');
                    if (x.type === 'checkbox' || x.type === 'radio') { const on = !/^(no|false|off|0|لا)$/i.test(value.trim()); if (x.checked !== on) x.click(); return { field: fieldName(x), checked: x.checked }; }
                    if (x.tagName === 'SELECT') { const o = [...x.options].find(o => fold(o.text) === fold(value)) || [...x.options].find(o => fold(value) && fold(o.text).includes(fold(value))); if (!o) return { error: 'no such option', options: [...x.options].map(o => o.text) }; x.value = o.value; }
                    else x.value = value;
                    for (const type of ['input', 'change']) x.dispatchEvent(new (win().Event)(type, { bubbles: true }));
                    await settled(200, 1500); return { field: fieldName(x), value: x.tagName === 'SELECT' ? x.selectedOptions[0]?.text : x.value };
                }
                case 'end_call': ending = true; hangUpWhenHeard(); return { ending: true };
                case 'mute_microphone': await drained(6000); setMuted(true); return { microphone: 'muted', turn_on_with: 'the M key or the Unmute button' };
                case 'list_lessons': { let c = catalog(); if (!c.lessons.length) { await go('/pages/student/learning-path.html'); c = catalog(); } return { lessons: c.lessons.slice(0, 60), exercises: c.exercises.slice(0, 40) }; }
                case 'open_lesson': { let c = catalog(); if (!c.lessons.length) { await go('/pages/student/learning-path.html'); c = catalog(); } const l = matchLesson(c.lessons, args.lesson); return l ? await go('/pages/student/lesson.html?lesson=' + encodeURIComponent(l.id)) : { error: 'no lesson matches', lessons: c.lessons.slice(0, 40).map(x => x.title) }; }
                case 'open_exercise': { let c = catalog(); if (!c.exercises.length) { await go('/pages/student/learning-path.html'); c = catalog(); } const x = matchLesson(c.exercises, args.exercise) || (/^[a-z0-9-]+$/.test(args.exercise || '') ? { id: args.exercise } : null); return x ? await go('/pages/student/workspace.html?task=' + encodeURIComponent(x.id)) : { error: 'no exercise matches', exercises: c.exercises.map(e => e.title) }; }
                case 'get_page': return pageSummary();
                case 'click': {
                    const want = fold(args.label); const items = [...doc().querySelectorAll('button,a[href],[role=button],summary')].filter(visible);
                    const el = items.find(b => fold(b.innerText || b.getAttribute('aria-label')) === want) || items.find(b => fold(b.innerText || b.getAttribute('aria-label')).includes(want));
                    if (!el || el.disabled) return { error: 'no enabled button or link with that label' };
                    const name = (el.innerText || el.getAttribute('aria-label') || '').trim();
                    if (SENSITIVE.test(name) && args.confirmed !== true) return { error: 'needs confirmation: ask the student if they want to press "' + name + '", and only after a clear yes call click again with confirmed true' };
                    const w = win(), link = el.closest('a[href]'), url = link && new URL(link.href, w.location.href);
                    if (url && url.origin !== w.location.origin) return { error: 'that link leaves CodeMentor, so it cannot be opened during the call' };
                    if (link) link.target = '_self';
                    let leaving = false, cancelled = false;
                    w.addEventListener('pagehide', () => { leaving = true; }, { once: true });
                    w.addEventListener('click', e => { cancelled = e.defaultPrevented; }, { once: true });
                    const load = nextLoad(); el.click();
                    const newPage = url && !cancelled && url.href.split('#')[0] !== w.location.href.split('#')[0];
                    if (newPage) await load.promise;
                    else { await sleep(300); await settled(400, 2500); if (leaving || load.loaded) await load.promise; }
                    return { clicked: name, page: pageSummary() };
                }
                case 'set_code': case 'insert_text': {
                    const e = editor(); if (!e) return { error: 'no code editor on this page' }; if (e.readOnly || e.disabled) return { error: 'editor is read only' };
                    if (name === 'set_code') e.value = String(args.code || ''); else e.setRangeText(String(args.text || ''), e.selectionStart, e.selectionEnd, 'end');
                    e.dispatchEvent(new Event('input', { bubbles: true })); return { code: e.value.slice(0, 4000) };
                }
                case 'go_to_line': {
                    const e = editor(); if (!e) return { error: 'no code editor on this page' }; const lines = e.value.split('\n'), n = Number(args.line);
                    if (!(n >= 1 && n <= lines.length)) return { error: 'line does not exist', lines: lines.length };
                    const at = lines.slice(0, n - 1).reduce((s, x) => s + x.length + 1, 0); e.focus(); e.setSelectionRange(at, at); return { line: n, text: lines[n - 1] };
                }
                case 'run_code': case 'submit_exercise': {
                    const e = editor(); if (!e) return { error: 'no code editor on this page' };
                    const id = name === 'run_code' ? { 'code-editor': '#run-code', 'topic-exercise-code': '#topic-exercise-run', 'depth-try-code': '#depth-try-run' }[e.id] : '#submit-code';
                    const b = doc().querySelector(id); if (!b || b.disabled) return { error: 'not available on this page' };
                    return await runAndWait(b);
                }
                case 'camera': return await setCamera(args.on !== false);
                case 'train_camera': return await trainCamera(args.step);
                case 'explain_error': {
                    const e = editor(); if (!e) return { error: 'no code editor on this page' };
                    let output = outputText(), result = (doc().getElementById('attempt-result')?.innerText || '').trim();
                    if (!locateError(output)) {   // nothing to explain yet: run the current code first
                        const run = doc().querySelector({ 'code-editor': '#run-code', 'topic-exercise-code': '#topic-exercise-run', 'depth-try-code': '#depth-try-run' }[e.id]);
                        if (run && !run.disabled) { const r = await runAndWait(run); if (r.still_running || r.ran === false) return { error: r.still_running ? 'the code is still running' : r.message }; output = r.output || ''; result = r.result || result; }
                    }
                    const found = locateError(output);
                    if (!found) return { error_found: false, output: output.slice(0, 1200), result: result.slice(0, 600), note: 'The code ran without an error message. If the student expected something else, compare this output with what the exercise asks for.' };
                    track('error_explained', found.type);
                    const where = found.line ? codeContext(e.value, found.line) : null;
                    if (where) { const at = e.value.split('\n').slice(0, found.line - 1).reduce((s, x) => s + x.length + 1, 0); e.setSelectionRange(at, at); }
                    return { error_found: true, type: found.type, message: found.message, line: found.line, column: found.column ?? (found.pointer != null ? found.pointer + 1 : null), failing_line: where?.text ?? null, nearby_lines: where?.lines ?? [], total_lines: where?.totalLines ?? e.value.split('\n').length, raw_error: output.slice(0, 900) };
                }
            }
            return { error: 'unknown tool' };
        } catch (error) { return { error: String(error?.message || error).slice(0, 300) }; }
    }

    /* ----- Audio ----- */
    // The assistant sends sound faster than it is heard. Each reply keeps its place on the audio clock, and captions, the status
    // line and the log are drawn from that clock, so they always match the voice.
    let turns = [], turn = null, dropAudio = false, dropText = false, toolsRunning = 0, thinking = false;
    const filling = () => { if (!turn) { turn = { text: '', start: null, duration: 0, shown: '', complete: false }; turns.push(turn); } return turn; };
    const playedOf = t => t.start === null ? 0 : Math.max(0, Math.min(t.duration, playCtx.currentTime - t.start));
    function caption(text) { if (captionEl && captionEl.textContent !== text) captionEl.textContent = text; }
    function syncCall() {
        if (!shell || ended) return;
        while (turns.length) {
            const t = turns[0], now = heardText(t.text, playedOf(t), t.duration, t.complete);
            if (now.length > t.shown.length) t.shown = now;
            if (t.shown) caption(t.shown);
            if (!t.complete || (t.start !== null && playCtx.currentTime < t.start + t.duration)) break;
            log('Assistant', t.text.trim()); turns.shift();
        }
        if (shell.dataset.state === 'waiting' || !ws?.ready) return;
        if (speaking || turns.some(t => t.start !== null)) setStatus('speaking', 'Speaking…');
        else if (toolsRunning || (thinking && !muted)) setStatus('working', 'Working on it…');
        else if (muted) setStatus('muted', 'Microphone off');
        else setStatus('listening', 'Listening…');
    }
    function stopPlayback() { const was = sources; sources = []; for (const s of was) { try { s.onended = null; s.stop(); } catch { } } playAt = 0; speaking = false; muteUntil = performance.now() + 250; }
    /** Stops the voice now. The log keeps only what was heard; when the student interrupts, the rest of that reply is dropped as it arrives. */
    function interrupt(byServer) {
        syncCall(); stopPlayback();
        if (turns[0]?.shown) log('Assistant', turns[0].shown.trim() + ' …');
        dropAudio = dropText = !byServer && !!turn;
        turns = []; turn = null; if (byServer) thinking = false;
        syncCall();
    }
    /** Resolves when the student has heard everything that is queued. */
    async function drained(max) { const until = performance.now() + max; while (sources.length && performance.now() < until) await sleep(60); }
    function play(base64) {
        if (dropAudio) return;
        const samples = pcm16Base64ToFloat(base64), buffer = playCtx.createBuffer(1, samples.length, 24000); buffer.copyToChannel(samples, 0);
        const src = playCtx.createBufferSource(); src.buffer = buffer; src.connect(playCtx.destination);
        const at = Math.max(playCtx.currentTime + 0.05, playAt); src.start(at); playAt = at + buffer.duration; sources.push(src); speaking = true; thinking = false;
        const t = filling(); if (t.start === null) t.start = at; t.duration = playAt - t.start;
        src.onended = () => { sources = sources.filter(x => x !== src); if (!sources.length) { speaking = false; muteUntil = performance.now() + 350; } syncCall(); };
        syncCall();
    }
    function setMuted(on) {
        muted = on; micStream?.getAudioTracks().forEach(track => { track.enabled = !on; });
        if (muteButton) { muteButton.textContent = on ? 'Unmute' : 'Mute'; muteButton.setAttribute('aria-pressed', String(on)); muteButton.title = on ? 'Turn the microphone back on (M)' : 'Turn the microphone off, the call stays open (M)'; }
        syncCall();
    }
    /** Ends the call after the goodbye was heard. A reply that is still arriving gets a moment to start. */
    async function hangUpWhenHeard() {
        ending = true; const id = callId, until = performance.now() + 8000; let quiet = performance.now();
        while (performance.now() < until && performance.now() - quiet < 1200) { if (sources.length) quiet = performance.now(); await sleep(60); }
        if (id === callId && !ended) end(true);
    }
    // Safety net: if the assistant hears "end the call" but only goes quiet, the page itself carries it out.
    let utterance = '', utteranceTimer = 0;
    function hearCommand(text) {
        utterance += text; clearTimeout(utteranceTimer);
        utteranceTimer = setTimeout(async () => {
            const command = callCommand(utterance), id = callId; utterance = '';
            if (!command) return; await sleep(1500);
            if (id !== callId || ended || ending) return;
            if (command === 'end') { log('Action', 'end_call ✓'); hangUpWhenHeard(); } else if (!muted) { await drained(6000); if (id === callId && !ended) setMuted(true); }
        }, 1500);
    }
    // After the login page navigates here the browser may keep audio locked until the student presses something on this page.
    // Then the call waits and says so, and the first key press or tap unlocks it (no extra buttons or dialogs).
    // Page changes inside the frame must not pull keyboard focus away from the call controls.
    function keepFocus() { const a = document.activeElement; if (shell && (!a || a === document.body || a === frame || a.tagName === 'IFRAME')) document.getElementById('cm-voice-hang')?.focus(); }
    async function unlockAudio(ctx) {
        ctx.resume().catch(() => { });
        await new Promise(r => setTimeout(r, 400));
        if (ctx.state === 'running') return;
        setStatus('waiting', 'Press any key or tap anywhere to start talking', 'اضغط أي مفتاح أو المس الشاشة لتبدأ الكلام');
        await new Promise(resolve => {
            // The press may land on the page under the call (the frame), so listen there too.
            const targets = () => [root, frame?.contentWindow].filter(Boolean);
            const go = () => { ctx.resume().then(() => { off(); resolve(); }, () => { }); };
            const on = () => targets().forEach(w => { try { w.addEventListener('keydown', go, true); w.addEventListener('pointerdown', go, true); } catch { } });
            const off = () => { clearInterval(again); targets().forEach(w => { try { w.removeEventListener('keydown', go, true); w.removeEventListener('pointerdown', go, true); } catch { } }); };
            on(); const again = setInterval(on, 500);
        });
        setStatus('working', 'Connecting…', 'جارٍ الاتصال…'); keepFocus();
    }
    const BARGE_IN_RMS = 0.045;
    async function startMic() {
        const id = callId, stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        if (ended || id !== callId) { stream.getTracks().forEach(x => x.stop()); return; }   // the call was ended while the browser was asking
        micStream = stream; setMuted(muted);
        micCtx = new (root.AudioContext || root.webkitAudioContext)({ sampleRate: 16000 });
        await micCtx.audioWorklet.addModule('/js/live-voice-worklet.js');
        const source = micCtx.createMediaStreamSource(micStream), node = new AudioWorkletNode(micCtx, 'cm-live-voice-capture'), mute = micCtx.createGain(); mute.gain.value = 0;
        let pending = [], count = 0;
        node.port.onmessage = e => {
            pending.push(e.data); count += e.data.length; if (count < 1600) return;   // send 100 ms chunks
            const chunk = new Float32Array(count); let at = 0; for (const p of pending) { chunk.set(p, at); at += p.length; } pending = []; count = 0;
            if (muted) chunk.fill(0);   // muted: silence keeps the connection open and nothing is heard
            // While the assistant speaks, quiet sound (its own voice leaking back, room noise) is sent as silence so it never answers itself,
            // but a clearly louder voice goes through so the student can interrupt it, like a phone call.
            if (speaking || performance.now() < muteUntil) { let sum = 0; for (const v of chunk) sum += v * v; if (Math.sqrt(sum / chunk.length) < BARGE_IN_RMS) chunk.fill(0); }
            if (ws?.readyState === 1 && ws.ready) ws.send(JSON.stringify({ realtimeInput: { audio: { data: floatToPcm16Base64(chunk), mimeType: 'audio/pcm;rate=16000' } } }));
        };
        source.connect(node).connect(mute).connect(micCtx.destination);
        await unlockAudio(micCtx);
    }

    /* ----- Gemini Live connection ----- */
    async function connect() {
        const id = callId; await session();
        const page = frame?.contentDocument ? pageSummary() : {};
        const res = await fetch('/api/accessibility/voice/session', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ interactionLanguage: prefs()?.interactionLanguage, consent: true, sighted: !blindMode(), page: { language: root.cmSpeechPage?.lang?.() || 'python', title: page.title, excerpt: page.text, code: page.code, output: page.output, kind: page.path } }) });
        if (!res.ok) throw Object.assign(Error('session'), { status: res.status });
        const s = await res.json();
        if (ended || id !== callId) return;   // ended while connecting
        const socket = ws = new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=' + encodeURIComponent(s.token));
        ws.onopen = () => socket.send(JSON.stringify({ setup: {
            model: s.model,
            generationConfig: { responseModalities: ['AUDIO'], speechConfig: { languageCode: ar() ? 'ar-XA' : 'en-US' } },
            systemInstruction: { parts: [{ text: s.instructions }] },
            tools: [{ functionDeclarations: tools }],
            inputAudioTranscription: {}, outputAudioTranscription: {},
            // Wait for a real pause (1.5 s; measured: 1.2 s still split a sentence with a 0.7 s breath, 1.5 s kept it whole) before answering, so a short breath in the middle of a sentence does not end the student's turn.
            realtimeInputConfig: { automaticActivityDetection: { startOfSpeechSensitivity: 'START_SENSITIVITY_LOW', endOfSpeechSensitivity: 'END_SENSITIVITY_LOW', prefixPaddingMs: 300, silenceDurationMs: 1500 } },
            contextWindowCompression: { slidingWindow: {} },
            sessionResumption: handle ? { handle } : {}
        } }));
        let heard = ''; const cancelled = new Set();
        // Messages are read strictly in order. Tools run in their own line, also in order, so an interruption is obeyed at once
        // even while a page is still opening.
        let queue = Promise.resolve(), toolQueue = Promise.resolve();
        const flushHeard = () => { if (heard.trim()) log('You', heard.trim()); heard = ''; };
        ws.onmessage = e => { queue = queue.then(() => handleMessage(e)).catch(() => { }); };
        const runCalls = async calls => {
            const functionResponses = [];
            for (const call of calls) {
                if (cancelled.has(call.id) || ws !== socket) continue;
                const result = await runTool(call.name, call.args || {});
                log('Action', call.name + (result?.error ? ' ✗ ' + result.error : ' ✓'));
                if (!cancelled.has(call.id)) functionResponses.push({ id: call.id, name: call.name, response: { result } });
            }
            if (functionResponses.length && socket.readyState === 1) { thinking = !ending; socket.send(JSON.stringify({ toolResponse: { functionResponses } })); }
        };
        const handleMessage = async e => {
            const m = JSON.parse(typeof e.data === 'string' ? e.data : await e.data.text());
            if (ws !== socket) return;   // a late message from a closed connection
            if (m.setupComplete) { ws.ready = true; if (shell.dataset.state !== 'waiting') setStatus('listening', 'Listening…'); syncCall(); if (!handle) track('voice_call'); if (!handle) ws.send(JSON.stringify({ realtimeInput: { text: ar() ? 'رحّب بي باختصار ثم اقرأ تقدّمي الحالي واقترح متابعة درسي التالي. إذا لم يكن لدي مسار، ساعدني في اختبار المستوى واختيار بايثون أو سي شارب. اسألني قبل التنقّل.' : 'Greet me briefly, read my current progress and suggest continuing my next lesson. If I have no path, guide placement and the Python or C# choice. Ask before navigating.' } })); }
            if (m.sessionResumptionUpdate?.newHandle) handle = m.sessionResumptionUpdate.newHandle;
            const c = m.serverContent;
            if (m.toolCallCancellation?.ids) m.toolCallCancellation.ids.forEach(x => cancelled.add(x));
            if (c?.interrupted) { flushHeard(); interrupt(true); }
            if (c?.inputTranscription?.text) { heard += c.inputTranscription.text; hearCommand(c.inputTranscription.text); }
            for (const p of c?.modelTurn?.parts || []) if (p.inlineData?.data) { flushHeard(); play(p.inlineData.data); }
            if (c?.outputTranscription?.text && !dropText) { flushHeard(); filling().text += c.outputTranscription.text; syncCall(); }
            if (c?.generationComplete) dropAudio = false;
            if (c?.turnComplete) { flushHeard(); if (turn) turn.complete = true; turn = null; dropAudio = dropText = thinking = false; syncCall(); }
            if (m.toolCall?.functionCalls) {
                toolsRunning++; syncCall();
                toolQueue = toolQueue.then(() => runCalls(m.toolCall.functionCalls)).catch(() => { }).then(() => { toolsRunning--; syncCall(); });
            }
        };
        ws.onclose = () => {
            if (ws !== socket) return;
            ws = null; if (ended) return;
            // Sessions end after about 15 minutes or on a network drop: reconnect with the resumption handle to keep the conversation.
            if (turn) turn.complete = true; turn = null; dropAudio = dropText = thinking = false;
            setStatus('working', 'Reconnecting…');
            setTimeout(() => { if (!ended && id === callId) connect().catch(fail); }, 1000);
        };
    }
    function fail(error) {
        const [en, a] = error?.status === 429 ? ['Too many calls right now. Wait a minute and try again.', 'محاولات كثيرة الآن. انتظر دقيقة وحاول مجدداً.']
            : error?.name === 'NotAllowedError' ? ['Microphone permission was refused. Allow the microphone for this site.', 'تم رفض إذن الميكروفون. اسمح بالميكروفون لهذا الموقع.']
            : ['The voice call could not start. Check the internet connection and try again.', 'تعذّر بدء المكالمة الصوتية. تأكد من الإنترنت وحاول مجدداً.'];
        log('Notice', en); setStatus('off', en); end(false);
        try { const u = new SpeechSynthesisUtterance(ar() ? a : en); u.lang = ar() ? 'ar' : 'en-US'; speechSynthesis.speak(u); } catch { }
    }
    function end(close = true) {
        ended = true; callId++; try { ws?.close(); } catch { } ws = null; stopPlayback(); clearInterval(ticker); clearTimeout(utteranceTimer); utterance = ''; turns = []; turn = null;
        micStream?.getTracks().forEach(x => x.stop()); micCtx?.close?.(); micStream = micCtx = null;
        clearInterval(dialogWatch); root.cmFaceHints?.stop(); camButton = camRender = null; pendingHints.length = 0;
        if (close && shell) { shell.remove(); shell = captionEl = muteButton = null; for (const el of document.body.children) { el.inert = false; el.removeAttribute('data-cm-behind-call'); } root.scrollTo?.(0, behindScroll); voiceTrigger?.focus(); }
    }

    // Usage counts for the admin overview: the kind of action and an error type only, never audio, images, transcripts or code.
    function track(kind, detail) { if (!csrf) return; fetch('/api/accessibility/voice/usage', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ kind, detail: detail || null, language: root.cmSpeechPage?.lang?.() || null }) }).catch(() => { }); }
    /* ----- Camera training: records the learner's own moves for a few seconds each, then fits and measures ----- */
    const training = {};
    function beep(freq) { try { if (!playCtx) return; const o = playCtx.createOscillator(), g = playCtx.createGain(); o.frequency.value = freq; g.gain.setValueAtTime(0.0001, playCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.15, playCtx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, playCtx.currentTime + 0.25); o.connect(g).connect(playCtx.destination); o.start(); o.stop(playCtx.currentTime + 0.3); } catch { } }
    async function trainCamera(step) {
        if (!root.cmFaceHints?.active()) { const on = await setCamera(true); if (on.error) return on; }
        const F = root.cmFaceHints;
        if (step === 'reset') { F.resetProfile(); for (const k in training) delete training[k]; return { reset: true }; }
        if (step === 'finish') {
            const fitted = F.fit(training), before = F.evaluate(training, F.DEFAULTS), after = F.evaluate(training, fitted.profile);
            const score = e => ['nod', 'shake', 'confused', 'upset'].filter(k => e[k]).length - (e.stillFalseMoves ? 1 : 0) - (e.nodNotShake ? 0 : 1);
            // Keep the new settings only when they recognise more than the defaults on this learner's own recordings.
            const better = score(after) > score(before) || (score(after) === score(before) && score(after) > 0);
            if (better) F.useProfile(fitted.profile);
            return { saved: better, recognisedBefore: before, recognisedAfterTraining: after, notes: fitted.notes, frames: Object.fromEntries(Object.entries(training).map(([k, v]) => [k, v.length])) };
        }
        // Wait until the assistant has finished the instruction, then record between two beeps.
        for (let i = 0; i < 40 && speaking; i++) await new Promise(r => setTimeout(r, 250));
        await new Promise(r => setTimeout(r, 600)); beep(880);
        const frames = await F.record(step === 'neutral' ? 4 : 5); beep(440);
        training[step] = frames;
        return frames.length < 20 ? { step, frames: frames.length, problem: 'the face was not visible for most of the recording; ask the learner to sit facing the camera in good light and repeat this step' } : { step, frames: frames.length, ok: true };
    }

    /* ----- Camera hints (opt-in): expressions are read on this device, no image leaves it ----- */
    function loadFaceHints() {
        if (root.cmFaceHints) return Promise.resolve();
        return new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = '/js/face-hints.js'; s.onload = resolve; s.onerror = reject; document.head.append(s); });
    }
    // What each camera signal tells the mentor. Expressions are a guess, so the mentor asks instead of naming a feeling.
    const HINTS = {
        shake: ['You shook your head: no.', 'the learner just shook their head, which means NO. If you asked a yes or no question, the answer is NO, even if you heard yes: do not go ahead, and ask what they want instead. If you asked nothing, it usually means they did not understand: offer to explain the last part again, more simply or with an example.'],
        nod: ['You nodded: yes.', 'the learner just nodded, which means yes. If you just asked a yes or no question, take it as yes and continue. Otherwise carry on.'],
        confused: ['You looked unsure.', 'the learner looks unsure or confused. Gently ask if they would like the last part explained again, more simply or with an example.'],
        upset: ['You looked frustrated.', 'the learner may be frustrated or upset. Kindly reassure them that mistakes are normal, then ask if they want to go through the code again step by step.']
    };
    const pendingHints = [];
    function sendNote(text) { if (ws?.ready && !ended) ws.send(JSON.stringify({ realtimeInput: { text: '[Camera note, not said by the learner: ' + text + ' Do not describe their face or say you saw them.]' } })); }
    function deliverHint(kind) {
        if (kind === 'shake') {
            // "No" cannot wait: stop the mentor mid-sentence, drop any queued hint, and send it now.
            lastShake = performance.now(); pendingHints.length = 0;
            if (ws?.ready && !ended) { interrupt(false); log('Hint', HINTS.shake[0]); track('confused_hint'); sendNote(HINTS.shake[1]); }
            return;
        }
        if (kind) { if (!HINTS[kind] || pendingHints.includes(kind)) return; if (kind === 'nod' && performance.now() - lastShake < 4000) return; pendingHints.push(kind); }
        if (!ws?.ready || ended) { pendingHints.length = 0; return; }
        if (speaking) { setTimeout(deliverHint, 600); return; }   // never talk over the mentor: wait for it to finish
        const next = pendingHints.shift(); if (!next) return;
        log('Hint', HINTS[next][0]); if (next !== 'nod') track('confused_hint');
        sendNote(HINTS[next][1]);
    }
    let camButton = null, camRender = null;
    async function setCamera(on) {
        if (!camButton) return { error: 'camera control not ready' };
        if (!on) {
            if (root.cmFaceHints?.active()) { root.cmFaceHints.stop(); camButton.querySelector('video')?.remove(); camRender(false); setStatusNote('Camera off.'); }
            return { camera: 'off' };
        }
        if (root.cmFaceHints?.active()) return { camera: 'on' };
        camRender(false, true); setStatusNote('Starting camera…');
        try {
            await loadFaceHints();
            const video = await root.cmFaceHints.start(kind => deliverHint(kind));
            const preview = node('video', '', 'cm-voice-cam-preview'); preview.muted = true; preview.playsInline = true; preview.autoplay = true; preview.srcObject = video.srcObject; preview.setAttribute('aria-hidden', 'true');
            camButton.prepend(preview); camRender(true); track('camera_on');
            setStatusNote('Camera hints on. Nothing is saved or sent.');
            return { camera: 'on', notices: 'head shakes, nods, and unsure or frustrated looks; no images are saved or sent' };
        } catch (error) {
            camRender(false);
            const refused = error?.name === 'NotAllowedError';
            setStatusNote(refused ? 'Camera permission was refused. The call goes on without it.' : 'The camera could not start. The call goes on without it.');
            return { error: refused ? 'camera permission refused in the browser' : 'camera could not start' };
        }
    }
    function cameraButton() {
        const button = node('button', '', 'cm-voice-cam'); button.type = 'button';
        const icon = node('span', '', 'cm-voice-cam-icon'); icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 10l4.55-2.28A1 1 0 0 1 21 8.62v6.76a1 1 0 0 1-1.45.9L15 14"/><rect x="3" y="6" width="12" height="12" rx="2"/></svg>';
        const camLabel = node('span', 'Camera off', 'cm-voice-cam-label'); button.append(icon, camLabel);
        camRender = (on, busy) => {
            button.setAttribute('aria-pressed', String(on)); button.disabled = !!busy; button.dataset.on = String(on); camLabel.textContent = busy ? 'Starting…' : on ? 'Camera on' : 'Camera off';
            button.setAttribute('aria-label', on ? 'Camera hints on. Nods, head shakes and unsure looks are read on this device only, nothing is saved. Press to turn off.' : 'Camera hints off. Turn on so the mentor can notice nods, head shakes and unsure looks. Nothing is saved.');
            button.title = on ? 'Camera hints on (stays on this device)' : 'Camera hints: notice nods, head shakes and unsure looks';
        };
        camRender(false); camButton = button;
        button.onclick = async () => {
            const on = !root.cmFaceHints?.active(); const r = await setCamera(on);
            if (!r.error) sendNote(on ? 'the learner turned camera hints on. You will now get short notes when they nod, shake their head or look unsure. Confirm in one short sentence.' : 'the learner turned camera hints off. You no longer get camera notes.');
        };
        return button;
    }
    function setStatusNote(text) { if (statusEl) { statusEl.textContent = text; } log('Notice', text); }

    /* ----- Call screen ----- */
    let behindScroll = 0;
    async function startCall() {
        if (shell) return;
        ended = ending = muted = false; handle = null; const id = ++callId, live = () => !ended && id === callId;
        turns = []; turn = null; toolsRunning = 0; dropAudio = dropText = thinking = false; visited.length = 0;
        shell = node('section', '', 'cm-voice-call'); shell.setAttribute('role', 'dialog'); shell.setAttribute('aria-modal', 'true'); shell.setAttribute('aria-labelledby', 'cm-voice-call-title');
        shell.lang = 'en'; shell.dir = 'ltr';
        const title = node('h1', t('CodeMentor Voice')); title.id = 'cm-voice-call-title';
        const orb = node('div', '', 'cm-voice-orb'); orb.setAttribute('aria-hidden', 'true');
        statusEl = node('p', '', 'cm-voice-status'); statusEl.setAttribute('role', 'status');
        const hint = node('p', 'Talk naturally. Escape interrupts, M mutes the microphone. Say "end the call" or press End call to finish.', 'cm-voice-hint');
        const hang = node('button', 'End call', 'button button-primary'); hang.id = 'cm-voice-hang'; hang.type = 'button'; hang.title = 'Finish the call and go back to the page (or say "end the call")'; hang.onclick = () => end(true);
        muteButton = node('button', 'Mute', 'cm-voice-control'); muteButton.type = 'button'; muteButton.onclick = () => setMuted(!muted); setMuted(false);
        const stop = node('button', 'Interrupt', 'cm-voice-control cm-voice-interrupt'); stop.type = 'button'; stop.title = 'Stop the assistant talking so you can speak (Escape)'; stop.onclick = () => interrupt(false);
        captionEl = node('p', '', 'cm-voice-caption'); captionEl.dir = 'auto'; captionEl.setAttribute('aria-hidden', 'true');   // the same words are in the conversation log
        shell.dataset.sighted = String(!blindMode());
        logEl = node('div', '', 'cm-voice-log'); logEl.setAttribute('role', 'log'); logEl.setAttribute('aria-live', 'off'); logEl.tabIndex = 0; logEl.setAttribute('aria-label', 'Conversation');
        frame = node('iframe', '', 'cm-voice-frame'); frame.title = 'Site controlled by the voice assistant'; frame.tabIndex = -1; frame.setAttribute('aria-hidden', 'true');
        // The call stays docked at the top while the site itself moves underneath, in the same window.
        const bar = node('div', '', 'cm-voice-bar'), info = node('div', '', 'cm-voice-info');
        info.append(title, statusEl, hint); bar.append(orb, info, stop, muteButton, cameraButton(), hang, logEl);
        shell.append(captionEl, bar, frame);
        frame.addEventListener('load', () => { try { const at = win().location, path = at.pathname + at.search; if (at.protocol !== 'about:' && visited[visited.length - 1] !== path) visited.push(path); win().addEventListener('keydown', callKeys, true); } catch { } });
        // The page behind the call is hidden, not only covered: otherwise its content and scrollbar show under the page the call has opened.
        behindScroll = root.scrollY || 0;
        for (const el of document.body.children) { el.inert = true; el.setAttribute('data-cm-behind-call', ''); }
        // Guides and pop-ups (top-layer dialogs) would cover the call and the site: close them here and inside the site frame.
        const closeDialogs = d => d?.querySelectorAll('dialog[open]').forEach(x => x.close());
        closeDialogs(document); dialogWatch = setInterval(() => { closeDialogs(document); try { closeDialogs(frame.contentDocument); } catch { } }, 700);
        document.body.append(shell); hang.focus();
        setStatus('working', 'Connecting…', 'جارٍ الاتصال…');
        try {
            // The page shows under the call straight away, even while the browser waits for the first key press.
            const load = nextLoad(); frame.src = location.pathname + location.search; ticker = setInterval(syncCall, 100);
            playCtx = playCtx || new (root.AudioContext || root.webkitAudioContext)({ sampleRate: 24000 }); await unlockAudio(playCtx);
            if (live()) await startMic();
            if (live()) await load.promise;
            if (live()) await connect();
        } catch (error) { if (live()) fail(error); }
    }

    function notifyAvailability() { root.dispatchEvent(new CustomEvent('cm-voice-availability')); }
    function attachAssistant() {
        const assistant = document.getElementById('cm-assistant-launcher');
        if (voiceMenu && assistant && voiceTrigger !== assistant) { voiceTrigger?.remove(); voiceTrigger = assistant; notifyAvailability(); }
    }
    function removeOffer() {
        if (voiceMenu?.open) voiceMenu.close();
        voiceMenu?.remove();
        if (voiceTrigger?.id === 'cm-voice-launcher') voiceTrigger.remove();
        voiceMenu = voiceTrigger = null; notifyAvailability();
    }
    function openVoiceChooser() {
        if (!voiceMenu || !eligible() || shell || provider !== 'gemini') return false;
        refreshOffer(); voiceMenu.showModal(); voiceTrigger.setAttribute('aria-expanded', 'true'); voiceTrigger.setAttribute('aria-controls', voiceMenu.id); voiceMenu._labels.close.focus(); return true;
    }
    function offerCall() {
        if (voiceTrigger) { attachAssistant(); refreshOffer(); return; }
        voiceTrigger = document.getElementById('cm-assistant-launcher');
        const standalone = !voiceTrigger;
        if (standalone) { voiceTrigger = node('button', '', 'cm-voice-launcher cm-robot-launcher'); voiceTrigger.id = 'cm-voice-launcher'; voiceTrigger.type = 'button'; }
        if (standalone) { voiceTrigger.setAttribute('aria-haspopup', 'dialog'); voiceTrigger.setAttribute('aria-expanded', 'false'); voiceTrigger.setAttribute('aria-controls', 'cm-voice-menu'); }
        const tooltip = node('span', '', 'cm-voice-tooltip'); tooltip.setAttribute('aria-hidden', 'true');
        if (standalone) {
            const robot = node('img', '', 'cm-robot-art'); robot.src = '/images/assistant-robot.svg?v=2'; robot.alt = ''; robot.setAttribute('aria-hidden', 'true'); robot.draggable = false;
            voiceTrigger.append(robot, tooltip); voiceTrigger.onclick = openVoiceChooser;
        }
        voiceMenu = node('dialog', '', 'cm-voice-menu'); voiceMenu.id = 'cm-voice-menu'; voiceMenu.setAttribute('aria-labelledby', 'cm-voice-menu-title'); voiceMenu.setAttribute('aria-describedby', 'cm-voice-menu-description');
        const heading = node('h2', 'CodeMentor Voice'); heading.id = 'cm-voice-menu-title';
        const close = node('button', '×', 'cm-voice-menu-close'); close.type = 'button'; close.onclick = () => voiceMenu.close();
        const header = node('div', '', 'cm-voice-menu-head'); header.append(heading, close);
        const description = node('p'); description.id = 'cm-voice-menu-description';
        const languageLabel = node('label'); languageLabel.htmlFor = 'cm-voice-language';
        const language = node('select'); language.id = 'cm-voice-language';
        for (const [value, text] of [['en', 'English'], ['ar', 'العربية']]) { const option = node('option', text); option.value = value; language.append(option); }
        const begin = node('button', '', 'button button-primary'); begin.type = 'button'; begin.id = 'cm-voice-begin';
        const message = node('p', '', 'cm-voice-menu-status'); message.setAttribute('role', 'status');
        language.onchange = async () => {
            language.disabled = begin.disabled = true; message.textContent = '';
            try { await root.cmAccessibility.update({ interactionLanguage: language.value }); }
            catch { language.value = prefs()?.interactionLanguage || 'en'; message.textContent = t('Could not save the language. Try again.', 'تعذّر حفظ اللغة. حاول مجددًا.'); }
            finally { language.disabled = begin.disabled = false; }
        };
        begin.onclick = () => { voiceMenu.close(); startCall(); };
        voiceMenu.append(header, description, languageLabel, language, begin, message);
        voiceMenu.addEventListener('close', () => { voiceTrigger?.setAttribute('aria-expanded', 'false'); voiceTrigger?.setAttribute('aria-controls', document.getElementById('cm-robot-chooser') ? 'cm-robot-chooser' : 'cm-voice-menu'); if (!shell) voiceTrigger?.focus(); });
        voiceMenu._labels = { tooltip, close, description, languageLabel, language, begin };
        if (standalone) document.body.append(voiceTrigger); document.body.append(voiceMenu); attachAssistant(); refreshOffer(); notifyAvailability();
        document.querySelectorAll('.cm-live-voice').forEach(x => x.hidden = true);
    }
    function refreshOffer() {
        if (!voiceMenu) return;
        voiceMenu.lang = ar() ? 'ar' : 'en'; voiceMenu.dir = ar() ? 'rtl' : 'ltr';
        const label = 'Voice assistant'; if (voiceTrigger.id === 'cm-voice-launcher') voiceTrigger.setAttribute('aria-label', t(label, 'المساعد الصوتي'));
        const l = voiceMenu._labels; l.tooltip.textContent = label; l.close.setAttribute('aria-label', t('Close voice assistant', 'إغلاق المساعد الصوتي'));
        l.description.textContent = t('Ask me to open pages, read a lesson, or write and run code. Say "end the call" to finish. Your voice is sent to Google Gemini during the call, so do not share private details.', 'اطلب مني فتح الصفحات أو قراءة درس أو كتابة الكود وتشغيله. قل «أنهِ المكالمة» للإنهاء. يُرسل صوتك إلى Google Gemini أثناء المكالمة، فلا تذكر معلومات خاصة.');
        l.languageLabel.textContent = t('Conversation language', 'لغة المحادثة'); l.language.value = prefs()?.interactionLanguage || 'en';
        l.begin.textContent = t('Start conversation', 'بدء المحادثة');
    }
    /** Call keys, also while the page under the call has focus. M is left alone while the student is typing. */
    function callKeys(e) {
        if (!shell || ended) return;
        if (e.key === 'Escape') { e.preventDefault(); interrupt(false); }
        else if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat && !e.target?.closest?.('input,textarea,select,[contenteditable]')) { e.preventDefault(); setMuted(!muted); }
    }
    document.addEventListener('keydown', callKeys, true);
    root.addEventListener('cm-assistant-ready', attachAssistant);
    async function update() {
        if (!eligible()) { removeOffer(); return; }
        try { if (!provider) { await session(); provider = (await (await fetch('/api/accessibility/voice/status', { credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf } })).json()).provider; } } catch { provider = 'local'; }
        if (provider === 'gemini' && eligible()) offerCall();
    }
    // The student chooses on the login page. No post-login chooser or provider fallback.
    let loginChoiceChecking = false;
    async function applyLoginChoice() {
        if (loginChoiceChecking || !root.cmAccessibility?.confirmed()) return;
        let pending;
        try { pending = JSON.parse(root.sessionStorage?.getItem('cm-student-login-choice') || 'null'); } catch { return; }
        if (!pending) return;
        loginChoiceChecking = true;
        try {
            const current = await session();
            root.sessionStorage.removeItem('cm-student-login-choice');
            if (String(current.user.role).toLowerCase() !== 'student' || String(current.user.id) !== pending.id || Date.now() - pending.at > 600000) return;
            await root.cmAccessibility.update({ learningMode: pending.voice === true ? 'accessible' : 'standard', narrationEnabled: pending.voice === true });
            if (pending.voice !== true) return;
            provider = null; await update();
            if (provider !== 'gemini') throw Error('مساعد Gemini الصوتي غير مهيّأ على الخادم. يلزم ضبط مفتاح Gemini لتبدأ المكالمة. لم يتم تشغيل صوت بديل.');
            await startCall();
        } catch (error) {
            const notice = node('p', error.message || 'تعذّر تجهيز المساعد الصوتي. حاول تسجيل الدخول مجددًا.', 'cm-voice-login-error');
            notice.lang = 'ar'; notice.dir = 'rtl'; notice.setAttribute('role', 'alert'); notice.tabIndex = -1;
            (document.querySelector('main') || document.body).prepend(notice); notice.focus();
        } finally { loginChoiceChecking = false; }
    }
    root.addEventListener('cm-accessibility-ready', applyLoginChoice);
    Promise.resolve(root.cmAccessibility?.ready).then(applyLoginChoice);
    root.addEventListener('cm-accessibility-change', update);
    root.addEventListener('cm-accessibility-ready', update);
    root.addEventListener('pagehide', () => end(false));
    Promise.resolve(root.cmAccessibility?.ready).then(update);
    // sendText: typed message into the call (for students who prefer typing a word, and for automated checks).
    function sendText(text) { if (ws?.ready && text) { log('You', text); ws.send(JSON.stringify({ realtimeInput: { text: String(text).slice(0, 2000) } })); return true; } return false; }
    root.cmVoiceAgent = Object.freeze({ prepare: async () => { await update(); return provider === 'gemini' && eligible(); }, available: () => provider === 'gemini' && eligible(), openChooser: openVoiceChooser, start: startCall, end: () => end(true), runTool, sendText, provider: () => provider, state: () => shell?.dataset.state || 'off', frameUrl: () => frame?.contentWindow?.location.href, log: () => logEl?.innerText || '' });
})(typeof window === 'object' ? window : globalThis);
