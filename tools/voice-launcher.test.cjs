const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../src/CodeMentorAI.Mvc/wwwroot/js/voice-agent.js'),'utf8');
async function harness(lateAssistant=false, login=null){
 const nodes=[],events={},windowEvents={};let focus=null,audioStarts=0,role='student',prefs={learningMode:'accessible',narrationEnabled:true,interactionLanguage:'en'};
 class E {
  constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.listeners={};this.dataset={};nodes.push(this);}
  get isConnected(){return this===body||!!this.parentNode?.isConnected;}
  append(...nodes){for(const n of nodes){n.remove?.();this.children.push(n);n.parentNode=this;}}
  prepend(n){n.remove?.();this.children.unshift(n);n.parentNode=this;}
  insertBefore(n,b){n.remove?.();const index=this.children.indexOf(b);this.children.splice(index<0?this.children.length:index,0,n);n.parentNode=this;}
  remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(n=>n!==this);this.parentNode=null;}}
  setAttribute(k,v){this.attributes[k]=v;}
  getAttribute(k){return this.attributes[k];}
  addEventListener(k,v){this.listeners[k]=v;}
  focus(){focus=this;}
  showModal(){this.open=true;}
  close(){this.open=false;this.listeners.close?.();}
  querySelectorAll(){return [];}
  get firstElementChild(){return this.children[0];}get lastChild(){return this.children.at(-1);}
 }
 const body=new E('body'),main=new E('main'),assistant=new E('button');assistant.id='cm-assistant-launcher';assistant.setAttribute('aria-haspopup','dialog');body.append(main);if(!lateAssistant)body.append(assistant);
 const document={body,documentElement:body,createElement:t=>new E(t),createElementNS:(ns,t)=>new E(t),get activeElement(){return focus||body;},getElementById:id=>nodes.find(n=>n.id===id&&n.isConnected),querySelector:s=>s==='main'?main:null,querySelectorAll:()=>[],addEventListener:(k,v)=>events[k]=v};
 const window={document,addEventListener:(k,v)=>windowEvents[k]=v,cmAccessibility:{confirmed:()=>true,role:()=>role,preferences:()=>prefs,ready:Promise.resolve(),update:async change=>{prefs={...prefs,...change};await windowEvents['cm-accessibility-change']?.();}},dispatchEvent:event=>{windowEvents[event.type]?.(event);return true;},AudioContext:class{constructor(){audioStarts++;throw Error('audio must not start on discovery');}}};window.top=window;
 let pending=login?JSON.stringify({id:String(login.id??1),at:Date.now()}):null;window.sessionStorage={getItem:()=>pending,removeItem:()=>{pending=null;}};
 const requests=[];vm.runInNewContext(source,{window,document,location:{pathname:'/',search:''},URL,fetch:async url=>{requests.push(url);return {json:async()=>url==='/api/auth/status'?{user:{id:1,role:login?.role||'student'},csrfToken:'test-token'}:{provider:'gemini'}};},CustomEvent:class{constructor(type){this.type=type;}},setTimeout:()=>0,clearInterval(){},console});
 await new Promise(resolve=>setImmediate(resolve));
 return {document,body,main,assistant,nodes,events,windowEvents,window,requests,setRole(r){role=r;},get audioStarts(){return audioStarts;},get focus(){return focus;}};
}
test('voice entry is integrated with assistant instead of a page banner and stays silent until explicitly started',async()=>{
 const h=await harness();assert.equal(h.document.getElementById('cm-voice-start'),undefined);const trigger=h.document.getElementById('cm-assistant-launcher');assert.ok(trigger);assert.equal(h.document.getElementById('cm-voice-launcher'),undefined);assert.equal(trigger.getAttribute('aria-haspopup'),'dialog');assert.equal(h.audioStarts,0);assert.equal(h.focus,null);
});
test('voice card opens with labelled controls and closes with focus restored to its trigger',async()=>{
 const h=await harness(),trigger=h.document.getElementById('cm-assistant-launcher');assert.ok(trigger);h.window.cmVoiceAgent.openChooser();const card=h.document.getElementById('cm-voice-menu');assert.equal(card.open,true);assert.equal(trigger.getAttribute('aria-expanded'),'true');assert.ok(h.document.getElementById(card.getAttribute('aria-labelledby')));card.close();assert.equal(trigger.getAttribute('aria-expanded'),'false');assert.equal(h.focus,trigger);assert.equal(h.audioStarts,0);
});
test('unrelated keyboard input never starts a voice call; leaving accessible mode keeps voice available',async()=>{
 const h=await harness();h.events.keydown?.({key:'a',target:h.main,preventDefault(){throw Error('ordinary input intercepted');}});assert.equal(h.window.cmVoiceAgent.state(),'off');assert.equal(h.audioStarts,0);await h.window.cmAccessibility.update({learningMode:'standard'});assert.equal(h.window.cmVoiceAgent.available(),true);assert.ok(h.document.getElementById('cm-voice-menu'));assert.equal(h.assistant.isConnected,true);
});

test('late text assistant replaces the standalone entry without duplicate launchers',async()=>{
 const h=await harness(true);h.body.append(h.assistant);h.windowEvents['cm-assistant-ready']();h.windowEvents['cm-assistant-ready']();assert.equal(h.assistant.parentNode,h.body);assert.equal(h.document.getElementById('cm-voice-launcher'),undefined);assert.equal(h.window.cmVoiceAgent.available(),true);
});
test('Arabic labels follow saved preferences without starting audio',async()=>{
 const h=await harness(true);await h.window.cmAccessibility.update({interactionLanguage:'ar'});const trigger=h.document.getElementById('cm-voice-launcher');assert.equal(trigger.getAttribute('aria-label'),'المساعد الصوتي');assert.equal(h.document.getElementById('cm-voice-menu').dir,'rtl');assert.equal(h.document.getElementById('cm-voice-begin').textContent,'بدء المحادثة');assert.equal(h.audioStarts,0);
});
test('losing the student session with the card open restores focus to the existing text assistant',async()=>{
 const h=await harness();h.window.cmVoiceAgent.openChooser();h.setRole('company');await h.window.cmAccessibility.update({});assert.equal(h.window.cmVoiceAgent.available(),false);assert.equal(h.focus,h.assistant);assert.equal(h.assistant.parentNode,h.body);assert.equal(h.document.getElementById('cm-voice-menu'),undefined);
});

test('standard login proceeds without a post-login dialog or microphone',async()=>{
 const h=await harness(false,{id:1});
 assert.equal(h.document.getElementById('cm-login-learning-choice'),undefined);
 assert.equal(h.window.cmAccessibility.preferences().learningMode,'standard');
 assert.equal(h.window.cmAccessibility.preferences().narrationEnabled,false); assert.equal(h.audioStarts,0);
 await h.windowEvents['cm-accessibility-ready'](); assert.equal(h.audioStarts,0);
});
test('another account or a non-student cannot receive the pending student choice',async()=>{
 for(const login of [{id:99},{id:1,role:'company'}]) { const h=await harness(false,login); assert.equal(h.document.getElementById('cm-login-learning-choice'),undefined); assert.equal(h.audioStarts,0); }
});
