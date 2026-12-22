const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '../src/CodeMentorAI.Mvc');
const context = { console }; context.window = context;
vm.createContext(context);
for (const file of ['placement-banks.js', 'placement-engine.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'wwwroot/js', file), 'utf8'), context);
}
test('C# placement uses the existing policy and matches the server seed', () => {
    const bank = context.placementBanks.get('csharp');
    assert.ok(bank, 'C# placement bank must exist');
    context.placementEngine.validateBank(bank);
    assert.equal(bank.levelCount, 3);
    assert.equal(bank.questions.length, 9);
    const attempt = { version: 1, languageId: 'csharp', bankVersion: 1, status: 'submitted', answers: bank.questions.map(q => q.correct) };
    assert.equal(context.placementEngine.evaluate(bank, attempt).recommendedStart, 3);
    attempt.answers = bank.questions.map(() => 'unsure');
    assert.equal(context.placementEngine.evaluate(bank, attempt).recommendedStart, 1);
    const seed = JSON.parse(fs.readFileSync(path.join(root, 'Data/Sql/placement-seed.json'), 'utf8')).banks.find(b => b.language === 'csharp');
    assert.ok(seed);
    assert.deepEqual(seed.questions.map(q => [q.id, q.level, q.prompt, q.code, q.options, q.correct]),
        JSON.parse(JSON.stringify(bank.questions.map(q => [q.id, q.level, q.title, q.code, q.options, q.correct]))));
});
test('Existing placement banks keep their language and question counts', () => {
    assert.equal(context.placementBanks.get('python').questions.length, 10);
    assert.equal(context.placementBanks.get('javascript').questions.length, 12);
});
test('Code navigation preserves source, handles CRLF and rejects invalid lines', () => {
    const editor = require('../src/CodeMentorAI.Mvc/wwwroot/js/accessible-editor.js');
    const code = 'int x = 1;\r\n\t  Console.WriteLine(x);\r\n';
    const info = editor.lineInfo(code, 15);
    assert.equal(info.line, 2);
    assert.equal(info.tabs, 1);
    assert.equal(info.spaces, 2);
    assert.equal(info.text, '\t  Console.WriteLine(x);');
    assert.equal(editor.offsetAtLine(code, 2), 12);
    assert.equal(editor.offsetAtLine(code, 3), code.length);
    assert.equal(editor.offsetAtLine(code, 0), null);
    assert.equal(editor.offsetAtLine(code, 4), null);
    assert.equal(editor.offsetAtLine(code, 1.5), null);
    assert.equal(editor.lineInfo('', 0).line, 1);
});
test('Detailed code reading names operators in English and Arabic without changing source', () => {
    const editor = require('../src/CodeMentorAI.Mvc/wwwroot/js/accessible-editor.js');
    const code = 'if (x == 1) { x++; }';
    assert.match(editor.symbolText(code, false), /equals equals/);
    assert.match(editor.symbolText(code, false), /open brace/);
    assert.match(editor.symbolText(code, true), /يساوي يساوي/);
    assert.equal(code, 'if (x == 1) { x++; }');
});
test('Arabic C# placement preserves option order and grading indices', () => {
    const bank = context.placementBanks.get('csharp');
    for (const question of bank.questions) {
        const arabic = context.placementBanks.present(question, 'ar');
        assert.match(arabic.title, /[\u0600-\u06ff]/);
        assert.equal(arabic.options.length, question.options.length);
        assert.equal(arabic.correct, question.correct);
        assert.equal(arabic.code, question.code);
        assert.equal(context.placementBanks.present(question, 'en').title, question.title);
    }
});
test('Indentation preserves selected source and refuses readonly code', () => {
    const api = require('../src/CodeMentorAI.Mvc/wwwroot/js/accessible-editor.js');
    const editor = { value: 'Console.WriteLine(1);', selectionStart: 0, selectionEnd: 20,
        setRangeText(value, start, end) { this.value = this.value.slice(0, start) + value + this.value.slice(end); } };
    assert.equal(api.insertIndentation(editor), true);
    assert.equal(editor.value, '    Console.WriteLine(1);');
    editor.readOnly = true;
    assert.equal(api.insertIndentation(editor), false);
    assert.equal(editor.value, '    Console.WriteLine(1);');
});
test('A temporary status failure keeps settings retryable and preferences unconfirmed', async () => {
    const launcher = { disabled: false };
    const window = { addEventListener() {} };
    const document = { addEventListener() {}, querySelectorAll() { return [launcher]; } };
    const sandbox = { window, document, AbortSignal, fetch: async () => { throw new Error('offline'); } };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(root, 'wwwroot/js/accessibility.js'), 'utf8'), sandbox);
    await window.cmAccessibility.ready;
    assert.equal(window.cmAccessibility.confirmed(), false);
    assert.equal(launcher.disabled, false);
});

test('C# null-coalescing punctuation and Python/C# remainder symbols are pronounced',()=>{
 const navigation=require('../src/CodeMentorAI.Mvc/wwwroot/js/accessible-editor.js');
 assert.equal((navigation.symbolText('value ?? ""',false).match(/question mark/g)||[]).length,2);
 assert.ok(navigation.symbolText('value ?? ""',true).includes('علامة استفهام'));
 assert.ok(navigation.symbolText('5 % 2',true).includes('علامة النسبة المئوية'));
});
