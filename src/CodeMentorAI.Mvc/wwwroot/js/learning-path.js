(() => {
    if (window.learningUnavailable) return;
    const course = window.pythonCurriculum;
    const list = document.getElementById('roadmap-list');
    const $ = id => document.getElementById(id);
    const PASS_MARK = 70;   // existing quiz threshold, shown only
    const el = (tag, text, cls, parent) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; if (parent) parent.append(node); return node; };
    const two = id => String(id).padStart(2, '0');
    $('track-title').textContent = `${course.name} · ${course.levels.length} levels`;
    const badge = document.querySelector('.track-badge'); if (badge) badge.textContent = `${course.name} available now`;
    const trackChip = $('lp-track'); if (trackChip) trackChip.textContent = `${course.name} track`;

    function openDialog(title, description, current) {
        $('unlock-title').textContent = title; $('unlock-description').textContent = description;
        const link = $('current-level-link');
        if (current) { link.href = `module.html?level=${current.id}`; link.textContent = `Open Level ${two(current.id)}`; }
        $('unlock-dialog').showModal();
    }
    function requirement(parent, text, state) { const li = el('li', text, `lp-req-item${state ? ` is-${state}` : ''}`, parent); return li; }

    function render() {
        try {
            const progress = course.read();
            let current = null; try { current = course.current(progress); } catch { current = null; }
            list.replaceChildren();
            const rows = course.levels.map(level => {
                const done = course.completed(level, progress), out = course.placedOut(level, progress);
                const entitled = window.subscriptionStore.canAccessLevel(level.id), open = course.available(level, progress) && entitled;
                return { level, done, out, entitled, open };
            });
            rows.forEach(({ level, done, out, entitled, open }, index) => {
                const card = el('article', undefined, 'roadmap-card', list);
                const state = done ? 'completed' : out ? 'placed-out' : !open ? 'locked' : current && level.id === current.id ? 'current' : 'available';
                card.classList.toggle('roadmap-locked', state === 'locked'); card.classList.toggle('roadmap-placed-out', out);   // the lock icon appears only on locked cards
                card.dataset.nodeState = state; card.dataset.level = String(level.id);
                el('span', two(level.id), 'roadmap-number', card).setAttribute('aria-hidden', 'true');
                const body = el('div', undefined, 'roadmap-content', card);
                el('p', `LEVEL ${level.id} / ${done ? 'COMPLETED' : out ? 'PLACED OUT — NOT COMPLETED' : open ? (state === 'current' ? 'CURRENT' : 'AVAILABLE') : !entitled ? 'COMING SOON' : 'LOCKED'}`, 'eyebrow', body);
                el('h2', level.title, undefined, body); el('p', level.goal, 'lp-goal', body);
                // actual unlocking requirements, from saved records (nothing here changes them)
                const lessonsDone = level.lessons.filter(lesson => progress.lessons.includes(lesson.id)).length;
                const quiz = progress.assessments?.[level.id]?.score;
                const hasQuiz = typeof quiz === 'number' && Number.isFinite(quiz);
                const tasksDone = level.tasks.filter(id => progress.tasks.includes(id)).length;
                const reqs = el('ul', undefined, 'lp-req', body);
                requirement(reqs, `Required lessons: ${lessonsDone} / ${level.lessons.length}`, lessonsDone === level.lessons.length ? 'done' : '');
                requirement(reqs, `Level quiz: ${hasQuiz ? `best ${quiz}%` : 'not taken'} (pass mark ${PASS_MARK}%)`, hasQuiz && quiz >= PASS_MARK ? 'done' : '');
                requirement(reqs, `Coding tasks: ${tasksDone} / ${level.tasks.length} (optional for unlocking)`, 'optional');
                if (!open && entitled && index > 0) el('p', `Unlocks after Level ${rows[index - 1].level.id} is completed.`, 'lp-lock-note', body);
                if (!entitled) el('p', 'Coming soon.', 'lp-lock-note', body);
                const actions = el('div', undefined, 'lp-actions', body);
                const action = document.createElement(open || !entitled ? 'a' : 'button'); action.className = 'button button-outline';
                action.textContent = done ? 'Review level' : out ? 'Review placed-out level' : open ? 'Continue level' : 'View requirements';
                if (!entitled) { action.href = 'subscription.html'; action.textContent = 'View Premium access'; }
                else if (open) action.href = `module.html?level=${level.id}`;
                else { action.type = 'button'; action.dataset.lockedLevel = String(level.id); action.addEventListener('click', () => openDialog(`Unlock ${level.title}`, `Complete the earlier levels and score at least ${PASS_MARK}% on each quiz. Coding tasks provide additional practice.`, current)); }
                actions.append(action);
            });

            // ---- Final Project: status, lock icon, action and navigation all come from the same eligibility value ----
            const projectId = course.projectTask, task = projectId ? course.tasks[projectId] : null;
            if (task) {
                const foundations = course.levels.slice(0, 3), foundationsDone = foundations.filter(level => course.completed(level, progress)).length;
                const eligible = foundationsDone === foundations.length;              // existing rule: Levels 1–3 completed
                const passed = progress.tasks.includes(projectId);
                const state = !eligible ? 'locked' : passed ? 'completed' : 'available';
                const card = el('article', undefined, 'roadmap-card lp-project', list);
                card.classList.toggle('roadmap-locked', state === 'locked'); card.dataset.nodeState = state; card.dataset.project = projectId;
                el('span', '★', 'roadmap-number', card).setAttribute('aria-hidden', 'true');
                const body = el('div', undefined, 'roadmap-content', card);
                el('p', `FINAL PROJECT / ${state === 'completed' ? 'COMPLETED' : state === 'available' ? 'AVAILABLE' : 'LOCKED'}`, 'eyebrow', body);
                el('h2', 'Your Final Project', undefined, body); el('p', task.title, 'lp-goal lp-project-title', body); if (task.description) el('p', task.description, 'lp-goal', body);
                const reqs = el('ul', undefined, 'lp-req', body);
                requirement(reqs, `Eligibility: complete Levels 1–${foundations.length} (${foundationsDone} / ${foundations.length} done)`, eligible ? 'done' : '');
                requirement(reqs, `Project task: ${passed ? 'passed' : 'not passed yet'}`, passed ? 'done' : '');
                const actions = el('div', undefined, 'lp-actions', body);
                if (eligible) { const link = el('a', passed ? 'Review your project' : 'Build your project', 'button button-outline', actions); link.href = `workspace.html?task=${encodeURIComponent(projectId)}`; }
                else {
                    el('p', 'The Final Project unlocks after Levels 1–3 are completed.', 'lp-lock-note', body);
                    const button = el('button', 'View requirements', 'button button-outline', actions); button.type = 'button'; button.dataset.lockedProject = projectId;
                    button.addEventListener('click', () => openDialog('Unlock the Final Project', `Complete Levels 1–${foundations.length}: all required lessons and at least ${PASS_MARK}% on each level quiz. Coding tasks are optional for unlocking levels, but they are required for the separate Completion badge.`, current));
                }
                window.learningPathProject = Object.freeze({ id: projectId, state, eligible });
            }

            // ---- compact summary (real records) ----
            const done = rows.filter(row => row.done).length;
            const lessonsDone = course.allLessons.filter(lesson => progress.lessons.includes(lesson.id)).length;
            const quizzes = course.levels.filter(level => typeof progress.assessments?.[level.id]?.score === 'number' && progress.assessments[level.id].score >= PASS_MARK).length;
            const set = (id, value, sub) => { if ($(id)) $(id).textContent = value; if ($(id + '-sub')) $(id + '-sub').textContent = sub || ''; };
            set('lp-levels', `${done} / ${course.levels.length}`, 'Lessons done and quiz passed');
            set('lp-lessons', `${lessonsDone} / ${course.allLessons.length}`, 'Required lessons');
            set('lp-quizzes', `${quizzes} / ${course.levels.length}`, `Level quizzes at ${PASS_MARK}%+`);
            set('lp-current', done === course.levels.length ? 'All done' : current ? `Level ${current.id}` : '—', current ? current.title : '');

            // ---- one useful next action: the same recommendation My Progress and the Dashboard use ----
            let next = null; try { const model = window.studentOverview.build(); if (model.ready && !model.learningError) next = model.next; } catch { next = null; }
            if (!next && current) next = { title: `Level ${current.id}: ${current.title}`, description: 'Continue where you left off.', label: 'Continue level', href: `module.html?level=${current.id}` };
            if (next) { $('lp-next-title').textContent = next.title; $('lp-next-desc').textContent = next.description; const link = $('lp-next-link'); link.textContent = next.label; link.href = next.href; }
        } catch (error) {
            document.querySelector('.workspace-intro').textContent = error.message;
            // QA-003: no stale fallback cards or "Loading…" text beside an unreadable-progress message.
            const stale = $('roadmap-list'); if (stale) stale.replaceChildren();
            const t = $('lp-next-title'), d = $('lp-next-desc'), l = $('lp-next-link');
            if (t) t.textContent = 'Your next step is unavailable'; if (d) d.textContent = 'Saved progress could not be read, so no level or project is suggested. Your records were not changed.'; if (l) l.hidden = true;
        }
    }
    $('close-unlock').addEventListener('click', () => $('unlock-dialog').close());
    render(); window.addEventListener('pageshow', render);
})();
