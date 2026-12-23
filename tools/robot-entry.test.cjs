const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../src/CodeMentorAI.Mvc/wwwroot/js/assistant-widget.js'),'utf8');
function harness({signedIn=true,configured=true}={}){
 const nodes=[],events={};let focused=null,voiceOpened=0,updates=0,preferences={interactionLanguage:'ar',learningMode:'standard',narrationEnabled:false};
 class E{
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.dataset={};this.style={};this.listeners={};this.classList={remove(){},toggle(){},add(){},contains(){return false;}};nodes.push(this);}
 append(...children){for(const c of children){this.children.push(c);c.parentNode=this;}}
 prepend(c){this.children.unshift(c);c.parentNode=this;}
 setAttribute(k,v){this.attributes[k]=v;}getAttribute(k){return this.attributes[k];}
 addEventListener(k,fn){this.listeners[k]=fn;}focus(){focused=this;}querySelector(){return null;}
 showModal(){this.open=true;}close(){this.open=false;this.listeners.close?.();}
 }
 const body=new E('body'),head=new E('head');body.append(new E('main'));
 const document={body,head,readyState:'complete',currentScript:{src:'http://localhost/js/assistant-widget.js'},createElement:tag=>new E(tag),createElementNS:(ns,tag)=>new E(tag),getElementById:id=>nodes.find(n=>n.id===id),querySelector:s=>s==='dialog[open]'?nodes.find(n=>n.tagName==='dialog'&&n.open):null,addEventListener(){}};
 const available=()=>configured&&preferences.learningMode==='accessible'&&preferences.narrationEnabled;
 const window={addEventListener:(name,fn)=>events[name]=fn,dispatchEvent:()=>true,cmAccessibility:{confirmed:()=>signedIn,preferences:()=>preferences,update:async change=>{updates++;preferences={...preferences,...change};events['cm-accessibility-change']?.();}},cmVoiceAgent:{available,prepare:async()=>available(),openChooser:()=>{voiceOpened++;return true;}}};
 window.cmPath = () => '/index.html'; vm.runInNewContext(source,{window,document,location:{pathname:'/',origin:'http://localhost'},URL,decodeURIComponent,navigator:{mediaDevices:{}},CustomEvent:class{constructor(type){this.type=type;}},console});
 return {body,nodes,get:id=>nodes.find(n=>n.id===id),get focused(){return focused;},get updates(){return updates;},get voiceOpened(){return voiceOpened;},preferences:()=>preferences};
}
test('voice access is first in keyboard order without stealing initial focus',()=>{
 const h=harness();assert.equal(h.body.children[0].id,'cm-assistant-entry');assert.equal(h.focused,null);h.body.children[0].onclick();assert.equal(h.get('cm-robot-chooser').open,true);assert.equal(h.focused,h.get('cm-robot-voice-choice'));
});
test('explicit voice choice enables existing accessible preferences and opens real voice setup',async()=>{
 const h=harness();await h.get('cm-robot-voice-choice').onclick();assert.equal(h.updates,1);assert.equal(h.preferences().learningMode,'accessible');assert.equal(h.preferences().narrationEnabled,true);assert.equal(h.voiceOpened,1);
});
test('signed-out access explains sign-in and never enables preferences or starts voice',async()=>{
 const h=harness({signedIn:false});await h.get('cm-robot-voice-choice').onclick();assert.equal(h.updates,0);assert.equal(h.voiceOpened,0);assert.equal(h.get('cm-robot-signin').hidden,false);
});
test('unconfigured provider is reported honestly while keyboard and text remain available',async()=>{
 const h=harness({configured:false});await h.get('cm-robot-voice-choice').onclick();assert.equal(h.voiceOpened,0);assert.equal(h.get('cm-robot-voice-choice').disabled,false);assert.ok(h.get('cm-robot-entry-status').textContent.includes('غير متاحة'));
});
