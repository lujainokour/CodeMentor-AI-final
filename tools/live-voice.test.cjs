const test = require('node:test');
const assert = require('node:assert/strict');
const live = require('../src/CodeMentorAI.Mvc/wwwroot/js/live-voice.js');

const RATE = 16000;
function tone(seconds, amplitude, frequency = 220) { const out = new Float32Array(Math.round(seconds * RATE)); for (let i = 0; i < out.length; i++) out[i] = amplitude * Math.sin(2 * Math.PI * frequency * i / RATE); return out; }
function noise(seconds, amplitude) { const out = new Float32Array(Math.round(seconds * RATE)); let seed = 7; for (let i = 0; i < out.length; i++) { seed = (seed * 16807) % 2147483647; out[i] = amplitude * (seed / 2147483647 * 2 - 1); } return out; }
function feed(vad, ...chunks) { const events = []; for (const chunk of chunks) for (let i = 0; i < chunk.length; i += 128) events.push(...vad.push(chunk.subarray(i, i + 128))); return events; }

test('a spoken sentence between silences is one utterance with pre-roll and short trailing silence', () => {
    const vad = live.createVad();
    const events = feed(vad, noise(1, 0.001), tone(1.2, 0.2), noise(1.2, 0.001));
    assert.deepEqual(events.map(e => e.type), ['start', 'end']);
    const seconds = events[1].samples.length / RATE;
    assert.ok(seconds > 1.2 && seconds < 1.9, `utterance length ${seconds}s`);
});

test('a short pause inside a sentence does not cut it', () => {
    const vad = live.createVad();
    const events = feed(vad, noise(0.5, 0.001), tone(0.8, 0.2), noise(0.4, 0.001), tone(0.8, 0.2), noise(1.2, 0.001));
    assert.deepEqual(events.map(e => e.type), ['start', 'end']);
});

test('a key click or cough is discarded, steady silence produces nothing', () => {
    const vad = live.createVad();
    assert.deepEqual(feed(vad, noise(2, 0.001)).map(e => e.type), []);
    assert.deepEqual(feed(vad, tone(0.15, 0.3), noise(1.2, 0.001)).map(e => e.type), ['start', 'discard']);
});

test('steady background noise that never ends becomes the new noise floor', () => {
    const vad = live.createVad({ maxFrames: 100 });
    const events = feed(vad, noise(0.3, 0.001), noise(2.5, 0.03));
    assert.equal(events.filter(e => e.type === 'end').length, 1);
    assert.ok(vad.noise > 0.01, 'floor learned from the noise');
    assert.equal(feed(vad, noise(2, 0.03)).filter(e => e.type === 'start').length, 0);
});

test('48 kHz microphone audio is resampled to 16 kHz continuously across frames', () => {
    const resample = live.makeResampler(48000);
    let total = 0; for (let i = 0; i < 375; i++) total += resample(new Float32Array(128).fill(0.5)).length;   // one second
    assert.ok(Math.abs(total - 16000) <= 2, `got ${total} samples`);
    const same = live.makeResampler(16000)(Float32Array.of(0.1, 0.2));
    assert.deepEqual(Array.from(same).map(x => +x.toFixed(2)), [0.1, 0.2]);
});

test('spoken commands are matched in Arabic and English with natural variants', () => {
    const cases = {
        'اقرأ الدرس': 'readLesson', 'لو سمحت اقرالي الدرس.': 'readLesson', 'Read the lesson': 'readLesson',
        'اقرأ الكود': 'readCode', 'read my code': 'readCode', 'اقرأ المخرجات': 'readOutput', 'Read the error.': 'readOutput',
        'شغّل الكود': 'run', 'Run the code.': 'run', 'نفذ البرنامج': 'run', 'كرر': 'repeat', 'say that again': 'repeat',
        'مساعدة': 'help', 'What can I say?': 'help', 'توقف عن الاستماع': 'pause', 'صف السطر': 'describe'
    };
    for (const [spoken, action] of Object.entries(cases)) assert.equal(live.matchCommand(spoken)?.action, action, spoken);
    assert.deepEqual(live.matchCommand('اذهب إلى السطر ٣'), { action: 'focus', line: 3 });
    assert.deepEqual(live.matchCommand('روح على السطر ثلاثة'), { action: 'focus', line: 3 });
    assert.deepEqual(live.matchCommand('Go to line 12.'), { action: 'focus', line: 12 });
    assert.deepEqual(live.matchCommand('أدرج فاصلة منقوطة'), { action: 'insert', text: ';' });
    assert.deepEqual(live.matchCommand('insert symbol open parenthesis'), { action: 'insert', text: '(' });
});

test('questions are not mistaken for commands', () => {
    for (const q of ['ما هو المتغير في بايثون؟', 'How do I run a loop ten times?', 'ليش الكود ما بشتغل؟', 'Can you explain line 3 of my code?', 'run', 'insert a loop here'])
        assert.equal(q === 'run' ? live.matchCommand(q)?.action : live.matchCommand(q), q === 'run' ? 'run' : null, q);
});

test('replies are spoken without visual formatting, and code is read symbol by symbol', () => {
    const parts = live.spokenParts('**المتغير** اسم لقيمة.\n\n• مثال:\n```python\nx = 1\n```\nℹ️ جواب عام.', true, (code) => 'رمز: ' + code);
    assert.deepEqual(parts.map(p => p.text), ['المتغير اسم لقيمة.', 'مثال:', 'الكود: رمز: x = 1', 'جواب عام.']);
    assert.equal(parts[2].code, true);
});

test('a screen reader reading the page into the microphone is recognised as an echo, a question is not', () => {
    const pageText = 'Variables and values. A variable is a name that refers to a value you can use and update.';
    assert.equal(live.echoesPage('A variable is a name that refers to a value', pageText), true);
    assert.equal(live.echoesPage('What is a variable in Python exactly', pageText), false);
    assert.equal(live.echoesPage('a variable', pageText), false);
});

test('separator symbols from lesson titles are read as pauses, not as symbol names', () => {
    const parts = live.spokenParts('المتغيرات (Variables) · Python\nالناتج: Lujain | Loji', true, null);
    assert.deepEqual(parts.map(p => p.text), ['المتغيرات (Variables), Python', 'الناتج: Lujain, Loji']);
});
