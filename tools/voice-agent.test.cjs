const test = require('node:test'); const assert = require('node:assert');
global.btoa = s => Buffer.from(s, 'binary').toString('base64'); global.atob = s => Buffer.from(s, 'base64').toString('binary');
const v = require('../src/CodeMentorAI.Mvc/wwwroot/js/voice-agent.js');
test('PCM round trip keeps samples', () => {
  const back = v.pcm16Base64ToFloat(v.floatToPcm16Base64(new Float32Array([0, 0.5, -0.5, 1, -1])));
  [0, 0.5, -0.5, 1, -1].forEach((x, i) => assert.ok(Math.abs(back[i] - x) < 0.001));
});
test('spoken lesson titles match lessons, unrelated words do not', () => {
  const lessons = [{ id: 'variables', title: 'Variables and values' }, { id: 'loops', title: 'For loops' }, { id: 'if', title: 'المتغيرات والشروط' }];
  assert.equal(v.matchLesson(lessons, 'for loops').id, 'loops');
  assert.equal(v.matchLesson(lessons, 'Variables').id, 'variables');
  assert.equal(v.matchLesson(lessons, 'المتغيّرات').id, 'if');
  assert.equal(v.matchLesson(lessons, 'cooking recipes'), null);
});
test('tool declarations are valid Gemini function declarations', () => {
  for (const t of v.tools) { assert.match(t.name, /^[a-z_]+$/); assert.ok(t.description); if (t.parameters) for (const r of t.parameters.required || []) assert.ok(t.parameters.properties[r]); }
});
test('Python traceback: finds the student line, not runtime frames', () => {
  const tb = 'Traceback (most recent call last):\n  File "/lib/python311.zip/_pyodide/_base.py", line 573, in eval_code_async\n  File "<exec>", line 3, in <module>\n    print(nme)\nNameError: name \'nme\' is not defined';
  const e = v.locateError(tb);
  assert.equal(e.type, 'NameError'); assert.equal(e.line, 3); assert.match(e.message, /nme/);
});
test('Python syntax error keeps the line and caret column', () => {
  const e = v.locateError('  File "<exec>", line 2\n    if x > 1\n            ^\nSyntaxError: expected \':\'');
  assert.equal(e.type, 'SyntaxError'); assert.equal(e.line, 2); assert.equal(e.pointer, 12);
});
test('C# compiler error gives line, column and code', () => {
  const e = v.locateError('Program.cs(5,31): error CS1002: ; expected');
  assert.deepEqual([e.type, e.line, e.column, e.message], ['CS1002', 5, 31, '; expected']);
});
test('C# runtime exception gives the line from the stack trace', () => {
  const e = v.locateError('Unhandled exception. System.DivideByZeroException: Attempted to divide by zero.\n   at Program.Main() in /box/Program.cs:line 7');
  assert.equal(e.type, 'DivideByZeroException'); assert.equal(e.line, 7);
});
test('normal output is not an error; context marks the failing line', () => {
  assert.equal(v.locateError('Hello, world\n42'), null);
  const c = v.codeContext('a = 1\nb = 2\nprint(c)\nd = 4\ne = 5\nf = 6', 3);
  assert.equal(c.text, 'print(c)'); assert.deepEqual(c.lines.map(l => l.number), [1, 2, 3, 4, 5]); assert.ok(c.lines[2].failing);
  assert.equal(v.codeContext('x', 9), null);
});
test('spoken requests to hang up or mute are recognised in Arabic and English', () => {
  for (const x of ['خلص المكالمة', 'خلص، انهي المكالمة', 'أنهِ المكالمة', 'طفي المايك', 'سكّري المكالمة لو سمحتي', 'End the call.', 'please hang up', 'turn off the microphone']) assert.equal(v.callCommand(x), 'end', x);
  for (const x of ['اكتم المايك', 'mute me', 'Mute the microphone please']) assert.equal(v.callCommand(x), 'mute', x);
  for (const x of ['كيف بدنا ننهي المكالمة', 'لا تخلص المكالمة', "don't end the call", 'how do I end the call', 'خلص تمام', 'افتح الدرس', 'close the page', 'what is a function call']) assert.equal(v.callCommand(x), null, x);
});
test('captions show only what was heard and never cut a word', () => {
  const text = 'Opening the lesson about variables now';
  assert.equal(v.heardText(text, 0, 4, false), '');
  assert.equal(v.heardText(text, 4, 4, true), text);
  const half = v.heardText(text, 2, 4, false); assert.ok(half.length < text.length && text.startsWith(half + ' '));
  assert.equal(v.heardText(text, 1, 0, false), '');
});
