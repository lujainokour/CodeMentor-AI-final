const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../src/CodeMentorAI.Mvc/wwwroot/js/csharp-runner.js'),'utf8');
async function harness(failStatus=false, readyBeforeAvailable=false){
 let language='ar';const events={},message={setAttribute(){}},buttons={'run-code':{disabled:false},'submit-code':{disabled:false}};
 const window={cmStorage:{activeLanguage:()=> 'csharp'},cmAccessibility:{preferences:()=>({interactionLanguage:language})},pythonCurriculum:{id:'csharp'},addEventListener:(name,fn)=>events[name]=fn};
 const document={createElement:()=>message,querySelector:()=>({before(){}}),getElementById:id=>buttons[id]};
 vm.runInNewContext(source,{window,document,URLSearchParams,location:{search:''},AbortController,fetch:async url=>{
  if(url==='/api/auth/status')return {json:async()=>({user:{id:1,role:'student'},csrfToken:'token'})};
  if(url==='/api/code/csharp/status'){if(failStatus)throw Error('network');if(readyBeforeAvailable)events['cm-accessibility-ready']?.();return {json:async()=>({available:readyBeforeAvailable,runtime:'.NET 8.0'})};}
  return {ok:false,json:async()=>({error:{code:'execution_unavailable',message:'Remote C# execution is unavailable.'}})};
 }});
 await new Promise(resolve=>setImmediate(resolve));return {window,message,buttons,english:()=>{language='en';events['cm-accessibility-change']?.();}};
}
test('C# unavailable state follows Arabic/English preference without exposing untranslated status text',async()=>{
 const h=await harness();assert.match(h.message.textContent,/تشغيل/);assert.doesNotMatch(h.message.textContent,/execution requires/);h.english();assert.match(h.message.textContent,/execution requires/);
});
test('C# status failure leaves execution disabled',async()=>{const h=await harness(true);assert.equal(h.buttons['run-code'].disabled,true);assert.equal(h.buttons['submit-code'].disabled,true);});
test('C# service unavailable error is explained in Arabic',async()=>{const h=await harness();await assert.rejects(h.window.csharpRunner.execute('code'),/غير متاح/);});

test('a verified available runtime releases only the initial availability block',async()=>{const h=await harness(false,true);assert.equal(h.buttons['run-code'].disabled,false);assert.equal(h.buttons['submit-code'].disabled,false);});
