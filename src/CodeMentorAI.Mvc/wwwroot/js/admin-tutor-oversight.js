/* Student Tutors & Session Oversight (admin): header stats, tabs, tutors table, recent sessions, 7-day activity,
   applications waiting for review and tutor performance. Every number comes from the peer-mentoring store
   (the same records the student workflow and the server use). Nothing is invented: missing values show "—". */
(() => {
    "use strict";
    const main = document.querySelector("main.tov");
    const store = window.peerMentoringStore;
    if (!main || !store) return;
    const STORE_KEY = "codementor-peer-mentoring-v1";
    const DAY = 86400000;
    const app = new URL("../", document.currentScript.src);
    const page = path => new URL("pages/" + path, app).href;

    const n = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined && text !== null) e.textContent = text; if (cls) e.className = cls; return e; };
    const ICONS = {
        cap: "M12 3l10 5-10 5L2 8z M6 10.5V16c0 1.6 2.7 3 6 3s6-1.4 6-3v-5.5 M22 8v6",
        play: "M3 5h18v12H3z M8 21h8 M12 17v4 M10 8.5v5l4-2.5z",
        clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2",
        file: "M14 3H6v18h12V7z M14 3v4h4 M9 13h6 M9 17h6",
        code: "M8 8l-4 4 4 4 M16 8l4 4-4 4 M13.5 6l-3 12",
        eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
        dots: "M5 12h.01 M12 12h.01 M19 12h.01",
        search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4",
        filter: "M3 5h18l-7 8v6l-4 2v-8z",
        arrow: "M5 12h14 M13 6l6 6-6 6",
        up: "M7 17L17 7 M9 7h8v8",
        star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z",
        laptop: "M4 5h16v10H4z M2 19h20 M10 9l-2 2 2 2 M14 9l2 2-2 2"
    };
    const icon = (key, cls = "tov-ico") => {
        const w = n("span", undefined, cls); w.setAttribute("aria-hidden", "true");
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", "0 0 24 24");
        const p = document.createElementNS(svg.namespaceURI, "path"); p.setAttribute("d", ICONS[key]); svg.append(p); w.append(svg); return w;
    };
    const initials = name => String(name || "?").trim().split(/\s+/).slice(0, 2).map(w => Array.from(w)[0] || "").join("").toUpperCase() || "?";
    const fmtDate = v => new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    const dead = b => b.status === "Cancelled" || b.status === "Declined";

    // ---- data -------------------------------------------------------------------------------------------------
    function snapshot() {
        let data = null;
        try { data = store.adminSnapshot(); } catch (error) { return { error: error.message }; }
        const now = Date.now();
        const apps = (data.applications || []).slice();
        const sessions = data.sessions || [], bookings = data.bookings || [], reviews = data.reviews || [];
        const tutors = apps.filter(a => a.status === "Approved").map(a => {
            const own = sessions.filter(s => s.owner === a.owner);
            const booked = bookings.filter(b => b.mentor === a.owner && !dead(b));
            const ratings = reviews.filter(r => bookings.some(b => b.id === r.bookingId && b.mentor === a.owner)).map(r => Number(r.rating)).filter(Number.isFinite);
            const state = own.some(s => s.adminHold) ? "On hold" : own.some(s => s.status === "Published") ? "Active" : "Inactive";
            return { app: a, name: a.name, email: a.owner, language: a.language || "—", students: new Set(booked.map(b => b.student)).size, sessions: booked.length,
                rating: ratings.length ? ratings.reduce((x, y) => x + y, 0) / ratings.length : null, ratingCount: ratings.length, state };
        }).sort((x, y) => x.name.localeCompare(y.name));
        const live = bookings.filter(b => !dead(b));
        const past = bookings.filter(b => b.status !== "Declined" && b.status !== "Requested" && Date.parse(b.startAt) < now);
        const allRatings = reviews.map(r => Number(r.rating)).filter(Number.isFinite);
        return {
            apps, sessions, bookings, reviews, tutors, now,
            pending: apps.filter(a => a.status === "Pending").sort((x, y) => Date.parse(y.createdAt || y.updatedAt) - Date.parse(x.createdAt || x.updatedAt)),
            approvedThisWeek: apps.filter(a => a.status === "Approved" && now - Date.parse(a.updatedAt) < 7 * DAY).length,
            published: sessions.filter(s => s.status === "Published" && !s.adminHold),
            publishedThisWeek: sessions.filter(s => s.status === "Published" && !s.adminHold && now - Date.parse(s.createdAt) < 7 * DAY).length,
            requested: bookings.filter(b => b.status === "Requested"),
            totals: {
                rating: allRatings.length ? allRatings.reduce((x, y) => x + y, 0) / allRatings.length : null, ratingCount: allRatings.length,
                sessions: live.length, students: new Set(live.map(b => b.student)).size,
                completion: past.length ? bookings.filter(b => b.status === "Completed").length / past.length : null, pastCount: past.length
            }
        };
    }

    // ---- shared UI pieces ---------------------------------------------------------------------------------------
    const status = n("p", "", "form-message tov-status"); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    document.getElementById("tov-stats")?.before(status);
    function card(title, extra) {
        const c = n("section", undefined, "tov-card"); const head = n("div", undefined, "tov-card-head");
        const h = n("h2", title); head.append(h); if (extra) head.append(extra); c.append(head); return c;
    }
    function pill(text, kind) { return n("span", text, "tov-pill tov-pill--" + kind); }
    function more(text, onClick) { const b = n("button", undefined, "tov-more"); b.type = "button"; b.append(n("span", text), icon("arrow")); b.addEventListener("click", onClick); return b; }
    function bookingState(b, now) {
        if (b.status === "Completed") return ["Completed", "ok"];
        if (dead(b)) return [b.status, "muted"];
        if (b.status === "Requested") return ["Requested", "warn"];
        const start = Date.parse(b.startAt), end = start + (Number(b.duration) || 60) * 60000;
        if (now >= start && now < end) return ["In progress", "info"];
        if (now >= end) return ["Awaiting outcome", "warn"];
        return ["Scheduled", "info"];
    }

    // Modal dialog (in-page, no prompt()).
    const dialog = n("dialog", undefined, "tov-dialog"); dialog.setAttribute("aria-labelledby", "tov-dialog-title"); document.body.append(dialog);
    dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
    function openDialog(title, build) {
        dialog.replaceChildren();
        const head = n("div", undefined, "tov-dialog-head"); const h = n("h2", title); h.id = "tov-dialog-title";
        const x = n("button", "×", "tov-dialog-x"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", () => dialog.close());
        head.append(h, x); const body = n("div", undefined, "tov-dialog-body"); dialog.append(head, body); build(body);
        dialog.showModal();
    }
    function decisionForm(body, a, decisions, label) {
        const form = n("form", undefined, "tov-form");
        let select = null;
        if (decisions.length > 1) {
            const l = n("label", "Decision"); l.htmlFor = "tov-decision"; select = n("select"); select.id = "tov-decision";
            decisions.forEach(d => { const o = n("option", d); o.value = d; select.append(o); }); form.append(l, select);
        }
        const nl = n("label", decisions[0] === "Rejected" ? "Reason for rejecting (the student sees this)" : "Review note (the student sees this)"); nl.htmlFor = "tov-note";
        const note = n("textarea"); note.id = "tov-note"; note.required = true; note.minLength = 10; note.maxLength = 1000; note.rows = 4;
        const msg = n("p", "", "form-message"); msg.setAttribute("role", "status");
        const actions = n("div", undefined, "tov-dialog-actions");
        const cancel = n("button", "Cancel", "button button-outline"); cancel.type = "button"; cancel.addEventListener("click", () => dialog.close());
        const save = n("button", label, decisions[0] === "Rejected" ? "button tov-danger" : "button button-primary"); save.type = "submit";
        actions.append(cancel, save); form.append(nl, note, msg, actions); body.append(form);
        form.addEventListener("submit", async e => {
            e.preventDefault(); if (!form.reportValidity()) return;
            const decision = select ? select.value : decisions[0];
            save.disabled = true; msg.textContent = "Saving…"; msg.classList.remove("is-error");
            try {
                await store.reviewApplication(a.id, decision, note.value, a.revision);
                dialog.close(); status.textContent = `${a.name}: ${decision.toLowerCase()}. The student sees the decision in My teaching sessions.`; changed();
            } catch (error) { msg.textContent = error.message; msg.classList.add("is-error"); }
            finally { save.disabled = false; }
        });
        setTimeout(() => note.focus(), 30);
    }
    function applicationDetails(body, a) {
        const who = n("div", undefined, "tov-who"); who.append(n("span", initials(a.name), "tov-avatar"));
        const t = n("div"); t.append(n("strong", a.name), n("span", a.owner)); who.append(t); body.append(who);
        const dl = n("dl", undefined, "tov-dl");
        [["Subject", a.language], ["Status", a.status], ["Applied", a.createdAt ? fmtDate(a.createdAt) : "—"], ["Topics", a.topics], ["Introduction", a.bio], ["Experience", a.experience], ["Sample teaching plan", a.outline], ["Last review", a.feedback || "—"]]
            .forEach(([k, v]) => { dl.append(n("dt", k), n("dd", v || "—")); });
        body.append(dl);
        if (a.portfolio) { const link = n("a", "Open portfolio (new tab)", "dashboard-text-link"); link.href = a.portfolio; link.target = "_blank"; link.rel = "noopener noreferrer"; body.append(link); }
    }
    function review(a) { openDialog("Review tutor application", body => { applicationDetails(body, a); decisionForm(body, a, ["Approved", "Changes requested"], "Save decision"); }); }
    function reject(a) { openDialog("Reject application", body => { body.append(n("p", `${a.name} · ${a.language} tutor application. The reason is shown to the student.`, "tov-muted")); decisionForm(body, a, ["Rejected"], "Reject application"); }); }

    // ---- tabs ---------------------------------------------------------------------------------------------------
    const tabs = [...document.querySelectorAll(".tov-tabs [role=tab]")];
    function show(name, focus) {
        tabs.forEach(t => { const on = t.dataset.tab === name; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; document.getElementById(t.getAttribute("aria-controls")).hidden = !on; if (on && focus) t.focus(); });
    }
    tabs.forEach((t, i) => {
        t.addEventListener("click", () => { show(t.dataset.tab); history.replaceState(null, "", "#" + t.dataset.tab); });
        t.addEventListener("keydown", e => {
            const k = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!k) return;
            e.preventDefault(); const next = tabs[(i + k + tabs.length) % tabs.length]; show(next.dataset.tab, true); history.replaceState(null, "", "#" + next.dataset.tab);
        });
    });
    // Links to old anchors (#admin-tutor-apps, #application-…, #oversight-sessions, #oversight-bookings) open the tab that holds them.
    function fromHash() {
        const id = decodeURIComponent(location.hash.slice(1)); if (!id) return show("tutors");
        if (tabs.some(t => t.dataset.tab === id)) return show(id);
        const target = document.getElementById(id); const panel = target?.closest(".tov-panel");
        if (panel) { show(panel.id.replace("tov-panel-", "")); requestAnimationFrame(() => target.scrollIntoView({ block: "start" })); }
    }
    window.addEventListener("hashchange", fromHash);
    const go = name => { show(name); history.replaceState(null, "", "#" + name); document.querySelector(".tov-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }); };

    // ---- render -------------------------------------------------------------------------------------------------
    const filter = { q: "", subject: "all", state: "all" };
    const selected = new Set();
    function render() {
        const d = snapshot();
        const statsHost = document.getElementById("tov-stats"), host = document.getElementById("tov-panel-tutors");
        statsHost.replaceChildren(); host.replaceChildren();
        if (d.error) { host.append(n("p", d.error, "services-notice")); return; }
        const count = document.getElementById("tov-app-count"); count.textContent = d.pending.length ? String(d.pending.length) : ""; count.hidden = !d.pending.length;

        // Stat cards
        [
            ["cap", "Total Tutors", d.tutors.length, d.approvedThisWeek ? pill(`+${d.approvedThisWeek} approved in 7 days`, "ok") : n("span", "Approved student tutors", "tov-stat-sub"), "tutors"],
            ["play", "Active Sessions", d.published.length, d.publishedThisWeek ? pill(`+${d.publishedThisWeek} new in 7 days`, "ok") : n("span", "Published, not on hold", "tov-stat-sub"), "sessions"],
            ["clock", "Pending Bookings", d.requested.length, n("span", d.requested.length ? "Waiting for the tutor" : "Nothing waiting", "tov-stat-sub"), "bookings"],
            ["file", "Tutor Applications", d.pending.length, d.pending.length ? pill("Needs review", "warn") : n("span", `${d.apps.length} received in total`, "tov-stat-sub"), "applications"]
        ].forEach(([ic, label, value, sub, tab]) => {
            const c = n("button", undefined, "tov-stat tov-stat--" + tab); c.type = "button"; c.setAttribute("aria-label", `${label}: ${value}. Open ${tab}`);
            c.addEventListener("click", () => go(tab));
            const body = n("div", undefined, "tov-stat-body"); body.append(n("span", label, "tov-stat-label"), n("strong", String(value), "tov-stat-value"), sub);
            c.append(icon(ic, "tov-stat-icon"), body); statsHost.append(c);
        });

        // Tutors Management
        const mgmt = card("Tutors Management");
        const tools = n("div", undefined, "tov-tools");
        const sWrap = n("label", undefined, "tov-search"); sWrap.append(icon("search")); const sIn = n("input"); sIn.type = "search"; sIn.placeholder = "Search tutors by name or email…"; sIn.setAttribute("aria-label", "Search tutors"); sIn.value = filter.q; sWrap.append(sIn);
        const subj = n("select"); subj.setAttribute("aria-label", "Subject"); [["all", "All Subjects"], ...[...new Set(d.tutors.map(t => t.language))].sort().map(l => [l, l])].forEach(([v, l]) => { const o = n("option", l); o.value = v; subj.append(o); }); subj.value = filter.subject;
        const st = n("select"); st.setAttribute("aria-label", "Status"); [["all", "All Status"], ["Active", "Active"], ["Inactive", "Inactive"], ["On hold", "On hold"]].forEach(([v, l]) => { const o = n("option", l); o.value = v; st.append(o); }); st.value = filter.state;
        const clear = n("button", undefined, "tov-icon-btn"); clear.type = "button"; clear.title = "Clear filters"; clear.setAttribute("aria-label", "Clear filters"); clear.append(icon("filter"));
        tools.append(sWrap, subj, st, clear);
        const bulk = n("div", undefined, "tov-bulk"); bulk.hidden = true;
        const table = n("table", undefined, "tov-table"); const thead = n("thead"); const hr = n("tr");
        const allBox = n("input"); allBox.type = "checkbox"; allBox.setAttribute("aria-label", "Select all tutors shown"); const th0 = n("th"); th0.append(allBox); hr.append(th0);
        ["Tutor", "Specialization", "Students", "Sessions", "Rating", "Status", "Actions"].forEach(h => { const th = n("th", h); th.scope = "col"; hr.append(th); });
        thead.append(hr); const tbody = n("tbody"); table.append(thead, tbody);
        const wrap = n("div", undefined, "tov-table-wrap"); wrap.append(table);
        const foot = n("p", "", "tov-muted tov-table-foot"); foot.setAttribute("role", "status");
        mgmt.append(tools, bulk, wrap, foot);
        const rows = d.tutors.map(t => {
            const tr = n("tr");
            const box = n("input"); box.type = "checkbox"; box.setAttribute("aria-label", "Select " + t.name); box.checked = selected.has(t.email);
            box.addEventListener("change", () => { box.checked ? selected.add(t.email) : selected.delete(t.email); syncBulk(); });
            const c0 = n("td"); c0.append(box);
            const who = n("td"); const w = n("div", undefined, "tov-who"); w.append(n("span", initials(t.name), "tov-avatar")); const wt = n("div"); wt.append(n("strong", t.name), n("span", t.email)); w.append(wt); who.append(w);
            const spec = n("td"); const chip = n("span", undefined, "tov-chip"); chip.append(icon("code"), n("span", t.language)); spec.append(chip);
            const rating = n("td"); if (t.rating === null) rating.append(n("span", "—", "tov-muted")); else { const r = n("span", undefined, "tov-rating"); r.append(icon("star", "tov-ico tov-star"), n("strong", t.rating.toFixed(1)), n("span", ` (${t.ratingCount})`, "tov-muted")); rating.append(r); }
            const stc = n("td"); stc.append(pill(t.state, t.state === "Active" ? "ok" : t.state === "Inactive" ? "warn" : "danger"));
            const act = n("td", undefined, "tov-actions");
            const view = n("button", undefined, "tov-icon-btn"); view.type = "button"; view.setAttribute("aria-label", "View " + t.name); view.title = "View tutor"; view.append(icon("eye"));
            view.addEventListener("click", () => openDialog("Tutor details", body => {
                applicationDetails(body, t.app);
                const own = d.sessions.filter(s => s.owner === t.email);
                body.append(n("h3", "Sessions"));
                if (!own.length) body.append(n("p", "No sessions created yet.", "tov-muted"));
                own.forEach(s => body.append(n("p", `${s.title} · ${s.status}${s.adminHold ? " (on hold)" : ""} · ${s.duration} min · ${s.price} ${s.currency}`)));
                body.append(n("p", `${plural(t.students, "student", "students")} · ${plural(t.sessions, "booked session", "booked sessions")} · rating ${t.rating === null ? "—" : t.rating.toFixed(1)}`, "tov-muted"));
            }));
            const menuWrap = n("div", undefined, "tov-menu");
            const dots = n("button", undefined, "tov-icon-btn"); dots.type = "button"; dots.setAttribute("aria-label", "More actions for " + t.name); dots.setAttribute("aria-haspopup", "true"); dots.setAttribute("aria-expanded", "false"); dots.append(icon("dots"));
            const menu = n("div", undefined, "tov-menu-list"); menu.hidden = true;
            const item = (label, fn) => { const b = n("button", label); b.type = "button"; b.addEventListener("click", () => { menu.hidden = true; dots.setAttribute("aria-expanded", "false"); fn(); }); menu.append(b); };
            item("View application", () => { go("applications"); setTimeout(() => document.getElementById("application-" + t.app.id)?.scrollIntoView({ block: "start" }), 60); });
            item("View sessions & bookings", () => go("sessions"));
            item("Request changes (hides listings)", () => openDialog("Request changes", body => { body.append(n("p", `${t.name}'s listings are hidden until the application is approved again.`, "tov-muted")); decisionForm(body, t.app, ["Changes requested"], "Request changes"); }));
            dots.addEventListener("click", e => { e.stopPropagation(); document.querySelectorAll(".tov-menu-list").forEach(m => { if (m !== menu) m.hidden = true; }); menu.hidden = !menu.hidden; dots.setAttribute("aria-expanded", String(!menu.hidden)); });
            menuWrap.append(dots, menu); act.append(view, menuWrap);
            tr.append(c0, who, spec, n("td", String(t.students)), n("td", String(t.sessions)), rating, stc, act);
            tbody.append(tr); return { t, tr, box };
        });
        function apply() {
            filter.q = sIn.value; filter.subject = subj.value; filter.state = st.value; const q = filter.q.trim().toLowerCase(); let shown = 0;
            rows.forEach(({ t, tr }) => { const ok = (!q || (t.name + " " + t.email).toLowerCase().includes(q)) && (filter.subject === "all" || t.language === filter.subject) && (filter.state === "all" || t.state === filter.state); tr.hidden = !ok; if (ok) shown++; });
            foot.textContent = d.tutors.length ? `Showing ${shown} of ${plural(d.tutors.length, "tutor", "tutors")}` : "";
            syncBulk();
        }
        function syncBulk() {
            const visible = rows.filter(r => !r.tr.hidden);
            allBox.checked = visible.length > 0 && visible.every(r => r.box.checked); allBox.indeterminate = !allBox.checked && visible.some(r => r.box.checked);
            bulk.replaceChildren(); bulk.hidden = !selected.size; if (!selected.size) return;
            const copy = n("button", "Copy emails", "button button-outline"); copy.type = "button";
            copy.addEventListener("click", async () => { try { await navigator.clipboard.writeText([...selected].join(", ")); status.textContent = `${plural(selected.size, "email", "emails")} copied.`; } catch { status.textContent = [...selected].join(", "); } });
            const none = n("button", "Clear selection", "tov-link"); none.type = "button"; none.addEventListener("click", () => { selected.clear(); rows.forEach(r => { r.box.checked = false; }); syncBulk(); });
            bulk.append(n("span", plural(selected.size, "tutor selected", "tutors selected")), copy, none);
        }
        allBox.addEventListener("change", () => { rows.filter(r => !r.tr.hidden).forEach(r => { r.box.checked = allBox.checked; allBox.checked ? selected.add(r.t.email) : selected.delete(r.t.email); }); syncBulk(); });
        sIn.addEventListener("input", apply); subj.addEventListener("change", apply); st.addEventListener("change", apply);
        clear.addEventListener("click", () => { sIn.value = ""; subj.value = "all"; st.value = "all"; apply(); });
        if (!d.tutors.length) { wrap.replaceChildren(n("p", "No approved tutors yet. Students become tutors when an application is approved.", "tov-empty")); }
        apply(); host.append(mgmt);

        // Row: recent sessions + 7-day activity
        const row1 = n("div", undefined, "tov-row");
        const recent = card("Recent Sessions");
        const recentList = d.bookings.slice().sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt)).slice(0, 4);
        if (!recentList.length) recent.append(n("p", "No sessions booked yet.", "tov-empty"));
        else {
            const t = n("table", undefined, "tov-table tov-table--compact"); const h = n("tr"); ["Session", "Tutor", "Students", "Date & Time", "Status"].forEach(x => { const th = n("th", x); th.scope = "col"; h.append(th); });
            const th = n("thead"); th.append(h); const tb = n("tbody"); t.append(th, tb);
            recentList.forEach(b => { const tr = n("tr"); const [label, kind] = bookingState(b, d.now); const sc = n("td"); sc.append(pill(label, kind));
                const title = n("td"); const tt = String(b.title || "").replace(/^\[SAMPLE\]\s*/, ""); title.append(n("strong", tt, "tov-ellipsis")); title.title = tt;
                tr.append(title, n("td", b.mentorName), n("td", b.studentName || b.student), (() => { const td = n("td"); const w = n("span", undefined, "tov-when"); w.append(n("span", fmtDate(b.startAt)), n("small", new Date(b.startAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }))); td.append(w); return td; })(), sc); tb.append(tr); });
            const w = n("div", undefined, "tov-table-wrap"); w.append(t); recent.append(w);
        }
        recent.append(more("View All Sessions", () => go("bookings")));
        const activity = card("Session Activity (Last 7 Days)");
        const days = [...Array(7)].map((_, i) => { const day = new Date(d.now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() - (6 - i)); return day; });
        const counts = days.map(day => d.bookings.filter(b => !dead(b) && Date.parse(b.startAt) >= day.getTime() && Date.parse(b.startAt) < day.getTime() + DAY).length);
        const max = Math.max(...counts), top = Math.max(4, Math.ceil(max / 4) * 4);
        const chart = n("div", undefined, "tov-chart"); chart.setAttribute("role", "img");
        chart.setAttribute("aria-label", "Sessions per day for the last 7 days: " + days.map((day, i) => `${day.toLocaleDateString("en-GB", { weekday: "short" })} ${counts[i]}`).join(", "));
        const axis = n("div", undefined, "tov-chart-axis"); [top, top * 3 / 4, top / 2, top / 4, 0].forEach(v => axis.append(n("span", String(v))));
        const bars = n("div", undefined, "tov-chart-bars");
        days.forEach((day, i) => { const col = n("div", undefined, "tov-bar-col" + (i === 6 ? " is-today" : "")); const bar = n("span", undefined, "tov-bar"); bar.style.height = `calc((100% - 24px) * ${counts[i] / top})`; bar.title = `${counts[i]} on ${day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}`; if (counts[i]) bar.append(n("em", String(counts[i])));
            col.append(bar, n("span", day.toLocaleDateString("en-GB", { weekday: "short" }), "tov-bar-label")); bars.append(col); });
        chart.append(axis, bars); activity.append(chart);
        activity.append(n("p", max ? `${plural(counts.reduce((a, b) => a + b, 0), "session", "sessions")} scheduled in the last 7 days (cancelled and declined not counted).` : "No sessions took place in the last 7 days.", "tov-muted tov-chart-note"));
        row1.append(recent, activity); host.append(row1);

        // Row: needs your review + performance
        const row2 = n("div", undefined, "tov-row");
        const badgeCount = n("span", String(d.pending.length), "tov-count");
        const rev = card("Needs Your Review", badgeCount); rev.querySelector("h2").append(badgeCount);
        if (!d.pending.length) rev.append(n("p", "No tutor applications are waiting for a decision.", "tov-empty"));
        const list = n("ul", undefined, "tov-review-list");
        d.pending.slice(0, 4).forEach(a => {
            const li = n("li"); const w = n("div", undefined, "tov-who"); w.append(n("span", initials(a.name), "tov-avatar tov-avatar--sq"));
            const t = n("div"); t.append(n("strong", a.name), n("span", `${a.language} Tutor`)); w.append(t);
            const when = n("span", "Applied: " + fmtDate(a.createdAt || a.updatedAt), "tov-muted tov-applied");
            const btns = n("div", undefined, "tov-review-actions");
            const r = n("button", "Review", "button button-primary tov-sm"); r.type = "button"; r.addEventListener("click", () => review(a));
            const x = n("button", "Reject", "button button-outline tov-sm"); x.type = "button"; x.addEventListener("click", () => reject(a));
            btns.append(r, x); li.append(w, when, btns); list.append(li);
        });
        if (d.pending.length) rev.append(list);
        rev.append(more("View All Applications", () => go("applications")));
        const perf = card("Tutor Performance Overview");
        const T = d.totals; const useRating = T.rating !== null;
        const share = useRating ? T.rating / 5 : (T.completion ?? 0);
        const donut = n("div", undefined, "tov-donut"); donut.style.setProperty("--p", String(Math.round(share * 1000) / 10));
        donut.setAttribute("role", "img"); donut.setAttribute("aria-label", useRating ? `Average rating ${T.rating.toFixed(1)} out of 5` : T.completion === null ? "No completed sessions yet" : `Completion rate ${Math.round(T.completion * 100)}%`);
        const inner = n("div", undefined, "tov-donut-inner"); inner.append(n("strong", useRating ? T.rating.toFixed(1) : T.completion === null ? "—" : Math.round(T.completion * 100) + "%"), n("span", useRating ? "Avg. Rating" : "Completion"));
        donut.append(inner);
        const dl = n("dl", undefined, "tov-perf");
        [["star", "Avg. Rating", useRating ? `${T.rating.toFixed(1)} / 5` : "—"], ["play", "Total Sessions", String(T.sessions)], ["cap", "Total Students", String(T.students)], ["clock", "Completion Rate", T.completion === null ? "—" : `${Math.round(T.completion * 100)}%`]]
            .forEach(([ic, k, v]) => { const row = n("div"); const dt = n("dt"); dt.append(icon(ic), n("span", k)); row.append(dt, n("dd", v)); dl.append(row); });
        const pw = n("div", undefined, "tov-perf-wrap"); pw.append(donut, dl); perf.append(pw);
        perf.append(n("p", `Rating: average of ${plural(T.ratingCount, "learner review", "learner reviews")}. Completion: completed sessions out of ${plural(T.pastCount, "booked session", "booked sessions")} whose time has passed.`, "tov-muted tov-chart-note"));
        row2.append(rev, perf); host.append(row2);
    }

    // ---- page chrome: add-tutor dialog, search placeholder, sidebar promo ------------------------------------------
    document.getElementById("tov-add")?.addEventListener("click", () => openDialog("Add a tutor", body => {
        body.append(n("p", "Tutors on CodeMentor are students whose teaching application was approved, so every tutor has a student account, a portfolio and a sample lesson plan on record. There is no way to create a tutor without that application.", ""),
            n("p", "To add someone: ask the student to apply from Tutoring sessions → I want to teach, then approve the application here.", "tov-muted"));
        const actions = n("div", undefined, "tov-dialog-actions");
        const apps = n("button", "Open tutor applications", "button button-primary"); apps.type = "button"; apps.addEventListener("click", () => { dialog.close(); go("applications"); });
        const students = n("a", "Find the student", "button button-outline"); students.href = page("admin/admin-students.html");
        actions.append(students, apps); body.append(actions);
    }));
    function chrome() {
        const search = document.querySelector(".admin-topsearch input");
        if (search) search.placeholder = "Search tutors, sessions, or students…";
        const sidebar = document.querySelector(".workspace-sidebar");
        if (sidebar && !sidebar.querySelector(".tov-promo")) {
            const promo = n("div", undefined, "tov-promo"); const art = n("div", undefined, "tov-promo-art"); art.append(icon("laptop", "tov-promo-ico"));
            promo.append(art, n("strong", "Manage Tutors & Sessions Efficiently"), n("span", "Ensure quality learning and smooth operations."));
            sidebar.append(promo);
        }
        return !!search && !!sidebar;
    }
    document.addEventListener("click", e => { if (!e.target.closest(".tov-menu")) document.querySelectorAll(".tov-menu-list").forEach(m => { m.hidden = true; m.previousSibling?.setAttribute("aria-expanded", "false"); }); });

    function changed() {
        render();
        // The applications tab (peer-mentoring-ui) re-renders on storage events.
        try { window.dispatchEvent(new StorageEvent("storage", { key: STORE_KEY })); } catch { /* old browser */ }
    }
    render(); fromHash();
    if (!chrome()) { let tries = 0; const t = setInterval(() => { if (chrome() || ++tries > 40) clearInterval(t); }, 100); }
    window.addEventListener("storage", e => { if (e.key === STORE_KEY || e.key === null) render(); });
    window.addEventListener("peer-mentoring-changed", render);
})();
