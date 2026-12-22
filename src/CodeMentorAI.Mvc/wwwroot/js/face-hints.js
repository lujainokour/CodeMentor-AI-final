/* Camera hints for the voice mentor (opt-in).
 * Reads head movement and facial expressions in the browser with MediaPipe Face Landmarker, served from this site.
 * No frame is saved, uploaded or sent anywhere: only short signals leave this file:
 *   'shake'    the learner shook their head (usually "no" or "I don't get it")
 *   'nod'      the learner nodded ("yes")
 *   'confused' a furrowed, unsure look held for a moment
 *   'upset'    a sad or frustrated look held for a moment
 * Expressions are only a guess at how someone feels, so the mentor uses them to ask, never to state a feeling. */
(function (root) {
    'use strict';
    const BASE = '/vendor/mediapipe';
    const FPS = 12, CALIBRATE_MS = 3000, SUSTAIN_MS = 1500, MOOD_COOLDOWN_MS = 45000, GESTURE_GAP_MS = 2500;
    // Thresholds. DEFAULTS suit most people; personal training (train/fit below) replaces them with values measured on this learner.
    const DEFAULTS = Object.freeze({ shakeRange: 14, shakeStep: 7, nodRange: 10, nodStep: 5, confused: 0.12, upset: 0.12 });
    const PROFILE_KEY = 'cm-face-profile-v1';
    let P = { ...DEFAULTS };

    /* ---------- Pure helpers (exported for tests) ---------- */
    // Head angles in degrees from MediaPipe's 4x4 facial transformation matrix (column-major).
    function headAngles(d) {
        const yaw = Math.atan2(d[8], d[10]) * 180 / Math.PI;
        const pitch = Math.atan2(-d[9], Math.hypot(d[8], d[10])) * 180 / Math.PI;
        return { yaw, pitch };
    }
    // Number of back-and-forth swings of at least `step` degrees in a series of angles.
    function swings(values, step) {
        // dir: +1 while moving up (tracking the peak), -1 while moving down (tracking the trough), 0 before the first move.
        let count = 0, dir = 0, hi = values[0], lo = values[0];
        for (const v of values) {
            if (dir === 0) {
                hi = Math.max(hi, v); lo = Math.min(lo, v);
                if (v - lo >= step) { dir = 1; hi = v; } else if (hi - v >= step) { dir = -1; lo = v; }
            } else if (dir > 0) {
                if (v > hi) hi = v; else if (hi - v >= step) { count++; dir = -1; lo = v; }
            } else {
                if (v < lo) lo = v; else if (v - lo >= step) { count++; dir = 1; hi = v; }
            }
        }
        return count;
    }
    const range = values => Math.max(...values) - Math.min(...values);
    // samples: [{ t, yaw, pitch }] over about the last 1.8 seconds.
    function detectGesture(samples, p = P) {
        if (samples.length < 6) return null;
        const yaw = samples.map(s => s.yaw), pitch = samples.map(s => s.pitch);
        const yr = range(yaw), pr = range(pitch);
        if (yr >= p.shakeRange && swings(yaw, p.shakeStep) >= 2 && pr < yr * 0.7) return 'shake';
        if (pr >= p.nodRange && swings(pitch, p.nodStep) >= 1 && yr < pr * 0.6) return 'nod';   // a shake must never read as a nod
        return null;
    }
    // A furrowed or uneven brow, squinting and a pressed mouth read as "unsure"; a turned-down mouth with raised inner brows as "upset".
    function moodScores(shapes) {
        const s = {}; for (const c of shapes) s[c.categoryName] = c.score;
        const avg = (a, b) => ((s[a] || 0) + (s[b] || 0)) / 2;
        const confused = avg('browDownLeft', 'browDownRight') * 0.45 + Math.abs((s.browOuterUpLeft || 0) - (s.browOuterUpRight || 0)) * 0.25
            + avg('eyeSquintLeft', 'eyeSquintRight') * 0.2 + avg('mouthPressLeft', 'mouthPressRight') * 0.3 + (s.mouthPucker || 0) * 0.1;
        const upset = avg('mouthFrownLeft', 'mouthFrownRight') * 0.6 + (s.browInnerUp || 0) * 0.3 + avg('mouthLowerDownLeft', 'mouthLowerDownRight') * 0.1;
        return { confused, upset };
    }
    /* ---------- Personal training ----------
     * The learner does each move on request (still face, nods, head shakes, an unsure look, a frustrated look) for a few seconds.
     * fit() measures their own movement size and expression strength and sets thresholds between still and moving;
     * evaluate() then replays every recording through the detector so the result is measured, not assumed. */
    const pct = (v, q) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))] : 0; };
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    // Ranges inside 1.8-second windows, like the live detector sees them.
    function windows(samples, ms = 1800, step = 250) {
        const out = []; if (!samples.length) return out;
        for (let t = samples[0].t; t <= samples[samples.length - 1].t; t += step) { const w = samples.filter(s => s.t >= t && s.t < t + ms); if (w.length >= 6) out.push(w); }
        return out;
    }
    function fit(rec) {
        const p = { ...DEFAULTS }, notes = [];
        const still = windows(rec.neutral || []), stillYaw = pct(still.map(w => range(w.map(s => s.yaw))), 0.95), stillPitch = pct(still.map(w => range(w.map(s => s.pitch))), 0.95);
        const peak = (seg, key) => pct(windows(seg || []).map(w => range(w.map(s => s[key]))), 0.9);
        const shake = peak(rec.shake, 'yaw'), nod = peak(rec.nod, 'pitch');
        // Threshold halfway between the learner's stillness and their real movement, never below what jitter reaches.
        if (shake) { p.shakeRange = clamp(Math.max((stillYaw + shake) / 2, stillYaw + 3), 5, 25); p.shakeStep = p.shakeRange / 2; } else notes.push('no head-shake recording');
        if (nod) { p.nodRange = clamp(Math.max((stillPitch + nod) / 2, stillPitch + 3), 4, 20); p.nodStep = p.nodRange / 2; } else notes.push('no nod recording');
        for (const kind of ['confused', 'upset']) {
            const calm = pct((rec.neutral || []).map(s => s[kind]), 0.5), noisy = pct((rec.neutral || []).map(s => s[kind]), 0.95), face = pct((rec[kind] || []).map(s => s[kind]), 0.75);
            if (!rec[kind]?.length) { notes.push('no ' + kind + ' recording'); continue; }
            if (face - noisy < 0.03) { notes.push(kind + ' look was too close to the still face to tell apart; keeping the default'); continue; }
            p[kind] = clamp(Math.max((face - calm) / 2, noisy - calm + 0.02), 0.04, 0.3);
        }
        return { profile: p, measured: { stillYaw, stillPitch, shake, nod }, notes };
    }
    // Replays the recordings: each move should be found in its own recording and not in the still one.
    function evaluate(rec, p) {
        const found = (seg, want) => windows(seg || []).some(w => detectGesture(w, p) === want);
        const falseMoves = windows(rec.neutral || []).filter(w => detectGesture(w, p)).length;
        const calm = k => pct((rec.neutral || []).map(s => s[k]), 0.5);
        const mood = k => !!rec[k]?.length && pct(rec[k].map(s => s[k]), 0.75) > calm(k) + p[k];
        const moodFalse = k => (rec.neutral || []).filter(s => s[k] > calm(k) + p[k]).length / Math.max(1, (rec.neutral || []).length);
        return { nod: found(rec.nod, 'nod'), shake: found(rec.shake, 'shake'), nodNotShake: !windows(rec.nod || []).some(w => detectGesture(w, p) === 'shake'),
            stillFalseMoves: falseMoves, confused: mood('confused'), upset: mood('upset'), stillFalseConfused: +moodFalse('confused').toFixed(2), stillFalseUpset: +moodFalse('upset').toFixed(2) };
    }
    const api = { headAngles, swings, detectGesture, moodScores, fit, evaluate, windows, DEFAULTS };
    if (typeof module === 'object' && module.exports) { module.exports = api; return; }

    /* ---------- Browser ---------- */
    let landmarker = null, stream = null, video = null, timer = null, onHint = null;
    let startedAt = 0, base = null, baseSamples = [], since = {}, lastMood = 0, history = [], lastGesture = 0;

    async function loadModel() {
        if (landmarker) return landmarker;
        const { FilesetResolver, FaceLandmarker } = await import(BASE + '/vision_bundle.mjs');
        const files = await FilesetResolver.forVisionTasks(BASE + '/wasm');
        const make = delegate => FaceLandmarker.createFromOptions(files, {
            baseOptions: { modelAssetPath: BASE + '/face_landmarker.bin', delegate },
            runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true
        });
        try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
        return landmarker;
    }

    try { const saved = JSON.parse(root.localStorage?.getItem(PROFILE_KEY) || 'null'); if (saved) P = { ...DEFAULTS, ...saved }; } catch { }
    let recording = null;   // while training: every frame's angles and expression scores
    function emit(kind) { if (recording) return; try { onHint?.(kind); } catch { } }

    function tick() {
        if (!video || video.readyState < 2) return;
        const now = performance.now();
        let result; try { result = landmarker.detectForVideo(video, now); } catch { return; }
        const shapes = result?.faceBlendshapes?.[0]?.categories, matrix = result?.facialTransformationMatrixes?.[0]?.data;
        if (!shapes) { since = {}; history = []; return; }   // no face in view: never guess
        if (recording) { recording.push({ t: now, ...(matrix ? headAngles(matrix) : { yaw: NaN, pitch: NaN }), ...moodScores(shapes) }); return; }

        // Head gestures react at once: nods and shakes are deliberate answers.
        if (matrix) {
            history.push({ t: now, ...headAngles(matrix) });
            history = history.filter(s => now - s.t <= 1800);
            if (now - lastGesture > GESTURE_GAP_MS) {
                const g = detectGesture(history);
                if (g) { lastGesture = now; history = []; since = {}; emit(g); return; }
            }
        }

        // Expressions are compared with this learner's own neutral face from the first seconds.
        const score = moodScores(shapes);
        if (now - startedAt < CALIBRATE_MS) { baseSamples.push(score); return; }
        if (!base) {
            const mid = k => { const v = baseSamples.map(x => x[k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)] ?? score[k]; };
            base = { confused: mid('confused'), upset: mid('upset') };
        }
        for (const kind of ['upset', 'confused']) {
            if (score[kind] > base[kind] + P[kind]) {
                since[kind] ??= now;
                if (now - since[kind] >= SUSTAIN_MS && now - lastMood >= MOOD_COOLDOWN_MS) { lastMood = now; since = {}; emit(kind); return; }
            } else {
                delete since[kind];
                base[kind] = base[kind] * 0.98 + score[kind] * 0.02;   // follow slow changes such as lighting
            }
        }
    }

    async function start(hint) {
        if (stream) { onHint = hint; return video; }
        onHint = hint;
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' }, audio: false });
        try {
            video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream;
            await video.play();
            await loadModel();
        } catch (error) { stop(); throw error; }
        startedAt = performance.now(); base = null; baseSamples = []; since = {}; lastMood = 0; history = []; lastGesture = 0;
        timer = setInterval(tick, 1000 / FPS);
        return video;
    }

    function stop() {
        clearInterval(timer); timer = null;
        stream?.getTracks().forEach(t => t.stop()); stream = null;
        if (video) { video.srcObject = null; video = null; }
        onHint = null;
    }

    // Records one training move for the given seconds (camera must be on). Frames with no face are dropped.
    async function record(seconds) {
        if (!stream) throw Error('camera is off');
        recording = []; await new Promise(r => setTimeout(r, Math.max(1, Math.min(8, seconds)) * 1000));
        const out = recording.filter(s => Number.isFinite(s.yaw)); recording = null; history = []; since = {}; return out;
    }
    function useProfile(p) { P = { ...DEFAULTS, ...p }; try { root.localStorage?.setItem(PROFILE_KEY, JSON.stringify(P)); } catch { } }
    function resetProfile() { P = { ...DEFAULTS }; try { root.localStorage?.removeItem(PROFILE_KEY); } catch { } }
    root.cmFaceHints = Object.freeze({ ...api, start, stop, record, useProfile, resetProfile, profile: () => ({ ...P }), active: () => !!stream, supported: () => !!navigator.mediaDevices?.getUserMedia });
})(typeof window !== 'undefined' ? window : globalThis);
