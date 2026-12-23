/* My progress = "everything I achieved and where to improve". Renders js/student-overview.js:
   badge gallery (rules in progress-insights.js), topics to revisit and the placement panel. Never writes storage. */
(() => {
    if (window.learningUnavailable) return;
    "use strict";
    const ui = window.studentPremium, el = ui.el, $ = id => document.getElementById(id);
    const date = iso => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    function link(text, href, cls) { const a = el("a", text, cls); a.href = href; return a; }
    function renderBadges(model) {
        const host = $("badge-gallery"); host.setAttribute("aria-busy", "false");
        if (!model.ready || model.learningError) {
            host.replaceChildren(el("li", model.learningError ? "Saved progress could not be read, so no badges are shown. Your records were kept." : "Choose a ready language to start earning badges.", "sp-empty"));
            $("badges-summary").textContent = ""; return;
        }
        const list = model.achievements, open = list.filter(a => !a.unavailable), earned = open.filter(a => a.earned).length, soon = list.length - open.length;
        // Only badges this language can award are counted; the others are shown as "Coming soon".
        $("badges-summary").textContent = `${earned} of ${open.length} earned` + (soon ? ` · ${soon} coming soon for ${model.course.name}` : "");
        host.replaceChildren(...list.map(a => {
            const li = el("li", undefined, `badge-card ${a.earned ? "is-earned" : "is-locked"}${a.unavailable ? " is-coming-soon" : ""}`); li.dataset.achievement = a.id; li.dataset.earned = String(a.earned); if (a.unavailable) li.dataset.soon = "true";
            li.append(ui.badge(a.art, a.earned, a.title));
            const body = el("div", undefined, "badge-body");
            body.append(el("span", a.earned ? "Earned" : a.unavailable ? "Coming soon" : "Locked", "badge-state"), el("h3", a.title, "badge-name"), el("p", a.description, "badge-desc"), el("p", `How to earn: ${a.rule}`, "badge-rule"));
            if (a.earned) body.append(el("p", a.earnedAt ? `Earned ${date(a.earnedAt)}` : "Earned · date not recorded", "badge-date"));
            else if (a.placedOut) body.append(el("p", "You placed out of this level. Complete its lessons and quiz to earn this badge.", "badge-hint"));
            else if (a.unavailable) body.append(el("p", a.hint, "badge-hint"));
            else if (a.hint) body.append(el("p", `Almost there: ${a.hint}.`, "badge-hint"));
            li.append(body); return li;
        }));
    }
    // The strongest topics, quiz score and placement have their own cards on this page; this one only lists what to revisit.
    function renderReview(model) {
        const review = $("dashboard-review"); review.replaceChildren();
        if (model.learningError) { review.append(el("p", "Saved answers could not be read.")); return; }
        if (!model.ready) { review.append(el("p", "Choose a ready language to start its lessons.")); return; }
        if (!model.reviewPlan.length) { review.append(el("p", model.pathDone ? "No topics need review right now. Revisit any lesson or retake a quiz whenever you like." : "No topics need review right now. Keep going with your next lesson.", "sp-empty")); return; }
        const list = el("ol", undefined, "review-plan");
        model.reviewPlan.forEach((topic, index) => {
            const item = el("li", undefined, "review-plan-item");
            item.append(el("h4", topic.title)); topic.reasons.forEach(reason => item.append(el("p", reason, "sp-small")));
            const actions = el("div", undefined, "review-plan-actions");
            actions.append(link(index === 0 ? "Start this review" : "Review lesson", `lesson.html?lesson=${encodeURIComponent(topic.id)}`, "sp-text-link"));
            topic.taskIds.forEach(id => actions.append(link(`Retry ${window.learningSupport.tasks[id]?.title || id}`, `workspace.html?task=${encodeURIComponent(id)}`, "sp-text-link")));
            item.append(actions); list.append(item);
        });
        review.append(list);
    }
    function renderPlacement(model) {
        const pl = model.placement;
        $("placement-score").textContent = pl.score;
        const host = $("skill-snapshot"); host.replaceChildren();
        if (pl.note) host.append(el("p", pl.note, "sp-muted"));
        if (pl.recommendation) {
            const r = pl.recommendation;
            const why = r.recommendedStart > 1 ? `You scored at least 75% in every topic of Level${r.recommendedStart > 2 ? "s" : ""} 1${r.recommendedStart > 2 ? `–${r.recommendedStart - 1}` : ""}.`
                : (() => { const weak = r.topicScores.find(t => t.level === 1 && !t.meetsThreshold); return weak ? `“${weak.topic}” was below 75%, so Level 1 is the best start.` : "Level 1 is the recommended start."; })();
            host.append(el("p", `Recommended start: Level ${r.recommendedStart}. ${why}`, "sp-placement-why"));
        }
        if (pl.topics.length) {
            const list = el("ul", undefined, "sp-topic-bars");
            pl.topics.forEach(t => {
                const li = el("li"); const pct = Math.round(t.correct / t.total * 100);
                li.append(el("span", t.topic), el("span", `${t.correct} / ${t.total}`, "sp-small"));
                const bar = el("span", undefined, "sp-topic-bar"); bar.style.setProperty("--w", `${pct}%`); bar.setAttribute("aria-hidden", "true"); li.append(bar);
                list.append(li);
            });
            host.append(list);
        }
        const a = $("placement-link"); a.href = pl.link.href; a.textContent = pl.state === "submitted" ? "View placement result" : pl.link.label;
        if (pl.state === "submitted" && window.placementBanks?.get(model.course.id)) {
            if (!document.getElementById("placement-retake")?.isConnected) { const retake = link(`Retake ${model.course.name} placement`, "../student/placement-intro.html", "sp-text-link"); retake.id = "placement-retake"; a.after(retake); }
        }
    }
    // Summary strip, next steps and compact achievements. Read-only: every value comes from the model that already exists.
    const PREVIEW_BADGES = 6;
    function renderSummary(model) {
        const set = (id, value, sub = "") => { $(id).textContent = value; $(id + "-sub").textContent = sub; };
        $("pg-track").textContent = model.language ? `${model.language.name} track` : "No track selected";
        const levels = model.levels || [], done = levels.filter(l => l.state === "completed").length, current = levels.find(l => l.state === "current");
        const usable = model.ready && !model.learningError;
        set("pg-levels", usable ? `${done} / ${levels.length}` : "—", usable ? (done === levels.length && levels.length ? (model.partialTrack ? "All available levels completed" : "All levels completed") : "Levels passed with the quiz") : "");
        const open = (model.achievements || []).filter(a => !a.unavailable), earned = open.filter(a => a.earned).length, soon = (model.achievements || []).length - open.length;
        set("pg-achievements", usable ? `${earned} / ${open.length}` : "—", usable ? (soon ? `Badges available in ${model.course.name} · ${soon} coming soon` : "Badges from your own work") : "");
        const dated = Object.entries(model.progress?.assessments || {}).filter(([, q]) => Number.isFinite(Date.parse(q?.submittedAt))).sort((x, y) => Date.parse(y[1].submittedAt) - Date.parse(x[1].submittedAt));
        const anyQuiz = Object.entries(model.progress?.assessments || {}).filter(([, q]) => Number.isFinite(q?.score));
        if (usable && dated.length) { const [level, q] = dated[0]; set("pg-quiz", `${q.lastScore ?? q.score}%`, `Level ${level} · pass mark 70%`); }
        else if (usable && anyQuiz.length) { const [level, q] = anyQuiz[anyQuiz.length - 1]; set("pg-quiz", `${q.score}%`, `Level ${level} · best score`); }
        else set("pg-quiz", "No quiz yet", usable ? "Quizzes appear after you submit one" : "");
        let status = "Not started", sub = "Begin with your first lesson";
        if (model.learningError) { status = "Unavailable"; sub = "Saved progress could not be read"; }
        else if (!model.ready) { status = model.language ? "Coming soon" : "Choose a track"; sub = ""; }
        else if (model.pathDone) { status = model.partialTrack ? "All available levels done" : "Track completed"; sub = model.partialTrack ? "More levels are coming soon" : "Every level of the path passed"; }
        else if (model.totals?.lessonsDone || anyQuiz.length) { status = "In progress"; sub = current ? `Level ${current.id} · ${current.title}` : ""; }
        set("pg-status", status, sub);
        if (usable) document.querySelector(".pg-head .workspace-intro").textContent = `${done} of ${levels.length} ${levels.length === 1 ? "level" : "levels"} completed. ${model.pathDone ? (model.partialTrack ? "You’ve completed every available level; more are coming soon." : "You’ve completed the track.") : current ? `Current level: ${current.title}.` : ""} Saved ${window.cmServerSync?.active() ? "to your account" : "on this device"}.`;
    }
    function renderBadgePreview(model) {
        const host = $("badge-gallery"), toggle = $("badges-toggle"), panel = $("achievements");
        const cards = [...host.querySelectorAll(".badge-card[data-achievement]")];
        if (!cards.length) { toggle.hidden = true; return; }
        const expanded = panel.dataset.view === "all";
        const order = [...cards.filter(c => c.dataset.earned === "true"), ...cards.filter(c => c.dataset.earned !== "true" && !c.dataset.soon), ...cards.filter(c => c.dataset.soon)];   // earned, then reachable, then coming soon
        const shown = new Set(order.slice(0, PREVIEW_BADGES));
        cards.forEach(c => { c.classList.toggle("pg-extra", !expanded && !shown.has(c)); });
        toggle.hidden = cards.length <= PREVIEW_BADGES;
        toggle.setAttribute("aria-expanded", String(expanded)); toggle.textContent = expanded ? "Show fewer" : `View all achievements (${cards.length})`;
    }
    $("badges-toggle").addEventListener("click", () => { const panel = $("achievements"); panel.dataset.view = panel.dataset.view === "all" ? "preview" : "all"; renderBadgePreview(window.progressModel); });
    function render() {
        const model = window.studentOverview.build();
        renderBadges(model); renderReview(model); renderPlacement(model); window.progressModel = model; renderSummary(model); renderBadgePreview(model);
        const m = $("workspace-message"); if (m.dataset.base === undefined) m.dataset.base = m.textContent;
        m.textContent = [m.dataset.base, ...model.issues].filter(Boolean).join(" "); m.classList.toggle("is-error", Boolean(model.issues.length) || m.classList.contains("is-error"));
        window.progressModel = model;
        try { window.achievementMoments?.run(model, { page: "progress" }); } catch { /* moments never block the page */ }
    }
    render();
    window.addEventListener("pageshow", render);
})();
