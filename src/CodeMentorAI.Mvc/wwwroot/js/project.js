(() => {
 if(window.learningUnavailable)return;
 try {
  const course=window.pythonCurriculum,progress=course.read();
  if (!course.projectTask) {   // Lessons-only languages (Java, C#, C++): no final project yet, so do not show another language's brief.
   document.querySelector('main h1').textContent = `No final project for ${course.name} yet`;
   document.querySelectorAll('.module-section, .workspace-intro, a[href^="code-review.html"]').forEach(element => element.hidden = true);
   document.getElementById('project-status-title').textContent = 'Lessons and quiz only';
   document.getElementById('project-status-description').textContent = `${course.name} currently has lessons and a level quiz. Coding tasks and a final project are coming soon.`;
   const back = document.getElementById('project-workspace'); back.href = 'learning-path.html'; back.textContent = 'Back to the learning path'; back.hidden = false;
   return;
  }
  if (course.id === 'javascript' || course.id === 'csharp') {
   document.querySelector('main h1').textContent = course.tasks[course.projectTask].title;
   document.querySelector('.module-section p').textContent = course.tasks[course.projectTask].description;
  }
  const available=course.available(course.levels[2],progress);
  const passed=progress.tasks.includes('task-manager');
  document.getElementById('project-status-title').textContent=passed?'Project passed':available?'Ready to build':'Prepare for your project';
  document.getElementById('project-status-description').textContent=passed?'Your solution passed the automated checks. Review the results or extend your program.':available?'You have reached functions and collections. Apply what you learn in the project workspace.':'Complete the first two levels to prepare for this project. You can read the brief now.';
  const link=document.getElementById('project-workspace');
  if(!available){link.href=`module.html?level=${course.current(progress).id}`;link.textContent='Continue learning first';}
 } catch(error){document.getElementById('workspace-message').textContent=error.message;document.getElementById('project-workspace').hidden=true;}
})();
