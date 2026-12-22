/* Admin overview (dashboard). Reads the same browser-saved stores the previous overview used;
   it never writes data, never changes permissions and never shows fixed numbers. */
(() => {
    "use strict";
    const root = document.getElementById("admin-dashboard-content");
    if (!root) return;

    const NS = "http://www.w3.org/2000/svg";
    const ICONS = {
        students: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
        calendar: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4",
        bookings: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 15h3",
        tutor: "M12 3l10 5-10 5L2 8z M6 10.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5",
        attention: "M12 3l10 18H2z M12 10v5 M12 18h.01",
        layers: "M12 2l10 5-10 5L2 7z M2 12l10 5 10-5 M2 17l10 5 10-5",
        play: "M3 5h18v14H3z M10 9l5 3-5 3z",
        map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15",
        arrow: "M5 12h14 M13 6l6 6-6 6",
        check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8 12l3 3 5-6",
        info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v6 M12 7.5h.01",
        building: "M4 21V5l8-3 8 3v16 M9 21v-4h6v4 M8 8h.01 M12 8h.01 M16 8h.01 M8 12h.01 M12 12h.01 M16 12h.01",
        book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
        flask: "M9 3h6 M10 3v6L4 19a2 2 0 0 0 1.7 3h12.6a2 2 0 0 0 1.7-3l-6-10V3 M7 15h10",
        tick: "M5 12l5 5L20 7",
        bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
        voice: "M11 5L6 9H2v6h4l5 4z M15.5 8.5a5 5 0 0 1 0 7 M19 5a10 10 0 0 1 0 14",
        mic: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z M19 10v2a7 7 0 0 1-14 0v-2 M12 19v3",
        camera: "M15 10l4.55-2.28A1 1 0 0 1 21 8.62v6.76a1 1 0 0 1-1.45.9L15 14 M3 6h12v12H3z",
        bug: "M8 2l1.9 1.9 M16 2l-1.9 1.9 M9 7.1V6a3 3 0 0 1 6 0v1.1 M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6z M12 20v-9 M6.5 13H3 M21 13h-3.5 M6 9l-3-2 M18 9l3-2 M6 17l-3 2 M18 17l3 2"
    };

    const node = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined && text !== null) n.textContent = text; if (cls) n.className = cls; return n; };
    const link = (text, href, cls) => { const a = node("a", text, cls); a.href = href; return a; };
    function icon(key, cls = "adash-icon") {
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", cls); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
        const p = document.createElementNS(NS, "path"); p.setAttribute("d", ICONS[key] || ICONS.info); svg.append(p);
        return svg;
    }
    const initialsOf = name => String(name || "?").trim().split(/\s+/).slice(0, 2).map(w => Array.from(w)[0] || "").join("").toUpperCase() || "?";
    const time = value => { const t = Date.parse(value); return Number.isFinite(t) ? t : 0; };
    const dateFmt = value => { const t = Date.parse(value); return Number.isFinite(t) ? new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Date not recorded"; };

    // Each source is read separately so one failure never hides the others.
    // Result: { ok: true, value } or { ok: false } (load failed: shown differently from "no data").
    function read(action) { try { return { ok: true, value: action() }; } catch (error) { console.warn("Admin overview:", error); return { ok: false }; } }

    function headerDate() {
        const el = document.getElementById("admin-dashboard-date");
        if (!el) return;
        const now = new Date();
        el.dateTime = now.toISOString().slice(0, 10);
        el.textContent = now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    }

    function panel(title, iconKey, extra) {
        const section = node("section", undefined, "adash-panel");
        const head = node("div", undefined, "adash-panel-head");
        const h = node("h2"); h.id = `adash-${iconKey}-title`; h.append(icon(iconKey, "adash-icon adash-icon--title"), document.createTextNode(title));
        section.setAttribute("aria-labelledby", h.id);
        head.append(h); if (extra) head.append(extra);
        section.append(head);
        return section;
    }

    function statCard(key, label, result, href, needsReview) {
        const card = link("", href, `adash-stat adash-stat--${key}`);
        const iconWrap = node("span", undefined, "adash-stat-icon"); iconWrap.append(icon(key));
        const body = node("span", undefined, "adash-stat-body");
        body.append(node("span", label, "adash-stat-label"));
        const valueRow = node("span", undefined, "adash-stat-value-row");
        valueRow.append(node("strong", result.ok ? String(result.value) : "—", "adash-stat-value"));
        if (!result.ok) valueRow.append(node("span", "Couldn't load", "adash-pill adash-pill--muted"));
        else if (needsReview && result.value > 0) valueRow.append(node("span", "Needs review", "adash-pill adash-pill--outline"));
        body.append(valueRow);
        card.append(iconWrap, body);
        card.setAttribute("aria-label", `${label}: ${result.ok ? result.value : "couldn't load"}${needsReview && result.ok && result.value > 0 ? ", needs review" : ""}. Open ${label.toLowerCase()}.`);
        return card;
    }

    function attentionItem({ initials, kind, detail, status, action, href }) {
        const li = node("li", undefined, "adash-item");
        li.append(node("span", initials, "adash-avatar"));
        const text = node("div", undefined, "adash-item-text");
        text.append(node("h3", kind), node("p", detail));
        li.append(text, node("span", status, "adash-pill adash-pill--soft"));
        const go = link(action, href, "adash-btn adash-btn--sm"); go.append(icon("arrow", "adash-icon adash-icon--btn"));
        go.setAttribute("aria-label", `${action}: ${detail}`);
        li.append(go);
        return li;
    }

    function statusLine(iconKey, text, cls = "") {
        const p = node("p", undefined, `adash-line ${cls}`.trim());
        p.append(icon(iconKey, "adash-icon adash-icon--line"), document.createTextNode(text));
        return p;
    }

    function render() {
        headerDate();
        root.replaceChildren();

        // Same admin gate as before: the store itself decides who is an administrator.
        try { window.peerMentoringStore.admin(); }
        catch (error) {
            const box = node("div", undefined, "adash-panel adash-gate");
            box.append(node("p", error.message || "Administrator access is required."), link("Admin sign in", "../auth/admin-login.html", "adash-btn"));
            root.append(box); return;
        }

        // Server mode: real student accounts (automated @example.test accounts excluded) and live counts from SQL Server.
        const server = window.cmAdminServer?.active ? window.cmAdminServer : null;
        const students = server ? read(() => server.get("students").students) : read(() => window.platformStore.getStudents());
        const overview = server ? read(() => server.get("overview")) : { ok: false };
        const applications = read(() => window.peerMentoringStore.applications());
        const bookings = read(() => window.adminSessionsStore.getBookings().filter(b => b.linkedStudent));
        const sessions = read(() => window.adminSessionsStore.getSessions());

        const pendingApps = applications.ok ? applications.value.filter(a => a.status === "Pending") : [];
        const pendingBookings = bookings.ok ? bookings.value.filter(b => b.status === "Pending") : [];

        // 1. Four headline numbers.
        const stats = node("nav", undefined, "adash-stats");
        stats.setAttribute("aria-label", "Platform numbers");
        [
            statCard("students", "Registered students", students.ok ? { ok: true, value: students.value.length } : students, "admin-students.html"),
            statCard("calendar", "Published sessions", sessions.ok ? { ok: true, value: sessions.value.filter(s => s.status === "Active" && !s.sample).length } : sessions, "admin-sessions.html"),
            statCard("bookings", "Pending bookings", bookings.ok ? { ok: true, value: pendingBookings.length } : bookings, "admin-bookings.html"),
            statCard("tutor", "Tutor applications", applications.ok ? { ok: true, value: pendingApps.length } : applications, "admin-peer-mentoring.html", true)
        ].forEach(card => stats.append(card));
        root.append(stats);

        // 2. Needs your attention + Quick actions.
        const middle = node("div", undefined, "adash-middle");
        const total = pendingApps.length + pendingBookings.length;
        const count = node("span", `${total} pending`, "adash-pill adash-pill--solid");
        if (!applications.ok || !bookings.ok) count.textContent = total ? `${total}+ pending` : "Partly unavailable";
        const attention = panel("Needs your attention", "attention", count);
        attention.classList.add("adash-attention");

        const items = [
            ...pendingApps.map(a => ({ at: time(a.updatedAt || a.createdAt), initials: initialsOf(a.name), kind: "Tutor application", detail: [a.name, a.language].filter(Boolean).join(" · "), status: "Pending review", action: "Review application", href: "admin-peer-mentoring.html" })),
            ...pendingBookings.map(b => ({ at: time(b.createdAt), initials: b.studentInitials || initialsOf(b.studentName), kind: "Booking request", detail: [b.studentName, b.sessionTitle, [b.requestedDate, b.requestedTime].filter(Boolean).join(" ")].filter(Boolean).join(" · "), status: "Awaiting decision", action: "Review booking", href: "admin-bookings.html" }))
        ].sort((x, y) => y.at - x.at);

        if (items.length) {
            const list = node("ul", undefined, "adash-items");
            items.slice(0, 4).forEach(item => list.append(attentionItem(item)));
            attention.append(list);
            if (items.length > 4) attention.append(node("p", `${items.length - 4} more waiting. Open the review pages to see all of them.`, "adash-more"));
        } else if (applications.ok && bookings.ok) {
            const empty = node("div", undefined, "adash-empty");
            empty.append(icon("check", "adash-icon adash-icon--empty"), node("strong", "You're all caught up"), node("span", "No tutor applications or bookings are waiting for a decision."));
            attention.append(empty);
        }
        // Short status lines for whichever queue is clear, unavailable or busy.
        const lines = node("div", undefined, "adash-lines");
        const allClear = !items.length && applications.ok && bookings.ok; // the "all caught up" box already says it
        if (!applications.ok) lines.append(statusLine("info", "Tutor applications couldn't be loaded. Saved records were not changed.", "adash-line--warn"));
        else if (!pendingApps.length && !allClear) lines.append(statusLine("check", "No tutor applications awaiting review"));
        if (!bookings.ok) lines.append(statusLine("info", "Bookings couldn't be loaded. Saved records were not changed.", "adash-line--warn"));
        else if (!pendingBookings.length && !allClear) lines.append(statusLine("check", "No bookings awaiting review"));
        if (lines.childElementCount) attention.append(lines);

        const quick = panel("Quick actions", "bolt");
        quick.classList.add("adash-quick");
        const qList = node("ul", undefined, "adash-quick-list adash-quick-grid");
        [["play", "Manage sessions", "admin-sessions.html"], ["calendar", "Availability", "admin-schedule.html"], ["bookings", "Bookings", "admin-bookings.html"], ["map", "Learning paths", "admin-courses.html"]].forEach(([key, label, href]) => {
            const li = node("li"); const a = link("", href, "adash-quick-link");
            const tile = node("span", undefined, "adash-quick-tile"); tile.append(icon(key, "adash-icon"));
            a.append(tile, node("span", label), icon("arrow", "adash-icon adash-icon--go"));
            li.append(a); qList.append(li);
        });
        quick.append(qList);
        middle.append(attention, quick);
        root.append(middle);

        // 3. Recent registrations (at most five).
        const regs = panel("Recent registrations", "students", (() => { const a = link("View all students", "admin-students.html", "adash-text-link"); a.append(icon("arrow", "adash-icon adash-icon--btn")); return a; })());
        regs.classList.add("adash-regs");
        if (!students.ok) regs.append(statusLine("info", "Student accounts couldn't be loaded. Saved records were not changed.", "adash-line--warn"));
        else if (!students.value.length) regs.append(node("p", "No students have registered yet. New sign-ups will appear here.", "adash-empty-line"));
        else {
            const wrap = node("div", undefined, "adash-table-wrap");
            const table = node("table", undefined, "adash-table");
            table.append(node("caption", "Latest five student registrations", "adash-sr-only"));
            const thead = node("thead"); const hr = node("tr");
            ["Student", "Registered", "Account status"].forEach(h => { const th = node("th", h); th.scope = "col"; hr.append(th); });
            const actionTh = node("th"); actionTh.scope = "col"; actionTh.append(node("span", "Profile", "adash-sr-only")); hr.append(actionTh);
            thead.append(hr); table.append(thead);
            const tbody = node("tbody");
            students.value.slice().sort((a, b) => time(b.createdAt) - time(a.createdAt)).slice(0, 5).forEach(s => {
                const tr = node("tr");
                const who = node("td", undefined, "adash-td-student"); who.dataset.label = "Student";
                who.append(node("span", initialsOf(s.name), "adash-avatar adash-avatar--sm adash-avatar--tile"), node("strong", s.name || "Unnamed student"));
                const reg = node("td", dateFmt(s.createdAt)); reg.dataset.label = "Registered";
                const st = node("td"); st.dataset.label = "Account status";
                const enabled = s.status === "enabled";
                const pill = node("span", undefined, `adash-pill ${enabled ? "adash-pill--ok" : "adash-pill--muted"}`);
                if (enabled) pill.append(icon("tick", "adash-icon adash-icon--pill"));
                pill.append(document.createTextNode(enabled ? "Enabled" : "Suspended"));
                st.append(pill);
                const act = node("td", undefined, "adash-td-action");
                const view = link("View profile", `admin-student-details.html?id=${encodeURIComponent(s.id)}`, "adash-text-link"); view.append(icon("arrow", "adash-icon adash-icon--btn"));
                view.setAttribute("aria-label", `View profile of ${s.name || "student"}`);
                act.append(view);
                tr.append(who, reg, st, act); tbody.append(tr);
            });
            table.append(tbody); wrap.append(table); regs.append(wrap);
        }
        root.append(regs);

        if (overview.ok) {
            const o = overview.value, live = panel("Platform activity", "layers");
            live.classList.add("adash-regs");
            live.classList.add("adash-activity");
            const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
            const facts = [
                ["students", "Students", o.students.total, [`${o.students.enabled} enabled, ${o.students.suspended} suspended`, `${o.students.newThisWeek} new and ${o.students.activeThisWeek} active in the last 7 days`]],
                ["building", "Companies", o.companies.total, [plural(o.companies.activeOpportunities, "active opportunity", "active opportunities"), `${plural(o.companies.applicationsThisWeek, "application", "applications")} in the last 7 days`]],
                ["book", "Learning", o.learning.enrollments, ["language enrolments", `${plural(o.learning.lessonCompletions, "lesson", "lessons")} completed`, `${o.learning.quizzesPassed} of ${o.learning.quizAttempts} quizzes passed`]],
                ["flask", "Test accounts", o.students.testAccounts, [`student and ${o.companies.testAccounts} company test accounts (@example.test) are not counted`]]
            ];
            const list = node("dl", undefined, "adash-facts adash-facts--cols");
            facts.forEach(([key, title, value, details]) => {
                const col = node("div", undefined, "adash-fact");
                const tile = node("span", undefined, "adash-stat-icon adash-fact-icon"); tile.append(icon(key));
                const dt = node("dt"); dt.append(tile, node("span", title, "adash-fact-title"));
                const dd = node("dd"); dd.append(node("strong", String(value), "adash-fact-value"));
                details.forEach(d => dd.append(node("span", d, "adash-fact-detail")));
                col.append(dt, dd); list.append(col);
            });
            live.append(list);
            root.append(live);
        }

        // Accessible learning: Voice mode, voice calls, camera hints and the errors students asked the mentor about.
        const access = server ? read(() => server.get("accessibility")) : { ok: false };
        if (server) root.append(accessibilityPanel(access));
    }

    function accessibilityPanel(result) {
        const section = panel("Accessible learning", "voice");
        section.id = "accessible-learning"; section.tabIndex = -1;
        section.classList.add("adash-regs", "adash-activity", "adash-access");
        if (!result.ok) { section.append(statusLine("info", "Accessible learning usage couldn't load.", "adash-line--warn")); return section; }
        const a = result.value;
        const pct = a.students.total ? Math.round(a.students.voiceMode * 100 / a.students.total) : 0;
        const times = n => `${n} ${n === 1 ? "time" : "times"}`;
        const facts = [
            ["voice", "Voice mode on", a.students.voiceMode, [`${pct}% of ${a.students.total} students`]],
            ["mic", "Voice calls", a.voiceCalls.total, [`${a.voiceCalls.thisWeek} in the last 7 days`, `by ${a.voiceCalls.students} ${a.voiceCalls.students === 1 ? "student" : "students"}`]],
            ["camera", "Camera hints", a.cameraOn.total, [`turned on ${times(a.cameraOn.total)}`, `${a.confusedHints.total} simpler explanations offered`]],
            ["bug", "Errors explained", a.errorsExplained.total, [`${a.errorsExplained.thisWeek} in the last 7 days`, `for ${a.errorsExplained.students} ${a.errorsExplained.students === 1 ? "student" : "students"}`]]
        ];
        const list = node("dl", undefined, "adash-facts adash-facts--cols");
        facts.forEach(([key, title, value, details]) => {
            const col = node("div", undefined, "adash-fact");
            const tile = node("span", undefined, "adash-stat-icon adash-fact-icon"); tile.append(icon(key));
            const dt = node("dt"); dt.append(tile, node("span", title, "adash-fact-title"));
            const dd = node("dd"); dd.append(node("strong", String(value), "adash-fact-value"));
            details.forEach(d => dd.append(node("span", d, "adash-fact-detail")));
            col.append(dt, dd); list.append(col);
        });
        section.append(list);

        const top = node("div", undefined, "adash-access-errors");
        const h = node("h3", "Most asked-about errors"); h.id = "adash-access-errors-title"; top.append(h);
        if (!a.topErrors.length) top.append(node("p", "No errors explained yet. They appear here when students ask the voice mentor \u201cwhat's wrong?\u201d.", "adash-fact-detail"));
        else {
            const max = Math.max(...a.topErrors.map(e => e.count));
            const ol = node("ol", undefined, "adash-access-bars"); ol.setAttribute("aria-labelledby", h.id);
            a.topErrors.forEach(e => {
                const li = node("li");
                const name = node("span", e.type, "adash-access-name"); if (e.language) name.append(node("span", e.language, "adash-pill adash-pill--muted"));
                const bar = node("span", undefined, "adash-access-bar"); bar.setAttribute("aria-hidden", "true");
                const fill = node("span"); fill.style.width = Math.max(6, Math.round(e.count * 100 / max)) + "%"; bar.append(fill);
                li.append(name, bar, node("strong", String(e.count), "adash-access-count"));
                li.setAttribute("aria-label", `${e.type}${e.language ? " in " + e.language : ""}: ${times(e.count)}`);
                ol.append(li);
            });
            top.append(ol);
        }
        section.append(top);
        section.append(node("p", "Only counts are stored: no camera images, recordings, transcripts or code.", "adash-fact-detail adash-access-note"));
        return section;
    }

    function footerNote() {
        const footer = document.querySelector(".workspace-app-footer");
        if (!footer) return false;
        if (!footer.querySelector(".adash-footer-note")) {
            const note = node("p", "Live data from the platform database. Automated test accounts (@example.test) are not counted.", "adash-footer-note");
            footer.querySelector(".workspace-footer-identity")?.after(note);
            document.querySelector("#admin-main > .adash-source")?.remove();
        }
        return true;
    }

    render();
    // The sidebar's "Accessible learning" link opens #accessible-learning: the panel is drawn by script, so scroll to it here.
    const jumpToAccess = () => { if (location.hash === "#accessible-learning") { const s = document.getElementById("accessible-learning"); if (s) { s.scrollIntoView({ block: "start" }); s.focus({ preventScroll: true }); } } };
    setTimeout(jumpToAccess, 50); window.addEventListener("hashchange", jumpToAccess);
    if (!footerNote()) { let tries = 0; const t = setInterval(() => { if (footerNote() || ++tries > 40) clearInterval(t); }, 100); }
    window.addEventListener("pageshow", render);
    window.addEventListener("storage", render);
    window.addEventListener("platform-changed", render);
    window.addEventListener("peer-mentoring-changed", render);
})();
