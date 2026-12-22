const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const base=path.join(__dirname,'../src/CodeMentorAI.Mvc/wwwroot');
const context={console,document:{},location:{search:'',pathname:'/x'},URLSearchParams}; context.window=context;
vm.createContext(context);
for(const file of ['python-lessons.js','python-extension.js','curriculum-registry.js','curricula/python.js','curricula/javascript.js','curricula/lessons-only.js']) vm.runInContext(fs.readFileSync(path.join(base,'js',file),'utf8'),context);
test('Python curriculum and project are reused unchanged',()=>{
 const c=context.curriculumRegistry.get('python'); assert.equal(c.runner,'python');assert.equal(c.levels.length,6);assert.equal(c.projectTask,'task-manager');assert.equal(Object.keys(c.tasks).length,12);
});
test('C# coding exercises extend existing levels without replacing lessons',()=>{
 const c=context.curriculumRegistry.get('csharp');assert.equal(c.runner,'csharp');assert.equal(c.extension,'cs');assert.equal(c.levels.length,3);assert.equal(c.levels.flatMap(l=>l.lessons).length,12);assert.equal(Object.keys(c.tasks).length,3);assert.equal(c.projectTask,'task-manager');
 for(const level of c.levels) for(const id of level.tasks){const t=c.tasks[id];assert.ok(t.starter);assert.ok(t.tests.length>=2);assert.ok(t.topics.every(topic=>c.levels.flatMap(l=>l.lessons).some(l=>l.id===topic)));}
});
