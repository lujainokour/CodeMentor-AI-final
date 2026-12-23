const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/CodeMentorAI.Mvc/wwwroot/js/speech-learning.js');
test('commands match complete phrases and never infer destructive operations', () => {
 assert.deepEqual(api.parseCommand('insert symbol semicolon'), {action:'insert',text:';'});
 assert.deepEqual(api.parseCommand('اذهب إلى السطر 3'), {action:'focus',line:3});
 for(const text of ['delete everything','run code and delete','insert symbol semicolon now','go to line 0','maybe run code']) assert.equal(api.parseCommand(text), null);
});
test('context binds the programming and interaction languages', () => {
 assert.equal(api.makeContext('csharp','ar',{code:'class A {}'}).language,'csharp');
 assert.equal(api.makeContext('python','en',{code:'print(1)'}).code,'print(1)');
 assert.throws(()=>api.makeContext('javascript','en',{}));
 assert.throws(()=>api.makeContext('python','fr',{}));
});
test('English lesson text uses an English voice when one exists, otherwise the interaction voice', () => {
 const hoda={name:'Hoda',lang:'ar-EG'},zira={name:'Zira',lang:'en-US'};
 assert.equal(api.pickVoice([hoda,zira],'ar','A variable is a name').name,'Zira');
 assert.equal(api.pickVoice([hoda,zira],'ar','name يساوي 20').name,'Hoda');
 assert.equal(api.pickVoice([hoda],'ar','A variable is a name').name,'Hoda');
 assert.equal(api.pickVoice([hoda],'en','A variable is a name'),null);
 assert.equal(api.pickVoice([zira],'en','print(1)').name,'Zira');
});
test('trailing punctuation added by speech recognition does not block a complete command', () => {
 assert.deepEqual(api.parseCommand('Insert symbol semicolon.'), {action:'insert',text:';'});
 assert.deepEqual(api.parseCommand('Go to line 3?'), {action:'focus',line:3});
 assert.deepEqual(api.parseCommand('شغل الكود.'), {action:'run'});
 assert.equal(api.parseCommand('run code. delete'), null);
});
test('local transcription audio is encoded as 16 kHz mono 16-bit WAV with clamped samples', () => {
 const wav=api.encodeWav16(new Float32Array([0,0.5,-1,2]));const view=new DataView(wav.buffer);
 assert.equal(String.fromCharCode(...wav.slice(0,4)),'RIFF');assert.equal(String.fromCharCode(...wav.slice(8,12)),'WAVE');
 assert.equal(view.getUint16(22,true),1);assert.equal(view.getUint32(24,true),16000);assert.equal(view.getUint16(34,true),16);
 assert.equal(view.getUint32(40,true),8);assert.equal(wav.length,52);
 assert.equal(view.getInt16(44,true),0);assert.equal(view.getInt16(46,true),16383);assert.equal(view.getInt16(48,true),-32768);assert.equal(view.getInt16(50,true),32767);
 assert.equal(api.validAudio('audio/wav',wav.length,'ar','csharp'),true);
});
test('only supported bounded audio is accepted', () => {
 assert.equal(api.validAudio('audio/webm;codecs=opus',1024,'ar','python'),true);
 assert.equal(api.validAudio('text/html',1024,'en','python'),false);
 assert.equal(api.validAudio('audio/webm',2097153,'en','python'),false);
 assert.equal(api.validAudio('audio/webm',10,'fr','python'),false);
});

// Exercise the browser entry point without a browser package or live microphone.
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../src/CodeMentorAI.Mvc/wwwroot/js/speech-learning.js'), 'utf8');
function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }
const flush = () => new Promise(resolve => setImmediate(resolve));
async function browserHarness({ authGate, failAuthAfterAcquire = false, lessonEditor = null, tutorText = 'Tutor response', interactionLanguage = 'en', commandGate, transcriptionAvailable = true } = {}) {
 const nodes = [];
 class Element {
  constructor(tag) { this.classList = { contains: name => this.className?.split(/\s+/).includes(name) || false }; this.tagName = tag; this.children = []; this.dataset = {}; this.value = ''; this.textContent = ''; this.disabled = false; nodes.push(this); }
  append(...children) { this.children.push(...children); }
  setAttribute() {}
  setRangeText(text,start=0,end=start){this.value=this.value.slice(0,start)+text+this.value.slice(end);}
  dispatchEvent() {}
  focus() {}

  get lastChild() { return this.children.at(-1); }
  closest(selector) { return selector === '[hidden]' ? (this.hidden ? host : null) : host; }
  querySelectorAll() { return nodes.filter(n => n.dataset.en); }
 }
 const host = new Element('div'), editor = new Element('textarea'); host.className = 'coding-editor-panel';
 const staticCode = new Element('code'); staticCode.textContent = 'STATIC EXAMPLE';
 const topic = new Element('textarea'), depth = new Element('textarea');topic.id='topic-exercise-code';depth.id='depth-try-code';editor.id='code-editor'; topic.value='EDITED TOPIC'; depth.value='EDITED DEPTH'; topic.hidden=lessonEditor==='depth';
 const query = selector => selector==='#code-editor' ? (lessonEditor?null:editor) : selector==='#topic-exercise-code' ? (lessonEditor?topic:null) : selector==='#depth-try-code' ? (lessonEditor?depth:null) : selector==='#lesson-code' ? staticCode : selector==='#topic-exercise-run' ? topicRun : selector==='#depth-try-run' ? depthRun : null;
 const documentEvents={};
 const document = { title:'Lesson', createElement: tag => new Element(tag), querySelector: query, getElementById: () => null, addEventListener:(name,fn)=>documentEvents[name]=fn };
 const recognizers=[];
 const requests=[],recorders=[],runs={topic:0,depth:0};
 const topicRun={disabled:false,click:()=>runs.topic++},depthRun={disabled:false,click:()=>runs.depth++};
 let authCalls = 0, microphoneCalls = 0, stopped = 0, constructed = 0, acquired = false;
 const track = { stop() { stopped++; } }, media = { getTracks: () => [track] };
 class Recorder {
  static isTypeSupported() { return true; }
  constructor() { recorders.push(this); constructed++; this.state = 'inactive'; }
  start() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; this.onstop?.(); }
 }
 class Recognition {
  constructor(){recognizers.push(this);}
  start(){this.onstart?.();}
  stop(){this.onend?.();}
  abort(){this.onend?.();}
 }
 const window = { SpeechRecognition:Recognition, document, MediaRecorder: Recorder, addEventListener() {}, cmStorage: { activeLanguage: () => 'python' }, cmAccessibility: { ready: Promise.resolve(), confirmed: () => true, preferences: () => ({ learningMode: 'accessible', interactionLanguage }) } };
 window.cmPath = () => '/pages/student/lesson.html'; const context = { location:{pathname:'/lesson'}, window, document, MediaRecorder: Recorder, console, AbortController, Event:class {constructor(type){this.type=type;}}, setInterval: () => 1, setTimeout: () => 1, clearTimeout() {}, navigator: { mediaDevices: { getUserMedia: async () => { microphoneCalls++; acquired = true; return media; } } }, fetch: async (url, options) => {
  if(url==='/api/assistant/chat'){ requests.push(JSON.parse(options.body)); return {ok:true,json:async()=>({text:tutorText})}; }
  if (url === '/api/auth/status') {
   authCalls++;
   if (authCalls === 1 && authGate) await authGate.promise;
   if (authCalls === 1 && commandGate) await commandGate.promise;
   if (failAuthAfterAcquire && acquired) throw Error('auth connection lost');
   return { ok: true, json: async () => ({ user: { id: 1, email: 'a@example.test' }, csrfToken: 'original-account-token' }) };
  }
  assert.equal(url, '/api/accessibility/speech/status');
  return { ok: true, json: async () => ({ transcriptionAvailable }) };
 } };
 vm.runInNewContext(source, context);
 await flush();
 const start = nodes.find(n => n.dataset.en === 'Start recording');
 const stop = nodes.find(n => n.dataset.en === 'Stop / review recording');
 const consent = nodes.find(n => n.tagName === 'input');
 assert.ok(start && stop && consent, 'speech panel controls were mounted');
 consent.checked = true;
 return { start, stop, requests, recorders, recognizers, topic, depth, nodes, runs, focus:element=>{document.activeElement=element;documentEvents.focusin?.({target:element});}, recognize:nodes.find(n=>n.dataset.en==='Recognize command'), apply:nodes.find(n=>n.dataset.en==='Apply confirmed command'), send:nodes.find(n=>n.dataset.en==='Send reviewed question'), question:nodes.find(n=>n.id==='cm-speech-question'), aiConsent:nodes.filter(n=>n.tagName==='input')[1], counts: () => ({ authCalls, microphoneCalls, stopped, constructed }) };
}
test('repeated recording activation while auth is pending opens only one microphone', async () => {
 const gate = deferred();
 const browser = await browserHarness({ authGate: gate });
 const first = browser.start.onclick();
 await browser.start.onclick();
 assert.equal(browser.counts().authCalls, 1, 'startup lock applies before the first await');
 assert.equal(browser.start.disabled, true);
 gate.resolve();
 await first;
 assert.equal(browser.counts().microphoneCalls, 1);
 assert.equal(browser.counts().constructed, 1);
 browser.stop.onclick();
 await flush();
 assert.ok(browser.counts().stopped >= 1, 'stop releases the microphone');
 assert.equal(browser.start.disabled, false);
});
test('stream acquired before auth revalidation failure is stopped without constructing a recorder', async () => {
 const browser = await browserHarness({ failAuthAfterAcquire: true });
 await browser.start.onclick();
 assert.equal(browser.counts().microphoneCalls, 1);
 assert.equal(browser.counts().constructed, 0);
 assert.equal(browser.counts().stopped, 1, 'locally owned stream is released in finally');
 assert.equal(browser.start.disabled, false);
 assert.equal(browser.stop.disabled, true);
});

for (const [lessonEditor, expected] of [['topic','EDITED TOPIC'],['depth','EDITED DEPTH']]) {
 test(`tutor receives the visible ${lessonEditor} editor draft instead of static lesson code`, async () => {
  const browser=await browserHarness({lessonEditor});
  browser.aiConsent.checked=true;browser.question.value='Explain my edited code';
  await browser.send.onclick();
  assert.equal(browser.requests.length,1);
  assert.equal(browser.requests[0].page.code,expected);
  assert.equal(browser.requests[0].page.kind,'lesson');
 });
}
test('late stop from an older recorder does not unlock or stop a newer recorder',async()=>{
 const browser=await browserHarness();await browser.start.onclick();
 browser.stop.onclick();await flush();await browser.start.onclick();
 assert.equal(browser.recorders.length,2);
 await browser.recorders[0].onstop();
 assert.equal(browser.start.disabled,true);
 assert.equal(browser.stop.disabled,false);
 assert.equal(browser.recorders[1].state,'recording');
 browser.stop.onclick();await flush();
});

test('tutor follows the last focused depth editor even when the topic editor is also visible', async()=>{
 const b=await browserHarness({lessonEditor:'topic'});b.focus(b.depth);b.question.value='Explain this draft';b.aiConsent.checked=true;await b.send.onclick();assert.equal(b.requests[0].page.code,'EDITED DEPTH');
});
test('confirmed edit is refused when the student changes the target editor', async()=>{
 const b=await browserHarness({lessonEditor:'topic'});b.focus(b.depth);b.question.value='insert symbol semicolon';await b.recognize.onclick();assert.equal(b.apply.disabled,false);b.focus(b.topic);
 await b.apply.onclick();assert.equal(b.topic.value,'EDITED TOPIC');assert.equal(b.depth.value,'EDITED DEPTH');
});
test('Arabic tutor answers isolate fenced source left-to-right and keep HTML as inert text',async()=>{
 const b=await browserHarness({interactionLanguage:'ar',tutorText:'شرح\n```csharp\nConsole.WriteLine("<script>bad()</script>");\n```\nنهاية'});
 b.question.value='اشرح الكود';b.aiConsent.checked=true;await b.send.onclick();
 const answer=b.nodes.find(n=>n.className==='cm-speech-answer'),pre=answer.children.find(n=>n.tagName==='pre');assert.ok(pre);assert.equal(pre.dir,'ltr');assert.equal(pre.lang,'en');assert.ok(pre.textContent.includes('<script>bad()</script>'));assert.equal(pre.children.length,0);
});

test('recognizing a command never approves a different transcript edited while session validation is pending',async()=>{
 const gate=deferred(),b=await browserHarness({lessonEditor:'topic',commandGate:gate});
 b.focus(b.topic);b.question.value='insert symbol semicolon';const recognizing=b.recognize.onclick();b.question.value='run code';b.question.oninput();gate.resolve();await recognizing;
 assert.equal(b.apply.disabled,true);
});

test('confirmed Run uses the selected depth editor button rather than a different visible exercise',async()=>{
 const b=await browserHarness({lessonEditor:'topic'});b.focus(b.depth);b.question.value='run code';await b.recognize.onclick();await b.apply.onclick();assert.deepEqual(b.runs,{topic:0,depth:1});
});
test('confirmed symbol inserts at reviewed cursor without deleting selected source',async()=>{
 const b=await browserHarness({lessonEditor:'topic'});b.focus(b.depth);b.depth.selectionStart=2;b.depth.selectionEnd=6;b.question.value='insert symbol semicolon';await b.recognize.onclick();await b.apply.onclick();assert.equal(b.depth.value,'ED;ITED DEPTH');assert.equal(b.topic.value,'EDITED TOPIC');
});
test('Arabic line navigation accepts Arabic and Eastern Arabic digits without changing command boundaries',()=>{
 assert.deepEqual(api.parseCommand('اذهب إلى السطر ٣'),{action:'focus',line:3});
 assert.deepEqual(api.parseCommand('اذهب إلى السطر ۱۲'),{action:'focus',line:12});
 assert.equal(api.parseCommand('اذهب إلى السطر ٠'),null);
 assert.equal(api.parseCommand('اذهب إلى السطر ٣ ثم احذف'),null);
});

test('browser dictation announces listening and reports an empty capture without claiming transcription success',async()=>{
 const b=await browserHarness({transcriptionAvailable:false});b.question.value='Keep my typed question';await b.start.onclick();
 assert.ok(b.nodes.some(n=>n.textContent.includes('Listening')));b.stop.onclick();
 assert.ok(b.nodes.some(n=>n.textContent.includes('No speech was recognized')));assert.equal(b.question.value,'Keep my typed question');assert.equal(b.start.disabled,false);
});
