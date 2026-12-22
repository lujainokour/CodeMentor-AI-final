const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../src/CodeMentorAI.Mvc/wwwroot/js/accessible-editor.js'), 'utf8');
function harness(ids=['topic-exercise-code']) {
 const nodes=[], events={}, editors=[];let mutation;
 let preferences={learningMode:'accessible',interactionLanguage:'ar',symbolVerbosity:'detailed'};
 class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.dataset={};this.listeners={};this.value='';this.selectionStart=0;this.selectionEnd=0;nodes.push(this);}
  setAttribute(key,value){this.attributes[key]=value;}
  getAttribute(key){return this.attributes[key]??null;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=[...children];}
  insertBefore(child){this.append(child);}
  insertAdjacentElement(where,child){this.sibling=child;}
  after(child){this.sibling=child;}
  closest(selector){return selector==='.coding-editor-panel'&&this.id==='code-editor'?host:null;}
  addEventListener(name,fn){this.listeners[name]=fn;}
  focus(){document.activeElement=this;}
  setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}
  setRangeText(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end);this.selectionStart=this.selectionEnd=start+text.length;}
  dispatchEvent(event){this.lastEvent=event;}
 }
 const host=new Element('div'),help=new Element('p');help.id='editor-help';
 const document={body:host,createElement:tag=>new Element(tag),createTextNode:text=>({textContent:text}),getElementById:id=>nodes.find(n=>n.id===id)||null,querySelectorAll:()=>editors,addEventListener(){}};
 function add(id){const editor=new Element('textarea');editor.id=id;editor.setAttribute('aria-describedby','existing-hint');editor.value='first\n  second';editors.push(editor);return editor;}
 ids.forEach(add);
 const window={document,addEventListener:(name,fn)=>events[name]=fn,cmAccessibility:{confirmed:()=>true,preferences:()=>preferences},MutationObserver:class {constructor(fn){mutation=fn;}observe(){}}};
 vm.runInNewContext(source,{window,document,MutationObserver:window.MutationObserver,Event:class {constructor(type){this.type=type;}},console});
 return {nodes,editors,add,scan:()=>mutation?.(),change:value=>{preferences={...preferences,...value};events['cm-accessibility-change']?.();}};
}
test('lesson textarea receives labelled navigation, LTR source and preserved existing descriptions',()=>{
 const h=harness();const editor=h.editors[0];
 const tools=h.nodes.find(n=>n.className==='cm-editor-tools');assert.ok(tools,'lesson editor has tools');assert.equal(tools.hidden,false);assert.equal(tools.dir,'rtl');assert.equal(editor.dir,'ltr');
 const line=h.nodes.find(n=>n.type==='number');const label=h.nodes.find(n=>n.htmlFor===line.id);assert.ok(label);assert.ok(editor.getAttribute('aria-describedby').includes('existing-hint'));assert.ok(editor.getAttribute('aria-describedby').includes('cm-editor-help'));
 line.value='2';h.nodes.find(n=>n.dataset.action==='go').listeners.click();assert.equal(editor.selectionStart,6);assert.equal(editor.value,'first\n  second');
});
test('dynamic depth editor gets its own tools once with unique ids and descriptions',()=>{
 const h=harness();h.add('depth-try-code');h.scan();h.scan();
 assert.equal(h.nodes.filter(n=>n.className==='cm-editor-tools').length,2);
 const ids=h.nodes.filter(n=>n.id).map(n=>n.id);assert.equal(new Set(ids).size,ids.length);
 for(const editor of h.editors)assert.ok(editor.getAttribute('aria-describedby'));
});
test('mode and interaction changes update all tools without changing source or selection',()=>{
 const h=harness(['topic-exercise-code','depth-try-code']);assert.equal(h.nodes.filter(n=>n.className==='cm-editor-tools').length,2);h.editors[0].setSelectionRange(2,7);
 h.change({learningMode:'standard'});for(const n of h.nodes.filter(n=>n.className==='cm-editor-tools'))assert.equal(n.hidden,true);
 h.change({learningMode:'accessible',interactionLanguage:'en'});for(const n of h.nodes.filter(n=>n.className==='cm-editor-tools'))assert.equal(n.dir,'ltr');
 assert.equal(h.editors[0].value,'first\n  second');assert.equal(h.editors[0].selectionStart,2);assert.equal(h.editors[0].selectionEnd,7);
});
test('workspace keeps stable legacy tool ids and existing help text association',()=>{
 const h=harness(['code-editor']);assert.ok(h.nodes.find(n=>n.id==='cm-code-line'));assert.ok(h.nodes.find(n=>n.id==='cm-editor-tools-title'));assert.equal(h.editors[0].dir,'ltr');
});
