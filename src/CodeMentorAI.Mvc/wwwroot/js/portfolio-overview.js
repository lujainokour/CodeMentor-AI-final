/* My Portfolio overview (read-only). Shows the profile summary, real counts, learning evidence, achievements and the
   company-training project cards next to the existing virtual-internship card and the existing publishing form.
   Sources: platformStore (identity, saved public profile), virtualInternshipStore, companyStore, and the same
   studentOverview model My Progress uses. Never writes storage, never publishes, never invents records. */
(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    function el(tag, text, cls, parent) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; if (parent) parent.append(node); return node; }
    function chip(parent, text, cls) { return el("span", text, `pf-chip ${cls || ""}`.trim(), parent); }
    function empty(parent, text, href, linkText) { const box = el("div", undefined, "pf-empty", parent); el("p", text, undefined, box); if (href) { const a = el("a", linkText, "button button-outline", box); a.href = href; } return box; }
    function safeUrl(value) { try { const u = new URL(value); return u.protocol === "https:" ? u.href : null; } catch { return null; } }

    function load() {
        const result = { account: null, published: null, projects: [], model: null };
        try { result.account = window.platformStore.student(); } catch { return result; }
        const owner = result.account.email.trim().toLowerCase();
        try { result.published = window.platformStore.getStudents().find(s => s.email === owner)?.publicProfile || null; } catch { result.published = null; }
        const publishedUrls = new Set((result.published?.projects || []).map(p => p.url));
        try {
            const internship = window.virtualInternshipStore.own(owner);
            if (internship?.showInPortfolio && internship.submission) result.projects.push({ kind: "internship", title: "School Management System in C#", url: internship.submission.url, published: publishedUrls.has(internship.submission.url) });
        } catch { /* the existing internship card reports its own error */ }
        try {
            for (const application of window.companyStore.getStudentApplications(owner)) {
                if (!application.training?.submission) continue;
                const submission = application.training.submission;
                result.projects.push({ kind: "company", title: application.opportunityTitle, description: submission.notes || "Company opportunity project, submitted locally.", url: submission.url, published: publishedUrls.has(submission.url), review: application.training.review?.status || null });
            }
        } catch { /* company data unavailable: no company cards are shown */ }
        try { result.model = window.studentOverview.build(); } catch { result.model = null; }
        return result;
    }

    function render() {
        const data = load(), model = data.model, ok = Boolean(model && model.ready && !model.learningError);
        const set = (id, text) => { const node = $(id); if (node) node.textContent = text; };
        const name = data.account ? data.account.name.trim() : "Student";
        set("pf-name", name);
        const avatar = $("pf-avatar"); if (avatar) avatar.textContent = name.split(/\s+/).slice(0, 2).map(w => Array.from(w)[0] || "").join("").toUpperCase() || "S";
        const status = $("pf-status");
        if (status) { status.textContent = data.published ? "Published" : "Private, not published"; status.className = `pf-chip ${data.published ? "pf-chip-good" : ""}`.trim(); }
        set("pf-status-note", data.published ? "Your public profile is visible in this browser's Student Showcase and Talent Directory only." : "Nothing is shown to companies or in the Showcase until you publish below.");
        const track = $("pf-track"); if (track) { track.hidden = !(model && model.language); track.textContent = model && model.language ? `${model.language.name} track` : ""; }

        // overview tiles: only real values
        set("pf-t-projects", String(data.projects.length));
        set("pf-t-published", data.published ? `${data.published.projects.length} published` : "None published");
        set("pf-t-levels", ok ? `${model.totals.levelsDone} / ${model.totals.levelsTotal}` : "—");
        const earned = ok ? model.achievements.filter(a => a.earned) : [];
        set("pf-t-badges", ok ? `${earned.length} / ${model.achievements.length}` : "—");

        // learning track card
        const facts = $("pf-track-facts"); if (!facts) return; facts.replaceChildren();
        const fact = (term, value) => { const row = el("div", undefined, undefined, facts); el("dt", term, undefined, row); el("dd", value, undefined, row); };
        fact("Learning track", ok ? model.language.name : model && model.language ? `${model.language.name} (coming soon)` : "No track selected");
        fact("Track status", !ok ? "—" : model.pathDone ? (model.partialTrack ? "All available levels completed" : "Completed") : model.totals.lessonsDone || Object.keys(model.progress.assessments || {}).length ? "In progress" : "Not started");
        fact("Completed levels", ok ? `${model.totals.levelsDone} / ${model.totals.levelsTotal}` : "—");

        // skills: only what saved evidence supports
        const skills = $("pf-skills"); skills.replaceChildren();
        const evidence = [];
        if (ok) for (const lesson of model.course.allLessons) {
            if (!model.progress.lessons.includes(lesson.id)) continue;
            const kind = window.cmDomain.learning.lessonEvidence(model.progress, lesson.id, model.course.taskTopics);
            if (kind === "check_passed" || kind === "task_passed") evidence.push(lesson.title);
        }
        if (evidence.length) { const list = el("ul", undefined, "pf-chips", skills); evidence.forEach(title => el("li", title, "pf-chip pf-chip-good", list)); el("p", "Backed by a passed lesson check or coding task in this browser. Demo records, not verified proficiency.", "pf-small", skills); }
        else { empty(skills, "No skills are shown yet. Pass lesson checks or coding tasks to build learning evidence.", "learning-path.html", "Open learning path"); }
        if (data.published && data.published.skills.length) {
            el("h3", "Published skills (self-reported)", "pf-subtitle", skills);
            const list = el("ul", undefined, "pf-chips", skills); data.published.skills.forEach(skill => el("li", skill, "pf-chip", list));
        }

        // achievements
        const badges = $("pf-badges"); badges.replaceChildren();
        if (!ok) empty(badges, "Achievements appear once a ready learning track is selected.", "progress.html", "Open My Progress");
        else if (!earned.length) empty(badges, "No badges earned yet. Badges come only from your own completed work.", "progress.html#achievements", "See how to earn badges");
        else { const list = el("ul", undefined, "pf-chips", badges); earned.forEach(a => el("li", a.title, "pf-chip pf-chip-badge", list)); const more = el("a", "View achievement details", "pf-link", badges); more.href = "progress.html#achievements"; }

        // company training projects
        const host = $("pf-company"); host.replaceChildren();
        const company = data.projects.filter(p => p.kind === "company");
        if (!company.length) empty(host, "No company training submissions yet. Apply to an opportunity and submit your accepted training project from the career page.", "career.html", "Browse opportunities");
        company.forEach(project => {
            const card = el("article", undefined, "pf-project", host), chips = el("div", undefined, "pf-chips", card);
            chip(chips, "Company training", "pf-chip-info"); chip(chips, "Self-reported", ""); chip(chips, project.published ? "Published" : "Private", project.published ? "pf-chip-good" : "");
            if (project.review) chip(chips, `Company review: ${project.review}`, "");
            el("h4", project.title, "pf-project-title", card); el("p", project.description, "pf-project-desc", card);
            const href = safeUrl(project.url);
            if (href) { const a = el("a", project.url, "pf-link", card); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; a.setAttribute("aria-label", "Open saved GitHub link in a new tab (repository not verified)"); }
        });

        // status chips on the existing virtual-internship card
        const content = $("internship-content"), card = content ? [...content.children].find(child => child.id === "internship-portfolio-card") : null;
        if (card) {
            card.querySelector(".pf-card-chips")?.remove();
            const internship = data.projects.find(p => p.kind === "internship"), chips = el("div", undefined, "pf-chips pf-card-chips");
            chip(chips, "Independent simulation", "pf-chip-info"); chip(chips, "Self-reported", ""); chip(chips, internship && internship.published ? "Published" : "Private", internship && internship.published ? "pf-chip-good" : "");
            card.prepend(chips);
        }
        set("pf-project-count", `${data.projects.length} ${data.projects.length === 1 ? "project" : "projects"} included`);
    }

    render();
    window.addEventListener("pageshow", event => { if (event.persisted) render(); });
    // The publishing form re-renders itself after publish/unpublish: refresh the status chips from the saved record.
    const panel = $("portfolio-publishing");
    if (panel && window.MutationObserver) new MutationObserver(() => render()).observe(panel, { childList: true });
})();
