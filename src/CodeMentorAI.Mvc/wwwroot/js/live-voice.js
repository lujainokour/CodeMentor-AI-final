/*
 * Live voice conversation for blind and low-vision students (Accessible mode + "Live voice conversation" preference).
 * Hands-free: the microphone listens continuously, the end of each sentence is found automatically (energy VAD),
 * the sentence is transcribed on the CodeMentor server (local Whisper; audio is never stored), and the reply is spoken.
 * Design rules (screen reader users): short tones instead of spoken status, never listen while speaking (half-duplex),
 * Escape stops speech at once, keyboard noise and screen reader echo are ignored, and focus is never moved unexpectedly.
 */
(function (root) {
    'use strict';

    /* ---------- Pure helpers (also used by tools/live-voice.test.cjs) ---------- */

    const RATE = 16000, FRAME = 320;                     // 20 ms frames at 16 kHz

    /** Streaming resampler from the microphone rate to 16 kHz (linear interpolation, state kept between frames). */
    function makeResampler(fromRate) {
        if (fromRate === RATE) return frame => Float32Array.from(frame);
        // Position is measured in input samples; -1 is the last sample of the previous frame.
        const step = fromRate / RATE; let position = 0, previous = 0;
        return frame => {
            const out = [], at = k => k < 0 ? previous : frame[k];
            while (position < frame.length - 1) { const i = Math.floor(position), f = position - i; out.push(at(i) + (at(i + 1) - at(i)) * f); position += step; }
            position -= frame.length; previous = frame[frame.length - 1];
            return Float32Array.from(out);
        };
    }

    function rms(frame) { let s = 0; for (let i = 0; i < frame.length; i++) s += frame[i] * frame[i]; return Math.sqrt(s / frame.length); }

    /**
     * Voice activity detector with an adaptive noise floor and hysteresis.
     * push(samples) returns events: {type:'start'} when speech begins, {type:'end', samples} with the utterance (300 ms pre-roll included),
     * or {type:'discard'} for a burst too short to be speech (a click or a cough).
     */
    function createVad(options = {}) {
        const o = {
            minRms: 0.006, ratio: 3.2, startFrames: 5, endFrames: 40, prerollFrames: 15, minVoicedFrames: 15, maxFrames: 1450, ...options
        };
        let pending = new Float32Array(0), noise = o.initialNoise ?? 0.003, speaking = false, above = 0, silence = 0, voiced = 0;
        let preroll = [], utterance = [], total = 0;
        function frameEvents(frame) {
            const level = rms(frame), threshold = Math.max(o.minRms, noise * o.ratio), events = [];
            if (!speaking) {
                preroll.push(frame); if (preroll.length > o.prerollFrames) preroll.shift();
                if (level > threshold) { if (++above >= o.startFrames) { speaking = true; utterance = preroll.slice(); preroll = []; voiced = above; silence = 0; events.push({ type: 'start' }); } }
                else { above = 0; noise = noise * 0.95 + Math.min(level, 0.05) * 0.05; }
                return events;
            }
            utterance.push(frame); total += level;
            if (level > threshold * 0.7) { silence = 0; voiced++; } else silence++;
            if (silence >= o.endFrames || utterance.length >= o.maxFrames) {
                speaking = false; above = 0;
                // A sentence that never ends is steady background noise (a fan, a TV): learn it as the new floor.
                if (utterance.length >= o.maxFrames) noise = Math.min(0.05, total / utterance.length);
                total = 0;
                const keep = utterance.length - Math.max(0, silence - 10);   // keep 200 ms of the trailing silence
                const frames = utterance.slice(0, keep); utterance = [];
                if (voiced < o.minVoicedFrames) events.push({ type: 'discard' });
                else { const samples = new Float32Array(frames.length * FRAME); frames.forEach((f, i) => samples.set(f, i * FRAME)); events.push({ type: 'end', samples }); }
                voiced = 0; silence = 0;
            }
            return events;
        }
        return {
            push(samples) {
                const all = new Float32Array(pending.length + samples.length); all.set(pending); all.set(samples, pending.length);
                const events = []; let at = 0;
                for (; at + FRAME <= all.length; at += FRAME) events.push(...frameEvents(all.subarray(at, at + FRAME).slice()));
                pending = all.slice(at); return events;
            },
            reset() { pending = new Float32Array(0); speaking = false; above = 0; silence = 0; voiced = 0; total = 0; preroll = []; utterance = []; },
            /** The server heard no speech in the last utterance: what triggered it was noise, so require a little more energy. */
            raiseFloor() { noise = Math.min(0.05, Math.max(noise * 1.5, o.minRms / o.ratio)); },
            get speaking() { return speaking; },
            get noise() { return noise; }
        };
    }

    /** Arabic/English normalisation for matching spoken commands. */
    function normalize(value) {
        return String(value || '').toLowerCase()
            .replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
            .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0))
            .replace(/[.!?؟،,؛;:"'«»]+/g, ' ').replace(/\s+/g, ' ').trim()
            .replace(/^(?:(?:please|can you|could you|ممكن|لو سمحت|بليز|من فضلك)\s+)+/, '').replace(/\s+(?:please|لو سمحت|من فضلك)$/, '');
    }

    const numberWords = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, واحد: 1, اثنين: 2, اتنين: 2, ثلاثه: 3, تلاته: 3, اربعه: 4, خمسه: 5, سته: 6, سبعه: 7, ثمانيه: 8, تمانيه: 8, تسعه: 9, عشره: 10 };
    const symbolWords = {
        semicolon: ';', colon: ':', 'open parenthesis': '(', 'close parenthesis': ')', 'open bracket': '(', 'close bracket': ')', 'open brace': '{', 'close brace': '}', equals: '=', 'equal sign': '=', quote: '"', 'double quote': '"', comma: ',', dot: '.', period: '.',
        'فاصله منقوطه': ';', 'نقطتان': ':', 'نقطتين': ':', 'فتح قوس': '(', 'افتح قوس': '(', 'اغلاق قوس': ')', 'سكر قوس': ')', 'اغلق قوس': ')', 'فتح قوس معقوف': '{', 'اغلاق قوس معقوف': '}', 'يساوي': '=', 'علامه يساوي': '=', 'علامه تنصيص': '"', 'فاصله': ',', 'نقطه': '.'
    };

    /** Spoken command, or null when the sentence is a question for the tutor. Only page actions; nothing destructive. */
    function matchCommand(value) {
        const n = normalize(value);
        if (!n) return null;
        const read = '(?:اقرا|اقرالي|اقريلي|اقري|read|read me)\\s+(?:لي\\s+)?(?:the\\s+)?';
        if (new RegExp('^' + read + '(?:الدرس|lesson|the lesson)$').test(n)) return { action: 'readLesson' };
        if (new RegExp('^' + read + '(?:الكود|البرنامج|code|my code|program)$').test(n)) return { action: 'readCode' };
        if (new RegExp('^' + read + '(?:المخرجات|النتيجه|الناتج|الخطا|الاخطاء|الغلط|output|error|errors|result)$').test(n)) return { action: 'readOutput' };
        if (/^(?:صف السطر|اقرا السطر|شو في بالسطر|describe (?:the )?line|read (?:the |this )?line)$/.test(n)) return { action: 'describe' };
        if (/^(?:شغل|نفذ|run)(?:\s+(?:الكود|البرنامج|the code|code|the program|program|it|my code))?$/.test(n)) return { action: 'run' };
        if (/^(?:كرر|عيد|اعد|اعيد|repeat|say (?:that|it) again)(?:\s+(?:مره ثانيه|مره تانيه|الجواب|again|that))?$/.test(n)) return { action: 'repeat' };
        if (/^(?:مساعده|ساعدني|شو بقدر احكي|شو بقدر اقول|ماذا اقول|ماذا يمكنني ان اقول|help|what can i say)$/.test(n)) return { action: 'help' };
        if (/^(?:توقف عن الاستماع|وقف الاستماع|اوقف الاستماع|بطل تسمع|stop listening|pause listening)$/.test(n)) return { action: 'pause' };
        const line = n.match(/^(?:اذهب الي السطر|روح ع السطر|روح عالسطر|روح علي السطر|انتقل الي السطر|السطر رقم|go to line|line)\s+(\S+)$/);
        if (line) { const number = /^\d{1,5}$/.test(line[1]) ? Number(line[1]) : numberWords[line[1]]; if (number > 0) return { action: 'focus', line: number }; }
        const insert = n.match(/^(?:ادرج|اكتب|ضيف|insert|type)\s+(?:الرمز\s+|رمز\s+|symbol\s+|a\s+|an\s+)?(.+)$/);
        if (insert && Object.hasOwn(symbolWords, insert[1])) return { action: 'insert', text: symbolWords[insert[1]] };
        return null;
    }

    /** Splits a tutor reply into speakable parts: prose without visual formatting, and code read symbol by symbol. */
    function spokenParts(text, arabic, symbolText) {
        const parts = [];
        for (const piece of String(text || '').split(/(```[^\n]*\n[\s\S]*?(?:```|$))/g)) {
            if (!piece.trim()) continue;
            if (piece.startsWith('```')) {
                const code = piece.replace(/^```[^\n]*\n/, '').replace(/```$/, '').trim();
                if (code) parts.push({ text: (arabic ? 'الكود: ' : 'Code: ') + (symbolText ? symbolText(code, arabic) : code), code: true });
                continue;
            }
            const prose = piece.replace(/ℹ️/g, '').replace(/\s*[·|]\s*/g, ', ').replace(/[*_#>`•]+/g, ' ').replace(/^\s*[-–]\s+/gm, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[ \t]+/g, ' ').trim();
            for (const sentence of prose.match(/[^.!?؟\n]+[.!?؟]*/g) || []) { const s = sentence.trim(); if (s) parts.push({ text: s, code: false }); }
        }
        return parts;
    }

    /** The transcript is the screen reader reading the page aloud (picked up by the microphone), not the student. */
    function echoesPage(transcript, pageText) {
        const words = normalize(transcript).split(' ').filter(Boolean);
        if (words.length < 4) return false;
        const page = ' ' + normalize(pageText) + ' ';
        let found = 0;
        for (let i = 0; i + 1 < words.length; i++) if (page.includes(' ' + words[i] + ' ' + words[i + 1] + ' ')) found++;
        return found / (words.length - 1) >= 0.8;
    }

    const api = { makeResampler, createVad, normalize, matchCommand, spokenParts, echoesPage, RATE, FRAME };
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (!root.document) return;

    /* ---------- Browser ---------- */

    const prefs = () => root.cmAccessibility?.preferences();
    const ar = () => prefs()?.interactionLanguage === 'ar';
    const t = (en, arabic) => ar() ? arabic : en;
    const page = () => root.cmSpeechPage;
    const enabled = () => !(root.top !== root && root.top.cmVoiceAgent) && root.cmVoiceAgent?.provider() !== 'gemini' && root.cmAccessibility?.confirmed() && prefs()?.learningMode === 'accessible' && prefs()?.narrationEnabled === true && ['python', 'csharp'].includes(page()?.lang());

    let panel, statusLine, toggle, log, typed, state = 'off', context, stream, source, worklet, resample, vad, abort, conversationId = null;
    let lastReply = '', lastKeyAt = 0, speechStartedAt = 0, identity = null, csrf = null, generation = 0, cooldownUntil = 0, configuration = '';

    function node(tag, text, cls) { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; }
    function setState(next, en, arabic) {
        state = next; if (!panel) return;
        panel.dataset.state = next; statusLine.textContent = t(en, arabic);
        toggle.textContent = next === 'off' ? t('Start voice conversation', 'ابدأ المحادثة الصوتية') : next === 'paused' ? t('Resume listening', 'تابع الاستماع') : t('Pause listening', 'أوقف الاستماع');
        toggle.setAttribute('aria-pressed', String(!['off', 'paused'].includes(next)));
    }
    function addLog(who, text) {
        const entry = node('p'); const name = node('strong', who + ': '); const body = node('span', text); body.dir = 'auto'; entry.append(name, body);
        log.append(entry); while (log.childElementCount > 30) log.firstElementChild.remove(); log.scrollTop = log.scrollHeight;
    }

    /* Short tones: state changes without speaking over the screen reader. */
    function tone(kind) {
        if (!context || context.state !== 'running') return;
        const notes = { ready: [[660, 0.07], [880, 0.09]], heard: [[880, 0.06]], error: [[220, 0.18]], paused: [[880, 0.07], [520, 0.1]], ignored: [[330, 0.05]] }[kind] || [];
        let at = context.currentTime + 0.01;
        for (const [frequency, length] of notes) {
            const osc = context.createOscillator(), gain = context.createGain();
            osc.frequency.value = frequency; osc.type = 'sine';
            gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(0.08, at + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
            osc.connect(gain).connect(context.destination); osc.start(at); osc.stop(at + length + 0.02); at += length + 0.03;
        }
    }

    function stopSpeaking() { root.speechSynthesis?.cancel(); }
    function speak(text, { code = false } = {}) {
        return new Promise(resolve => {
            const synth = root.speechSynthesis; if (!synth || !text) return resolve(false);
            const voice = root.cmSpeechApi?.pickVoice(synth.getVoices(), prefs()?.interactionLanguage, text);
            const u = new SpeechSynthesisUtterance(text.slice(0, 1200));
            if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = ar() ? 'ar' : 'en-US';
            u.rate = (prefs()?.speechRate || 1) * (code ? 0.9 : 1);
            u.onend = () => resolve(true); u.onerror = () => resolve(false);
            synth.speak(u);
        });
    }
    /** Speaks a reply sentence by sentence (Escape cancels between and inside sentences); listening resumes afterwards. */
    async function sayAll(parts, run) {
        setState('speaking', 'Speaking. Press Escape to stop.', 'أتكلّم الآن. اضغط Escape للإيقاف.');
        for (const part of parts) { if (run !== generation) return; await speak(part.text, part); }
        if (run !== generation) return;
        listen();
    }
    function sayText(text, run = generation) { return sayAll(spokenParts(text, ar(), root.cmCodeNavigation?.symbolText), run); }

    function listen() {
        // Typed questions work without the microphone: after the reply the panel returns to its idle state.
        if (!stream) return setState('off', 'Press Start voice conversation, then talk.', 'اضغط «ابدأ المحادثة الصوتية»، ثم تكلّم مباشرة.');
        cooldownUntil = performance.now() + 350; vad?.reset();
        setState('listening', 'Listening. Just talk.', 'أستمع إليك. تكلّم مباشرة.'); tone('ready');
    }

    async function session() {
        const response = await fetch('/api/auth/status', { credentials: 'same-origin', cache: 'no-store' });
        const body = await response.json();
        const id = body.user ? body.user.id + ':' + body.user.email : null;
        if (!id || !body.csrfToken || (identity && identity !== id)) { shutdown(); throw Object.assign(Error('account'), { code: 'account' }); }
        identity = id; csrf = body.csrfToken; return csrf;
    }
    async function post(url, body, signal) {
        const token = await session();
        const response = await fetch(url, { method: 'POST', credentials: 'same-origin', cache: 'no-store', signal, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token }, body: JSON.stringify(body) });
        let data = null; try { data = await response.json(); } catch { }
        if (!response.ok) throw Object.assign(Error('request'), { status: response.status, code: data?.error?.code || '' });
        return data;
    }
    function base64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }

    async function onUtterance(samples, startedAt) {
        const run = ++generation;
        // Keyboard clicks or a screen reader reacting to a key are not the student's voice.
        if (startedAt - lastKeyAt < 700) { tone('ignored'); return listen(); }
        setState('thinking', 'Understanding what you said…', 'أفهم ما قلته…'); tone('heard');
        abort = new AbortController();
        try {
            const p = page(), language = p.lang(), interaction = prefs().interactionLanguage;
            const wav = root.cmSpeechApi.encodeWav16(samples);
            const heard = await post('/api/accessibility/speech/transcribe', { audio: base64(wav), mimeType: 'audio/wav', language: interaction, programmingLanguage: language, consent: true }, abort.signal);
            if (run !== generation) return;
            const text = String(heard?.text || '').trim();
            if (!text) return listen();
            if (performance.now() - lastKeyAt < 10000 && echoesPage(text, document.body.innerText)) { tone('ignored'); return listen(); }
            addLog(t('You', 'أنت'), text);
            await handle(text, run);
        } catch (error) { if (run === generation) failed(error, run); }
    }

    async function handle(text, run) {
        const command = matchCommand(text), p = page();
        if (command) return execute(command, run);
        setState('thinking', 'The tutor is thinking…', 'المعلّم يفكّر…');
        const data = { path: location.pathname, title: document.title, kind: document.querySelector('#code-editor') ? 'workspace' : 'lesson', excerpt: p.lessonText(), code: p.codeText(), error: p.outputText() };
        const result = await post('/api/assistant/chat', { question: text.slice(0, 2000), consent: true, conversationId, lang: prefs().interactionLanguage, voice: true, page: root.cmSpeechApi.makeContext(p.lang(), prefs().interactionLanguage, data) }, abort.signal);
        if (run !== generation) return;
        conversationId = result?.conversationId || conversationId; lastReply = result?.text || '';
        addLog(t('Tutor', 'المعلّم'), lastReply);
        return sayText(lastReply, run);
    }

    function execute(command, run) {
        const p = page(), editor = p.activeEditor(), nav = root.cmCodeNavigation;
        const done = (en, arabic) => sayAll([{ text: t(en, arabic) }], run);
        switch (command.action) {
            case 'readLesson': return sayAll(spokenParts(p.lessonText(), ar(), null).filter(x => !x.code), run);
            case 'readCode': { const code = p.codeText(); return code.trim() ? sayAll([{ text: nav?.symbolText(code, ar()) || code, code: true }], run) : done('There is no code yet.', 'لا يوجد كود بعد.'); }
            case 'readOutput': { const out = p.outputText().trim(); return out ? sayAll([{ text: out, code: true }], run) : done('There is no output yet. Say run code first.', 'لا توجد مخرجات بعد. قل شغّل الكود أولاً.'); }
            case 'repeat': return lastReply ? sayText(lastReply, run) : done('There is nothing to repeat yet.', 'لا يوجد شيء لأكرره بعد.');
            case 'help': return done('Talk naturally to ask the tutor anything. You can also say: read the lesson, read the code, run the code, read the output, describe the line, go to line 3, insert semicolon, repeat, or stop listening. Press Escape to stop me talking.', 'تكلّم بشكل طبيعي واسأل المعلّم أي سؤال. وتقدر تقول: اقرأ الدرس، اقرأ الكود، شغّل الكود، اقرأ المخرجات، صف السطر، اذهب إلى السطر ثلاثة، أدرج فاصلة منقوطة، كرّر، أو توقف عن الاستماع. اضغط Escape لإيقاف كلامي.');
            case 'pause': return pause(true);
        }
        if (!editor) return done('Open a coding exercise first.', 'افتح تمرين برمجة أولاً.');
        if (command.action === 'describe') { const info = nav?.lineInfo(editor.value, editor.selectionStart); return info ? sayAll([{ text: t('Line ', 'السطر ') + info.line + ': ' + (nav.symbolText(info.text, ar()) || t('empty', 'فارغ')), code: true }], run) : done('Line unavailable.', 'السطر غير متاح.'); }
        if (command.action === 'focus') {
            const lines = editor.value.split('\n'); if (command.line > lines.length) return done('That line does not exist. The code has ' + lines.length + ' lines.', 'هذا السطر غير موجود. الكود فيه ' + lines.length + ' أسطر.');
            const offset = lines.slice(0, command.line - 1).reduce((n, x) => n + x.length + 1, 0); editor.focus(); editor.setSelectionRange(offset, offset);
            return done('Line ' + command.line + '.', 'السطر ' + command.line + '.');
        }
        if (command.action === 'insert') {
            if (editor.disabled || editor.readOnly) return done('This editor is read only.', 'هذا المحرر للقراءة فقط.');
            const at = editor.selectionStart; editor.setRangeText(command.text, at, editor.selectionEnd, 'end'); editor.dispatchEvent(new Event('input', { bubbles: true }));
            return done('Inserted ' + command.text, 'تمت إضافة ' + command.text);
        }
        if (command.action === 'run') {
            const button = document.querySelector({ 'code-editor': '#run-code', 'topic-exercise-code': '#topic-exercise-run', 'depth-try-code': '#depth-try-run' }[editor.id]);
            if (!button || button.disabled) return done('Running is not available here.', 'التشغيل غير متاح هنا.');
            button.click(); return waitForOutput(editor, run);
        }
    }
    async function waitForOutput(editor, run) {
        setState('thinking', 'Running your code…', 'أشغّل الكود…');
        const before = page().outputText();
        for (let i = 0; i < 40 && run === generation; i++) { await new Promise(r => setTimeout(r, 250)); const now = page().outputText(); if (now !== before && now.trim()) break; }
        if (run !== generation) return;
        const out = page().outputText().trim();
        // No output: the run result line (for example "Runtime error") says why, so it is read instead of claiming success.
        const result = document.getElementById('attempt-result')?.innerText.split('\n').map(x => x.trim()).find(Boolean);
        const text = out ? t('Output: ', 'المخرجات: ') + out : result ? t('Result: ', 'النتيجة: ') + result : t('The program finished without output.', 'انتهى البرنامج بدون مخرجات.');
        return sayAll([{ text, code: !!out }], run);
    }

    function failed(error, run) {
        if (error?.name === 'AbortError' || error?.code === 'account') return;
        tone('error');
        if (error?.code === 'no_speech') { vad?.raiseFloor(); return listen(); }
        const message = error?.status === 429 ? t('Too many requests. Wait a minute, then talk again.', 'طلبات كثيرة. انتظر دقيقة ثم تكلّم مجدداً.')
            : error?.code?.startsWith?.('speech') || error?.code === 'invalid_audio' ? t('I could not understand the audio. Please say it again.', 'لم أفهم الصوت. أعد كلامك من فضلك.')
            : t('The tutor is not available right now. Try again.', 'المعلّم غير متاح الآن. حاول مجدداً.');
        addLog(t('Notice', 'تنبيه'), message);
        sayAll([{ text: message }], run);
    }

    function onFrame(frame) {
        if (state !== 'listening' || performance.now() < cooldownUntil || root.speechSynthesis?.speaking) return;
        for (const event of vad.push(resample(frame))) {
            if (event.type === 'start') speechStartedAt = performance.now();
            else if (event.type === 'end') onUtterance(event.samples, speechStartedAt);
        }
    }

    async function start() {
        if (stream || state === 'starting' || !enabled()) return;
        setState('starting', 'Starting the microphone…', 'أشغّل الميكروفون…');
        try {
            await session();
            const status = await (await fetch('/api/accessibility/speech/status', { credentials: 'same-origin', cache: 'no-store', headers: { 'X-CSRF-Token': csrf } })).json();
            if (!status?.transcriptionAvailable || status.requiredMimeType !== 'audio/wav') throw Object.assign(Error('stt'), { code: 'stt' });
            stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
            const Context = root.AudioContext || root.webkitAudioContext;
            try { context = new Context({ sampleRate: RATE }); source = context.createMediaStreamSource(stream); }
            catch { context?.close?.(); context = new Context(); source = context.createMediaStreamSource(stream); }
            await context.resume();
            resample = makeResampler(context.sampleRate); vad = createVad();
            await context.audioWorklet.addModule('/js/live-voice-worklet.js');
            worklet = new AudioWorkletNode(context, 'cm-live-voice-capture');
            worklet.port.onmessage = event => onFrame(event.data);
            const mute = context.createGain(); mute.gain.value = 0;
            source.connect(worklet).connect(mute).connect(context.destination);
            const first = !localStorage.getItem('cm-live-voice-intro');
            localStorage.setItem('cm-live-voice-intro', '1');
            const run = ++generation;
            await sayAll([{ text: first ? t('Voice conversation is on. Talk naturally and I will answer. Say help to hear the commands. Press Escape to stop me talking.', 'المحادثة الصوتية تعمل. تكلّم بشكل طبيعي وسأجيبك. قل مساعدة لتسمع الأوامر. اضغط Escape لإيقاف كلامي.') : t('I am listening.', 'أنا أسمعك.') }], run);
        } catch (error) {
            shutdown(false);
            const message = error?.code === 'stt' ? t('Voice recognition is not available on the server. Type your question below.', 'التعرّف على الصوت غير متاح على الخادم. اكتب سؤالك في الأسفل.')
                : error?.name === 'NotAllowedError' ? t('Microphone permission was refused. Allow the microphone for this site, then press Start voice conversation.', 'تم رفض إذن الميكروفون. اسمح بالميكروفون لهذا الموقع ثم اضغط ابدأ المحادثة الصوتية.')
                : t('The microphone could not start. Check that one is connected, then try again.', 'تعذّر تشغيل الميكروفون. تأكد من توصيله ثم حاول مجدداً.');
            setState('off', message, message);
            addLog(t('Notice', 'تنبيه'), message);
            speak(message);
        }
    }
    function pause(announce) {
        generation++; abort?.abort(); stopSpeaking(); vad?.reset();
        setState('paused', 'Listening paused. Press Alt+Shift+M or the button to resume.', 'الاستماع متوقف. اضغط Alt+Shift+M أو الزر للمتابعة.');
        tone('paused');
        if (announce) speak(t('Listening paused.', 'أوقفت الاستماع.'));
    }
    function shutdown(clear = true) {
        generation++; abort?.abort(); stopSpeaking();
        try { worklet?.port && (worklet.port.onmessage = null); source?.disconnect(); worklet?.disconnect(); } catch { }
        stream?.getTracks().forEach(track => track.stop()); context?.close?.();
        stream = context = source = worklet = null;
        if (clear) { conversationId = null; lastReply = ''; }
        if (panel) setState('off', 'Voice conversation is off.', 'المحادثة الصوتية متوقفة.'); else state = 'off';
    }
    function toggleListening() {
        if (state === 'off') return start();
        if (state === 'paused') { if (!stream) return start(); return listen(); }
        pause(false);
    }

    function build() {
        if (panel) return;
        panel = node('dialog', '', 'cm-live-voice cm-voice-menu cm-login-learning-choice'); panel.setAttribute('aria-labelledby', 'cm-live-voice-title');
        const heading = node('h2'); heading.id = 'cm-live-voice-title';
        statusLine = node('p', '', 'cm-live-voice-status'); statusLine.id = 'cm-live-voice-status';
        toggle = node('button', '', 'button button-primary'); toggle.type = 'button'; toggle.setAttribute('aria-describedby', 'cm-live-voice-status cm-live-voice-keys');
        toggle.addEventListener('click', toggleListening);
        const keys = node('p', '', 'cm-live-voice-keys'); keys.id = 'cm-live-voice-keys';
        const form = node('form', '', 'cm-live-voice-form'); const label = node('label'); typed = node('input'); typed.type = 'text'; typed.id = 'cm-live-voice-typed'; typed.maxLength = 2000; typed.dir = 'auto'; label.htmlFor = typed.id;
        const send = node('button', '', 'button button-outline'); send.type = 'submit'; form.append(label, typed, send);
        form.addEventListener('submit', async event => {
            event.preventDefault(); const text = typed.value.trim(); if (!text) return; typed.value = '';
            const run = ++generation; stopSpeaking(); abort?.abort(); abort = new AbortController(); addLog(t('You', 'أنت'), text);
            try { await handle(text, run); } catch (error) { if (run === generation) failed(error, run); }
        });
        log = node('div', '', 'cm-live-voice-log'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'off'); log.tabIndex = 0;
        const close = node('button', t('Close', 'إغلاق'), 'button button-outline'); close.type = 'button'; close.onclick = () => panel.close();
        panel.addEventListener('close', () => { shutdown(); document.getElementById('cm-assistant-launcher')?.focus(); });
        panel.append(heading, close, statusLine, toggle, keys, form, log);
        panel._labels = { heading, keys, label, send };
        document.body.append(panel);
    }
    function render() {
        const l = panel._labels; panel.lang = ar() ? 'ar' : 'en'; panel.dir = ar() ? 'rtl' : 'ltr';
        l.heading.textContent = t('Live voice conversation', 'المحادثة الصوتية المباشرة');
        l.keys.textContent = t('Escape stops my voice. Alt+Shift+M pauses or resumes the microphone. Say help for the commands.', 'Escape يوقف صوتي. Alt+Shift+M يوقف الميكروفون أو يشغّله. قل «مساعدة» لسماع الأوامر.');
        l.label.textContent = t('Or type your question', 'أو اكتب سؤالك');
        l.send.textContent = t('Send', 'إرسال'); log.setAttribute('aria-label', t('Conversation', 'المحادثة'));
        setState(state, ...{
            off: ['Press Start voice conversation, then talk.', 'اضغط «ابدأ المحادثة الصوتية»، ثم تكلّم مباشرة.'],
            paused: ['Listening paused.', 'الاستماع متوقف.'], listening: ['Listening. Just talk.', 'أستمع إليك. تكلّم مباشرة.']
        }[state] || ['', '']);
    }
    function update() {
        const key = enabled() + ':' + prefs()?.interactionLanguage + ':' + page()?.lang();
        if (key === configuration) return; configuration = key;
        if (!enabled()) { shutdown(); if (panel) panel.hidden = true; return; }
        if (panel) render(); // Discovery belongs to the shared robot; never insert an automatic banner.
    }

    document.addEventListener('keydown', event => {
        lastKeyAt = performance.now();
        if (!panel || !panel.open || panel.hidden) return;
        if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]') && ['speaking', 'thinking'].includes(state)) { event.preventDefault(); generation++; abort?.abort(); stopSpeaking(); tone('paused'); listen(); return; }
        if (event.altKey && event.shiftKey && (event.code === 'KeyM')) { event.preventDefault(); toggleListening(); return; }

    }, true);
    root.addEventListener('cm-accessibility-change', update);
    root.addEventListener('cm-accessibility-ready', update);
    root.addEventListener('student-account-changed', () => { shutdown(); if (panel) panel.hidden = true; });
    root.addEventListener('pagehide', () => shutdown());
    document.addEventListener('visibilitychange', () => { if (document.hidden && stream) pause(false); });
    Promise.resolve(root.cmAccessibility?.ready).then(update);
    root.cmLiveVoice = Object.freeze({ open: (options = {}) => { if (!enabled()) return false; build(); panel.classList.toggle('cm-local-voice-fullscreen', options.fullscreen === true); panel.hidden = false; render(); panel.showModal(); toggle.focus(); return true; }, start, pause: () => pause(false), stop: () => shutdown(), state: () => state });
})(typeof window === 'object' ? window : globalThis);
