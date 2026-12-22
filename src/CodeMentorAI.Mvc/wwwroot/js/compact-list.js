/* Compact lists: turns long lists of expanded record cards into a compact table with pagination
   (5 / 10 / 25), an optional search box, and a side drawer that shows one record's full details.
   The page's own cards stay in the DOM (hidden) and keep their behaviour: the drawer shows a copy,
   and every button pressed in the drawer is forwarded to the same button on the real card, so all
   existing actions (pause, delete, cancel, add note, ...) work exactly as before. UI only. */
(() => {
    "use strict";
    const n = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined && text !== null) e.textContent = text; if (cls) e.className = cls; return e; };
    const clean = s => String(s || "").replace(/\s+/g, " ").trim();
    const txt = (card, sel) => clean(card.querySelector(sel)?.textContent);
    // Text after a bold label such as "<strong>Session:</strong> Python" -> "Python"
    const field = (card, label) => {
        for (const el of card.querySelectorAll("p, span, div, li")) {
            const s = el.querySelector(":scope > strong"); if (!s || !clean(s.textContent).toLowerCase().startsWith(label.toLowerCase())) continue;
            return clean(el.textContent.slice(el.textContent.indexOf(s.textContent) + s.textContent.length)).replace(/^:\s*/, "");
        }
        return "";
    };
    const pick = (card, re) => { for (const p of card.querySelectorAll("p")) { const m = clean(p.textContent).match(re); if (m) return clean(m[1]); } return ""; };
    const badge = (text, cls) => { const b = n("span", text || "—", "cl-badge " + (cls || "")); const t = (text || "").toLowerCase();
        b.classList.add(/active|confirmed|completed|published|approved|enabled/.test(t) ? "is-ok" : /cancel|declin|reject|suspend|delete|fail/.test(t) ? "is-bad" : /pend|request|paused|draft|hold|wait/.test(t) ? "is-warn" : "is-info"); return b; };
    const person = (name, sub) => { const w = n("div", undefined, "cl-person"); const i = n("span", clean(name).split(/\s+/).slice(0, 2).map(x => Array.from(x)[0] || "").join("").toUpperCase() || "?", "cl-avatar"); i.setAttribute("aria-hidden", "true");
        const t = n("div"); t.append(n("strong", name || "—")); if (sub) t.append(n("span", sub)); w.append(i, t); return w; };

    // ---- page configurations (only those whose list exists on the page are used) -------------------------
    const CONFIGS = [
        {   // Admin · Platform bookings
            list: "#teacher-bookings-list", item: "article.teacher-card", noun: "booking",
            title: c => `${txt(c, ".teacher-card-title")} · ${field(c, "Session")}`,
            key: c => txt(c, ".teacher-card-title") + "|" + field(c, "Appointment"),
            columns: [
                ["Learner", c => person(txt(c, ".teacher-card-title"), txt(c, ".teacher-meta"))],
                ["Session", c => field(c, "Session")],
                ["Appointment", c => field(c, "Appointment")],
                ["Price", c => txt(c, ".teacher-price")],
                ["Status", c => badge(txt(c, ".teacher-card-header .teacher-badge"))]
            ]
        },
        {   // Admin · Platform sessions
            list: "#teacher-sessions-list", item: "article.teacher-session-card", noun: "session",
            title: c => txt(c, ".teacher-session-title"),
            key: c => c.querySelector("[data-id]")?.dataset.id || txt(c, ".teacher-session-title"),
            columns: [
                ["Session", c => { const w = n("div", undefined, "cl-two"); w.append(n("strong", txt(c, ".teacher-session-title")), n("span", txt(c, ".teacher-session-desc"))); return w; }],
                ["Subject", c => c.dataset.subject || "—"],
                ["Level", c => c.dataset.level || "—"],
                ["Duration", c => field(c, "Duration")],
                ["Fee", c => field(c, "Fee")],
                ["Enrolled", c => field(c, "Students enrolled")],
                ["Status", c => badge(c.dataset.status)]
            ]
        },
        {   // Admin · Session follow-up (mentored students)
            list: "#teacher-students-list", item: "article.teacher-student-card", noun: "student", search: true,
            title: c => txt(c, "h3"),
            key: c => c.querySelector("[data-id]")?.dataset.id || txt(c, "h3"),
            columns: [
                ["Student", c => { const meta = txt(c, ".teacher-student-header .teacher-meta"); return person(txt(c, "h3"), meta.split(" · ")[0]); }],
                ["Course", c => (txt(c, ".teacher-student-header .teacher-meta").split("Course:")[1] || "—").trim()],
                ["Sessions completed", c => clean(c.querySelectorAll(".teacher-student-header .teacher-meta")[1]?.querySelector("strong")?.textContent) || "0"],
                ["Notes", c => String(c.querySelectorAll(".teacher-note-item").length)],
                ["Status", c => badge(txt(c, ".teacher-student-header .teacher-badge"))]
            ]
        },
        {   // Admin · Tutor oversight → Sessions tab
            root: "#admin-mentoring-monitor", list: "#oversight-sessions", item: "article.services-card", noun: "session", search: true,
            title: c => txt(c, "h3"),
            key: c => txt(c, "h3") + "|" + clean(c.querySelectorAll("p")[0]?.textContent),
            columns: [
                ["Session", c => txt(c, "h3")],
                ["Tutor", c => { const p = clean(c.querySelectorAll("p")[0]?.textContent).split(" · "); return person(p[0], p[1]); }],
                ["Language", c => clean(c.querySelectorAll("p")[0]?.textContent).split(" · ")[2] || "—"],
                ["Duration · price", c => clean(c.querySelectorAll("p")[1]?.textContent).split(" · ").slice(1).join(" · ")],
                ["Status", c => { const s = clean(c.querySelectorAll("p")[1]?.textContent).split(" · ")[0]; return badge(/Administrator hold/.test(c.textContent) ? "On hold" : s); }]
            ]
        },
        {   // Admin · Tutor oversight → Session bookings tab
            root: "#admin-mentoring-bookings", list: "#oversight-bookings", item: "article.services-card", noun: "booking", search: true,
            title: c => txt(c, "h3"),
            key: c => txt(c, "h3") + "|" + pick(c, /^Learner:\s*(.*)$/) + "|" + clean(c.querySelectorAll("p")[2]?.textContent),
            columns: [
                ["Session", c => txt(c, "h3")],
                ["Learner", c => { const m = pick(c, /^Learner:\s*(.*)$/).match(/^(.*?)\s*\((.*)\)$/); return m ? person(m[1], m[2]) : "—"; }],
                ["Tutor", c => (pick(c, /^Student tutor:\s*(.*)$/).match(/^(.*?)\s*\(/) || [, "—"])[1]],
                ["When", c => clean(c.querySelectorAll("p")[2]?.textContent).split(" · ")[1] || "—"],
                ["Status", c => badge(clean(c.querySelectorAll("p")[2]?.textContent).split(" · ")[0])]
            ]
        }
    ];

    // ---- one compact list ---------------------------------------------------------------------------------
    const drawer = n("dialog", undefined, "cl-drawer"); drawer.setAttribute("aria-labelledby", "cl-drawer-title");
    const dHead = n("div", undefined, "cl-drawer-head"); const dTitle = n("h2"); dTitle.id = "cl-drawer-title";
    const dClose = n("button", "×", "cl-drawer-x"); dClose.type = "button"; dClose.setAttribute("aria-label", "Close details");
    const dBody = n("div", undefined, "cl-drawer-body"); dHead.append(dTitle, dClose); drawer.append(dHead, dBody);
    dClose.addEventListener("click", () => drawer.close());
    drawer.addEventListener("click", e => { if (e.target === drawer) drawer.close(); });
    let openState = null;   // { list, key }
    drawer.addEventListener("close", () => { openState = null; dBody.replaceChildren(); });

    function attach(cfg) {
        const root = document.querySelector(cfg.root || cfg.list); if (!root) return;
        const state = { page: 0, size: 5, q: "" };
        const host = n("div", undefined, "cl-host");
        const tools = n("div", undefined, "cl-tools");
        let search = null;
        if (cfg.search) {
            const label = n("label", undefined, "cl-search"); search = n("input"); search.type = "search"; search.placeholder = `Search ${cfg.noun}s…`; search.setAttribute("aria-label", `Search ${cfg.noun}s`);
            label.append(search); tools.append(label);
            search.addEventListener("input", () => { state.q = search.value.trim().toLowerCase(); state.page = 0; draw(); });
        }
        const count = n("p", "", "cl-count"); count.setAttribute("role", "status");
        const sizeWrap = n("label", undefined, "cl-size"); sizeWrap.append(n("span", "Rows"));
        const size = n("select"); size.setAttribute("aria-label", "Rows per page"); [5, 10, 25].forEach(v => { const o = n("option", String(v)); o.value = String(v); size.append(o); });
        size.addEventListener("change", () => { state.size = +size.value; state.page = 0; draw(); }); sizeWrap.append(size);
        tools.append(count, sizeWrap);
        const table = n("table", undefined, "cl-table"); const thead = n("thead"); const hr = n("tr");
        cfg.columns.forEach(([h]) => { const th = n("th", h); th.scope = "col"; hr.append(th); });
        const thA = n("th", ""); thA.scope = "col"; thA.className = "cl-col-action"; thA.append(n("span", "Details", "cl-sr")); hr.append(thA);
        thead.append(hr); const tbody = n("tbody"); table.append(thead, tbody);
        const wrap = n("div", undefined, "cl-table-wrap"); wrap.append(table);
        const pager = n("nav", undefined, "cl-pager"); pager.setAttribute("aria-label", `${cfg.noun} pages`);
        host.append(tools, wrap, pager);

        let cards = [];
        const pageHidden = c => c.hidden || c.style.display === "none";
        function container() { return document.querySelector(cfg.list); }
        function place() {
            const list = container(); if (!list) { host.remove(); return null; }
            list.classList.add("cl-collapsed");
            if (list.tagName === "DETAILS") { const sum = list.querySelector(":scope > summary"); if (host.parentNode !== list || host.previousElementSibling !== sum) sum ? sum.after(host) : list.prepend(host); }
            else if (host.nextElementSibling !== list) list.before(host);
            return list;
        }
        function collect() {
            const list = place(); cards = list ? [...list.querySelectorAll(":scope > " + cfg.item)] : [];
            cards.forEach(c => c.classList.add("cl-item"));
            host.hidden = cards.length === 0;
        }
        function draw() {
            const visible = cards.filter(c => !pageHidden(c) && (!state.q || clean(c.textContent).toLowerCase().includes(state.q)));
            const pages = Math.max(1, Math.ceil(visible.length / state.size)); state.page = Math.min(state.page, pages - 1);
            const from = state.page * state.size, shown = visible.slice(from, from + state.size);
            tbody.replaceChildren();
            shown.forEach(card => {
                const tr = n("tr"); tr.tabIndex = -1;
                cfg.columns.forEach(([h, get]) => { const td = n("td"); td.dataset.label = h; let v; try { v = get(card); } catch { v = "—"; } td.append(v instanceof Node ? v : document.createTextNode(clean(v) || "—")); tr.append(td); });
                const td = n("td", undefined, "cl-col-action"); const view = n("button", "View", "cl-view"); view.type = "button"; view.setAttribute("aria-label", `View ${cfg.noun}: ${cfg.title(card)}`);
                view.addEventListener("click", e => { e.stopPropagation(); open(card); }); td.append(view); tr.append(td);
                tr.addEventListener("click", e => { if (!e.target.closest("a, button, input, select")) open(card); });
                tbody.append(tr);
            });
            if (!shown.length) { const tr = n("tr"); const td = n("td", state.q ? `No ${cfg.noun}s match “${search?.value}”.` : `No ${cfg.noun}s match the current filters.`, "cl-empty"); td.colSpan = cfg.columns.length + 1; tr.append(td); tbody.append(tr); }
            count.textContent = visible.length ? `Showing ${from + 1}–${from + shown.length} of ${visible.length} ${cfg.noun}${visible.length === 1 ? "" : "s"}` : `0 ${cfg.noun}s`;
            pager.replaceChildren();
            if (pages > 1) {
                const btn = (label, page, aria, current) => { const b = n("button", label, "cl-page" + (current ? " is-current" : "")); b.type = "button"; b.disabled = page < 0 || page >= pages; if (aria) b.setAttribute("aria-label", aria); if (current) b.setAttribute("aria-current", "page"); b.addEventListener("click", () => { const go = () => { state.page = page; draw(); }; if (window.cmKeepPosition) window.cmKeepPosition(pager, go); else go(); }); pager.append(b); };
                btn("‹ Prev", state.page - 1, "Previous page");
                for (let i = 0; i < pages; i++) btn(String(i + 1), i, `Page ${i + 1}`, i === state.page);
                btn("Next ›", state.page + 1, "Next page");
            }
        }
        function open(card) {
            dTitle.textContent = cfg.title(card) || "Details";
            const copy = card.cloneNode(true); copy.classList.remove("cl-item"); copy.removeAttribute("id"); copy.querySelectorAll("[id]").forEach(e => e.removeAttribute("id"));
            // Buttons in the copy press the same button on the real card (the page's own handlers stay in charge).
            const realControls = [...card.querySelectorAll("button, summary")], copyControls = [...copy.querySelectorAll("button, summary")];
            copyControls.forEach((b, i) => { if (b.tagName === "SUMMARY") return; b.addEventListener("click", e => { e.preventDefault(); realControls[i]?.click(); }); });
            dBody.replaceChildren(copy);
            openState = { cfg, key: cfg.key(card) };
            if (!drawer.open) drawer.showModal();
        }
        function refresh() {
            collect(); draw();
            if (openState && openState.cfg === cfg) {   // the page re-rendered: show the updated record, or close if it is gone
                const again = cards.find(c => cfg.key(c) === openState.key);
                if (again) open(again); else drawer.close();
            }
        }
        let timer = 0;
        const observer = new MutationObserver(muts => {
            if (muts.every(m => host.contains(m.target) || m.target === host)) return;
            clearTimeout(timer); timer = setTimeout(refresh, 60);
        });
        observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style"] });
        refresh();
    }

    function start() {
        if (!document.body.contains(drawer)) document.body.append(drawer);
        CONFIGS.forEach(cfg => { try { attach(cfg); } catch (error) { console.warn("compact list", cfg.list, error); } });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
