/* Explicit, account-bound speech tools; no automatic recording or playback. */
(function(root){
'use strict';
const languages=['python','csharp'], speechLanguages=['en','ar'];
function makeContext(language,interaction,data){
 if(!languages.includes(language)||!speechLanguages.includes(interaction))throw Error('Unsupported language');
 const out={language,kind:data.kind||'lesson',path:data.path||'',title:data.title||'',item:data.item||'',heading:data.heading||'',excerpt:String(data.excerpt||'').slice(0,6000),code:String(data.code||'').slice(0,12000),error:String(data.error||'').slice(0,3000)};
 return out;
}
function encodeWav16(samples){
 const view=new DataView(new ArrayBuffer(44+samples.length*2)),text=(at,value)=>{for(let i=0;i<value.length;i++)view.setUint8(at+i,value.charCodeAt(i));};
 text(0,'RIFF');view.setUint32(4,36+samples.length*2,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
 view.setUint32(24,16000,true);view.setUint32(28,32000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++){const s=Math.max(-1,Math.min(1,samples[i]||0));view.setInt16(44+i*2,s<0?s*0x8000:s*0x7fff,true);}
 return new Uint8Array(view.buffer);
}
async function toWav16k(blob){
 const Context=root.AudioContext||root.webkitAudioContext;if(!Context||!root.OfflineAudioContext)throw Error('Audio conversion unavailable');
 const context=new Context();let decoded;try{decoded=await context.decodeAudioData(await blob.arrayBuffer());}finally{context.close?.();}
 const offline=new OfflineAudioContext(1,Math.max(1,Math.ceil(decoded.duration*16000)),16000);const source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start();
 return new Blob([encodeWav16((await offline.startRendering()).getChannelData(0))],{type:'audio/wav'});
}
/** English-only text (e.g. an English lesson body) is read by an English voice when one exists; otherwise the interaction language's voice is used. */
function pickVoice(voices,interaction,text){
 const base=v=>String(v.lang).toLowerCase().split('-')[0],textLanguage=/[\u0600-\u06FF]/.test(text)?'ar':'en';
 return voices.find(v=>base(v)===textLanguage)||voices.find(v=>base(v)===interaction)||null;
}
function validAudio(mime,size,language,programmingLanguage){return /^audio\/(webm|ogg|mp4|wav)(;codecs=[\w., -]+)?$/i.test(mime)&&size>0&&size<=2097152&&speechLanguages.includes(language)&&languages.includes(programmingLanguage);}
function parseCommand(value){
 const text=String(value).trim().toLowerCase().replace(/[\s.!?؟،,]+$/u,'').replace(/[٠-٩۰-۹]/g,digit=>String(digit.charCodeAt(0)-(digit<='٩'?0x660:0x6f0)));
 const line=text.match(/^(?:go to line|اذهب إلى السطر) ([1-9][0-9]{0,4})$/);
 if(line)return {action:'focus',line:Number(line[1])};
 if(['describe line','صف السطر'].includes(text))return {action:'describe'};
 if(['run code','شغل الكود'].includes(text))return {action:'run'};
 const symbols={'semicolon':';','colon':':','open parenthesis':'(','close parenthesis':')','open brace':'{','close brace':'}','equals':'=','فاصلة منقوطة':';','نقطتان':':','فتح قوس':'(','إغلاق قوس':')'};
 const match=text.match(/^(?:insert symbol|أدرج الرمز) (.+)$/);
 return match&&Object.hasOwn(symbols,match[1])?{action:'insert',text:symbols[match[1]]}:null;
}
const api={parseCommand,makeContext,validAudio,encodeWav16,pickVoice};
if(typeof module==='object'&&module.exports)module.exports=api;
root.cmSpeechApi=Object.freeze(api);
if(!root.document)return;
let lastEditor=null;
let panel,editor,question,status,answer,command,apply,speechConsent,aiConsent,record,stopRecord;
let configuration='',generation=0,recorder,recognition,stream,timer,abort,conversationId=null,pending=null,recording=false,asking=false,captureVersion=0,lastIdentity=null;
const prefs=()=>root.cmAccessibility?.preferences();
const ar=()=>prefs()?.interactionLanguage==='ar';
const t=(en,arabic)=>ar()?arabic:en;
const lang=()=>root.cmStorage?.activeLanguage?.()||root.pythonCurriculum?.id||root.activeCurriculum?.id||'';
const active=()=>root.cmAccessibility?.confirmed()&&prefs()?.learningMode==='accessible'&&languages.includes(lang());
const report=(en,arabic)=>{if(status)status.textContent=t(en,arabic||en);};
const node=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
function stop(){captureVersion++;recording=false;clearTimeout(timer);if(recorder?.state==='recording')recorder.stop();if(recognition){recognition.onresult=null;recognition.abort();}stream?.getTracks().forEach(track=>track.stop());stream=null;root.speechSynthesis?.cancel();if(record)record.disabled=false;if(stopRecord)stopRecord.disabled=true;}
function reset(){generation++;abort?.abort();stop();pending=null;conversationId=null;if(question)question.value='';if(answer)answer.textContent='';if(command)command.textContent='';if(apply)apply.disabled=true;}
async function json(url,options={}){const response=await fetch(url,{credentials:'same-origin',cache:'no-store',...options});if(!response.ok){let code='';try{code=(await response.json())?.error?.code||'';}catch{}throw Object.assign(Error('Request failed'),{status:response.status,code});}return response.json();}
function identity(session){return session.user?`${session.user.id}:${session.user.email}`:null;}
async function capture(){
 const started=generation, codeLanguage=lang(), interaction=prefs()?.interactionLanguage;
 const session=await json('/api/auth/status');if(started!==generation||codeLanguage!==lang()||interaction!==prefs()?.interactionLanguage||!active()||!session.user||!session.csrfToken)throw Error('Session unavailable');
 const id=identity(session);if(lastIdentity&&lastIdentity!==id){reset();lastIdentity=id;throw Error('Account changed');}lastIdentity=id;
 return {id,csrf:session.csrfToken,language:lang(),interaction:prefs().interactionLanguage,generation};
}
async function current(token){if(generation!==token.generation)return false;const session=await json('/api/auth/status');if(generation!==token.generation)return false;const valid=active()&&identity(session)===token.id&&lang()===token.language&&prefs().interactionLanguage===token.interaction&&generation===token.generation;if(!valid)reset();return valid;}
function visibleEditor(candidate){return candidate&&candidate.isConnected!==false&&!candidate.closest('[hidden]');}
function activeEditor(){
 if(visibleEditor(lastEditor))return lastEditor;
 const workspace=document.querySelector('#code-editor');if(visibleEditor(workspace))return workspace;
 const exercise=document.querySelector('#topic-exercise-code');const depth=document.querySelector('#depth-try-code');return visibleEditor(exercise)?exercise:visibleEditor(depth)?depth:null;
}
document.addEventListener('focusin',event=>{
 const candidate=event.target;
 if(['code-editor','topic-exercise-code','depth-try-code'].includes(candidate?.id)&&visibleEditor(candidate))lastEditor=candidate;
});
function codeText(){const currentEditor=activeEditor();return currentEditor?currentEditor.value:document.querySelector('#lesson-code')?.textContent||'';}
function outputText(){
 const outputId={'code-editor':'program-output','topic-exercise-code':'topic-exercise-output','depth-try-code':'depth-try-output'}[activeEditor()?.id];
 return document.getElementById(outputId||'lesson-output')?.textContent||'';
}
function lessonText(){return document.querySelector('#lesson-explanation, #lesson-content, .lesson-content, .lesson-body')?.textContent?.trim()||document.querySelector('main h1')?.textContent||'';}
function say(text){
 root.speechSynthesis?.cancel();if(!active())return;
 const synth=root.speechSynthesis;if(!synth){report('Speech playback is unavailable.','القراءة الصوتية غير متاحة.');return;}
 const content=String(text??'').trim();if(!content){report('Nothing to read yet.','لا يوجد شيء لقراءته بعد.');return;}
 const voice=pickVoice(synth.getVoices(),prefs().interactionLanguage,content);
 if(!voice){report('No matching voice is installed. Use the visible text or install a voice for this language.','لا يوجد صوت مثبت لهذه اللغة. استخدم النص أو ثبّت صوتاً مناسباً.');return;}
 const utterance=new SpeechSynthesisUtterance(content.slice(0,14000));utterance.lang=voice.lang;utterance.voice=voice;utterance.rate=prefs().speechRate||1;
 utterance.onerror=event=>{if(!['canceled','interrupted'].includes(event?.error))report('Speech playback failed. Use the visible text.','تعذّرت القراءة الصوتية. استخدم النص الظاهر.');};synth.speak(utterance);
}
root.cmSpeech=Object.freeze({speak:say,stop:()=>root.speechSynthesis?.cancel()});
// Shared with the live voice conversation (live-voice.js), which replaces this panel when it is turned on.
root.cmSpeechPage=Object.freeze({activeEditor,codeText,outputText,lessonText,lang});
function review(text){question.value=String(text).slice(0,2000);report('Review and edit the transcript before sending or recognizing a command.','راجع النص وعدّله قبل إرساله أو التعرف على أمر.');}
async function startRecording(){
 if(recording)return;
 if(!speechConsent.checked){report('Consent to audio processing is required.','يلزم الموافقة على معالجة الصوت.');return;}
 recording=true;record.disabled=true;stopRecord.disabled=false;const attempt=++captureVersion;let acquired=null,transferred=false;
 try{
 const token=await capture();if(attempt!==captureVersion)return;const state=await json('/api/accessibility/speech/status',{headers:{'X-CSRF-Token':token.csrf}});if(!await current(token)||attempt!==captureVersion)return;
 if(state.transcriptionAvailable){
 if(!navigator.mediaDevices?.getUserMedia||!root.MediaRecorder)throw Error('Microphone recording is unavailable');
 const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(x=>MediaRecorder.isTypeSupported(x));if(!mime)throw Error('Supported recording format unavailable');
 acquired=await navigator.mediaDevices.getUserMedia({audio:true});if(!await current(token)||attempt!==captureVersion)return;stream=acquired;
 const chunks=[];let size=0,tooLarge=false;
 const ownedStream=acquired;const ownedRecorder=new MediaRecorder(ownedStream,{mimeType:mime});recorder=ownedRecorder;recording=true;record.disabled=true;stopRecord.disabled=false;
 recorder.ondataavailable=e=>{size+=e.data.size;if(size>2097152){tooLarge=true;stop();}else chunks.push(e.data);};
 recorder.onstop=async()=>{
 ownedStream.getTracks().forEach(x=>x.stop());if(recorder===ownedRecorder){stream=null;recording=false;record.disabled=false;stopRecord.disabled=true;clearTimeout(timer);}
 try{if(tooLarge||!validAudio(mime,size,token.interaction,token.language))throw Error('Recording empty or too large');if(!speechConsent.checked||!await current(token))return;
 let blob=new Blob(chunks,{type:mime}),sentMime=mime;if(state.requiredMimeType==='audio/wav'){blob=await toWav16k(blob);sentMime='audio/wav';if(!validAudio(sentMime,blob.size,token.interaction,token.language))throw Error('Recording empty or too large');}if(!speechConsent.checked||!await current(token))return;const audio=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
 abort=new AbortController();const result=await json('/api/accessibility/speech/transcribe',{method:'POST',signal:abort.signal,headers:{'Content-Type':'application/json','X-CSRF-Token':token.csrf},body:JSON.stringify({audio,mimeType:sentMime,language:token.interaction,programmingLanguage:token.language,consent:true})});if(await current(token))review(result.text||result.transcript||'');
 }catch(error){if(generation!==token.generation)return;if(error?.code==='no_speech')report('No clear speech was detected. Check the microphone, speak closer and try again, or type your question.','لم يُلتقط كلام واضح. تأكد من الميكروفون واقترب منه وحاول مجددًا، أو اكتب سؤالك.');else report('Transcription unavailable. Type your question.','تعذّر تحويل الصوت. اكتب سؤالك.');}
 };
 recorder.start(250);transferred=true;timer=setTimeout(stop,30000);report('Recording. Stop to review; maximum 30 seconds.','جارٍ التسجيل. أوقفه للمراجعة؛ الحد 30 ثانية.');
 }else{
 const Recognition=root.SpeechRecognition||root.webkitSpeechRecognition;if(!Recognition)throw Error('Browser dictation unavailable');
 const ownedRecognition=new Recognition();recognition=ownedRecognition;recognition.lang=token.interaction==='ar'?'ar-JO':'en-US';recognition.continuous=false;recognition.interimResults=false;
 let receivedResult=false,recognitionFailed=false;
 recognition.onstart=()=>{if(recognition===ownedRecognition&&attempt===captureVersion)report('Listening. Stop to review; maximum 30 seconds.','جارٍ الاستماع. أوقف التسجيل للمراجعة؛ الحد 30 ثانية.');};
 recognition.onresult=async event=>{receivedResult=true;try{if(recognition===ownedRecognition&&await current(token))review(event.results[0][0].transcript);}catch{if(generation===token.generation)report('Session unavailable. Type your question.','الجلسة غير متاحة. اكتب سؤالك.');}};
 recognition.onerror=()=>{recognitionFailed=true;if(recognition===ownedRecognition&&attempt===captureVersion)report('Browser dictation failed. Type your question.','تعذّر الإملاء. اكتب سؤالك.');};
 recognition.onend=()=>{if(recognition!==ownedRecognition)return;recording=false;record.disabled=false;stopRecord.disabled=true;clearTimeout(timer);if(!receivedResult&&!recognitionFailed&&generation===token.generation)report('No speech was recognized. Try again or type your question.','لم يتم التعرّف على كلام. حاول مجددًا أو اكتب سؤالك.');};
 recording=true;record.disabled=true;stopRecord.disabled=false;report('Waiting for the browser microphone service…','بانتظار خدمة الميكروفون في المتصفح…');recognition.start();transferred=true;timer=setTimeout(()=>ownedRecognition.stop(),30000);
 }
 }catch(error){if(attempt===captureVersion)stop();report('Speech recording unavailable. Check microphone permission or type your question.','التسجيل غير متاح. تحقق من إذن الميكروفون أو اكتب سؤالك.');}finally{if(!transferred)acquired?.getTracks().forEach(track=>track.stop());if(attempt===captureVersion&&!transferred){recording=false;record.disabled=false;stopRecord.disabled=true;}}
}
function renderAnswer(text){
 answer.textContent='';
 // Render only fenced source as LTR text; never interpret model output as HTML.
 for(const part of String(text).split(/(```[a-zA-Z0-9+#.-]*\n[\s\S]*?```)/g)){
  if(part.startsWith('```')){const pre=node('pre');pre.dir='ltr';pre.lang='en';pre.textContent=part.replace(/^```[^\n]*\n/,'').replace(/```$/,'');answer.append(pre);}
  else if(part){const paragraph=node('div',part);paragraph.dir='auto';answer.append(paragraph);}
 }
}
async function send(){
 if(asking)return;
 if(!aiConsent.checked||!question.value.trim()){report('Enter a question and consent to sharing AI context.','اكتب سؤالاً ووافق على مشاركة السياق مع المعلّم.');return;}
 asking=true;try{const token=await capture();if(!aiConsent.checked)return;const context=makeContext(token.language,token.interaction,{path:location.pathname,title:document.title,kind:document.querySelector('#code-editor')?'workspace':'lesson',excerpt:lessonText(),code:codeText(),error:outputText()});
 abort=new AbortController();report('Asking the tutor…','جارٍ سؤال المعلّم…');const result=await json('/api/assistant/chat',{method:'POST',signal:abort.signal,headers:{'Content-Type':'application/json','X-CSRF-Token':token.csrf},body:JSON.stringify({question:question.value.slice(0,2000),consent:true,conversationId,lang:token.interaction,page:context})});
 if(await current(token)){renderAnswer(result.text||'');conversationId=result.conversationId||null;report('Tutor explanation ready.','شرح المعلّم جاهز.');}
 }catch(error){report('Tutor unavailable. Your question remains editable.','المعلّم غير متاح. يمكنك تعديل سؤالك.');}finally{asking=false;}
}
async function prepareCommand(){
 const target=activeEditor(),text=question.value,code=target?.value,position=target?.selectionStart;
 const parsed=parseCommand(text);pending=null;apply.disabled=true;
 if(!parsed){command.textContent=t('Command not recognized. Supported: go to line 3; describe line; insert symbol semicolon; run code.','الأمر غير معروف. أمثلة: اذهب إلى السطر 3؛ صف السطر؛ أدرج الرمز فاصلة منقوطة؛ شغل الكود.');return;}
 try{
  const token=await capture();
  if(question.value!==text||activeEditor()!==target||target?.value!==code)return;
  pending={parsed,token,target,code,position};
  command.textContent=t('Recognized command — review then Apply: ','الأمر المعروف — راجعه ثم طبّق: ')+text;apply.disabled=false;
 }catch{report('Session unavailable.','الجلسة غير متاحة.');}
}
async function applyCommand(){const proposal=pending;pending=null;apply.disabled=true;if(!proposal||!await current(proposal.token))return;if(activeEditor()!==proposal.target||proposal.target?.value!==proposal.code){report('Code or editor changed. Review the command again.','تغيّر الكود أو المحرر. راجع الأمر مرة أخرى.');return;}editor=proposal.target;const c=proposal.parsed;if(!editor){report('Open a workspace to apply code commands.','افتح مساحة البرمجة لتطبيق أوامر الكود.');return;}
 if(c.action==='describe'){const info=root.cmCodeNavigation?.lineInfo(editor.value,editor.selectionStart);if(info){command.textContent=t('Line ','السطر ')+info.line+': '+info.text;say(root.cmCodeNavigation.symbolText(info.text,ar()));}return;}
 if(c.action==='focus'){const lines=editor.value.split('\n');if(c.line>lines.length){report('Line does not exist.','السطر غير موجود.');return;}const offset=lines.slice(0,c.line-1).reduce((n,x)=>n+x.length+1,0);editor.focus();editor.setSelectionRange(offset,offset);return;}
 if(c.action==='insert'&&!editor.disabled&&!editor.readOnly){editor.setRangeText(c.text,proposal.position,proposal.position,'end');editor.dispatchEvent(new Event('input',{bubbles:true}));editor.focus();return;}
 if(c.action==='run'){const run=document.querySelector({'code-editor':'#run-code','topic-exercise-code':'#topic-exercise-run','depth-try-code':'#depth-try-run'}[editor.id]);if(run&&!run.disabled)run.click();else report('Use the workspace Run button.','استخدم زر التشغيل في مساحة البرمجة.');}
}
function build(){
 if(panel)return;editor=activeEditor();const host=editor?.closest('.coding-editor-panel')||document.querySelector('#lesson-explanation, #lesson-content, .lesson-content, .lesson-body');if(!host)return;
 panel=node('section');panel.className='cm-speech-learning';panel.setAttribute('aria-labelledby','cm-speech-title');const heading=node('h3');heading.id='cm-speech-title';panel.append(heading);
 const actions=node('div');actions.className='cm-speech-actions';
 function button(en,arabic,action,parent=actions){const b=node('button');b.type='button';b.className='button button-outline';b.dataset.en=en;b.dataset.ar=arabic;b.onclick=action;parent.append(b);return b;}
 button('Read lesson','قراءة الدرس',()=>say(lessonText()));button('Read code','قراءة الكود',()=>say(root.cmCodeNavigation?.symbolText(codeText(),ar())||codeText()));button('Read current output / errors','قراءة المخرجات والأخطاء',()=>say(outputText()));button('Read tutor explanation','قراءة شرح المعلّم',()=>say(answer.textContent));button('Stop audio','إيقاف الصوت',()=>root.cmSpeech.stop());panel.append(actions);
 const consent=node('label');speechConsent=node('input');speechConsent.type='checkbox';consent.append(speechConsent,node('span'));panel.append(consent);
 record=button('Start recording','بدء التسجيل',startRecording,panel);stopRecord=button('Stop / review recording','إيقاف ومراجعة التسجيل',()=>{captureVersion++;recording=false;record.disabled=false;stopRecord.disabled=true;if(recognition)recognition.stop();if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(x=>x.stop());},panel);stopRecord.disabled=true;
 const label=node('label');label.htmlFor='cm-speech-question';panel.append(label);question=node('textarea');question.id='cm-speech-question';question.rows=4;question.maxLength=2000;panel.append(question);
 const aiLabel=node('label');aiConsent=node('input');aiConsent.type='checkbox';aiLabel.append(aiConsent,node('span'));panel.append(aiLabel);
 button('Send reviewed question','إرسال السؤال بعد المراجعة',send,panel);button('Recognize command','التعرف على الأمر',prepareCommand,panel);command=node('p');command.className='cm-speech-command';command.setAttribute('role','status');panel.append(command);apply=button('Apply confirmed command','تطبيق الأمر المؤكد',applyCommand,panel);apply.disabled=true;
 answer=node('div');answer.className='cm-speech-answer';answer.setAttribute('aria-live','polite');panel.append(answer);status=node('p');status.setAttribute('role','status');panel.append(status);if(host.classList.contains('coding-editor-panel'))host.append(panel);else host.insertAdjacentElement('afterend',panel);
 panel._labels={heading,consent,label,aiLabel};speechConsent.onchange=()=>{if(!speechConsent.checked)reset();};aiConsent.onchange=()=>{if(!aiConsent.checked){generation++;abort?.abort();answer.textContent='';conversationId=null;}};question.oninput=()=>{pending=null;apply.disabled=true;};
}
function configKey(){return lang()+':'+prefs()?.interactionLanguage+':'+prefs()?.learningMode+':'+(prefs()?.narrationEnabled===true);}
function update(){const next=configKey();if(panel&&configuration===next)return;reset();configuration=next;build();if(!panel)return;panel.hidden=!active()||prefs()?.narrationEnabled===true;panel.lang=ar()?'ar':'en';panel.dir=ar()?'rtl':'ltr';panel.querySelectorAll('[data-en]').forEach(b=>b.textContent=ar()?b.dataset.ar:b.dataset.en);const l=panel._labels;l.heading.textContent=t('Voice learning','التعلّم بالصوت');l.label.textContent=t('Question / editable transcript (review before sending)','السؤال / نص قابل للتعديل (راجع قبل الإرسال)');l.consent.lastChild.textContent=t(' I consent to speech processing. Audio is transcribed on the CodeMentor server and is not saved. If server speech is unavailable, my browser vendor may process audio. Recording requires microphone permission; 30 seconds maximum.',' أوافق على معالجة الصوت. يُحوَّل الصوت إلى نص على خادم CodeMentor ولا يُحفظ. عند غياب خدمة الخادم قد يعالج مزوّد المتصفح الصوت. يلزم إذن الميكروفون؛ الحد 30 ثانية.');l.aiLabel.lastChild.textContent=t(' I consent to sharing my question, current lesson, code and output with the existing AI tutor.',' أوافق على مشاركة سؤالي والدرس والكود والمخرجات مع معلّم الذكاء الاصطناعي الحالي.');speechConsent.checked=aiConsent.checked=false;}
root.addEventListener('cm-accessibility-change',update);root.addEventListener('cm-accessibility-ready',update);root.addEventListener('pagehide',reset);root.addEventListener('student-account-changed',()=>{reset();if(panel)panel.hidden=true;});root.addEventListener('storage',()=>{if(!active()||configuration!==configKey())update();});root.addEventListener('blur',()=>{if(recording)stop();});document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
Promise.resolve(root.cmAccessibility?.ready).then(update);
// Recheck account ownership even while idle; no account content is persisted here.
setInterval(async()=>{if(!panel||panel.hidden)return;try{const session=await json('/api/auth/status');if(lastIdentity&&identity(session)!==lastIdentity){reset();panel.hidden=true;}if(!active()||configuration!==configKey())update();}catch{reset();}},15000);
})(typeof window==='object'?window:globalThis);
