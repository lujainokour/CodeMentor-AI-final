/* Admin › Student insights (AI). Reads /api/admin/insights (SQL Server + ONNX risk model + BKT mastery) and renders
   the list, filters and a detail drawer. No data is computed in the browser; everything comes from the server. */
(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined && text !== null) n.textContent = text; if (cls) n.className = cls; return n; };
    const state = { csrf: null, data: null, open: null };
    const levelOrder = ["New", "Beginner", "Developing", "Proficient", "Advanced"];

    async function api(method, path, body) {
        const response = await fetch(path, {
            method, credentials: "same-origin", cache: "no-store",
            headers: { accept: "application/json", ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(method !== "GET" && state.csrf ? { "x-csrf-token": state.csrf } : {}) },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        let json = null; try { json = await response.json(); } catch { /* not JSON */ }
        if (!response.ok) throw Object.assign(new Error(json?.error?.message || `The server answered ${response.status}.`), { status: response.status, code: json?.error?.code });
        return json;
    }

    const pct = v => `${Math.round(v * 100)}%`;
    const ago = iso => {
        if (!iso) return "Never";
        const days = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
        return days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
    };
    const masteryBar = (value, label) => {
        const wrap = el("div", undefined, "ins-bar"); wrap.setAttribute("role", "img");
        wrap.setAttribute("aria-label", value === null || value === undefined ? `${label}: no data yet` : `${label}: ${value} out of 100`);
        const fill = el("span", undefined, "ins-bar-fill " + (value >= 80 ? "is-high" : value >= 60 ? "is-mid" : "is-low"));
        fill.style.width = `${value ?? 0}%`; wrap.append(fill);
        const out = el("div", undefined, "ins-mastery"); out.append(wrap, el("span", value === null || value === undefined ? "—" : String(value), "ins-mastery-num"));
        return out;
    };
    const levelBadge = (level, text) => el("span", text || level, "ins-level is-" + level.toLowerCase());
    const riskBadge = (atRisk, risk) => {
        const b = el("span", atRisk ? `Needs attention · ${pct(risk)}` : `On track · ${pct(risk)}`, "ins-risk " + (atRisk ? "is-risk" : "is-ok"));
        b.title = "Pilot model: probability of falling behind"; return b;
    };

    // ------------------------------------------------------------------ list
    function filtered() {
        const q = $("ins-search").value.trim().toLowerCase(), level = $("ins-level").value, lang = $("ins-language").value, riskOnly = $("ins-risk-only").checked;
        return state.data.students.filter(s => (!q || s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q))
            && (level === "all" || s.level === level) && (lang === "all" || s.language === lang) && (!riskOnly || s.atRisk));
    }

    function renderStats() {
        const root = $("ins-stats"); root.replaceChildren();
        const list = state.data.students;
        const mastered = list.filter(s => s.mastery !== null);
        const avg = mastered.length ? Math.round(mastered.reduce((a, s) => a + s.mastery, 0) / mastered.length) : null;
        const minutes = list.reduce((a, s) => a + s.studyMinutesThisWeek, 0);
        [["Students", String(list.length), "in this list"], ["Need attention", String(list.filter(s => s.atRisk).length), "flagged by the model"],
            ["Average mastery", avg === null ? "—" : String(avg), "out of 100"], ["Study time", String(minutes), "minutes this week"]]
            .forEach(([label, value, note]) => {
                const tile = el("article", undefined, "ins-stat");
                tile.append(el("h2", label), el("strong", value), el("small", note));
                root.append(tile);
            });
        const levels = el("article", undefined, "ins-stat ins-levels"); levels.append(el("h2", "Levels"));
        const row = el("div", undefined, "ins-level-row");
        levelOrder.forEach(l => row.append(levelBadge(l, `${l} · ${state.data.totals.byLevel[l] || 0}`)));
        levels.append(row); root.append(levels);
    }

    function renderTable() {
        const body = $("ins-body"); body.replaceChildren();
        const rows = filtered();
        $("ins-empty").hidden = rows.length > 0;
        rows.forEach(s => {
            const tr = el("tr");
            const who = el("td"); who.append(el("strong", s.name, "ins-name"), el("span", s.email, "ins-muted ins-small"));
            if (s.isTest) who.append(el("span", "Test", "admin-badge admin-badge-flag"));
            const study = el("td"); study.append(el("strong", `${s.studyMinutesThisWeek} min`), el("span", "Seen " + ago(s.lastSeenAt).toLowerCase(), "ins-muted ins-small"));
            const reason = el("td", undefined, "ins-reason"); reason.append(el("span", s.reasons[0] || "—"));
            if (s.weakTopics.length) reason.append(el("span", "Weak: " + s.weakTopics.join(", "), "ins-muted ins-small"));
            const action = el("td"); const view = el("button", "View", "button button-outline ins-view"); view.type = "button";
            view.setAttribute("aria-label", `View insights for ${s.name}`);
            view.addEventListener("click", () => openDrawer(s)); action.append(view);
            const level = el("td"); level.append(levelBadge(s.level));
            const mastery = el("td"); mastery.append(masteryBar(s.mastery, "Mastery"));
            const risk = el("td"); risk.append(riskBadge(s.atRisk, s.risk));
            tr.append(who, el("td", s.language), level, mastery, risk, study, reason, action);
            body.append(tr);
        });
        $("ins-message").classList.remove("is-error");
        $("ins-message").textContent = `${rows.length} of ${state.data.students.length} students · model ${state.data.model.version}`;
    }

    function fillSelect(select, values) {
        const keep = select.value; select.length = 1;
        values.forEach(v => select.append(new Option(v, v)));
        select.value = [...select.options].some(o => o.value === keep) ? keep : "all";
    }

    async function load(fresh) {
        $("ins-message").textContent = fresh ? "Recomputing every student…" : "Loading insights…";
        try {
            if (fresh) await api("POST", "/api/admin/insights/recompute");
            state.data = await api("GET", "/api/admin/insights?includeTest=" + $("ins-show-test").checked);
            fillSelect($("ins-level"), levelOrder.filter(l => state.data.students.some(s => s.level === l)));
            fillSelect($("ins-language"), [...new Set(state.data.students.map(s => s.language))].sort());
            renderStats(); renderTable();
        } catch (e) { $("ins-message").textContent = e.message; $("ins-message").classList.add("is-error"); }
    }

    // ------------------------------------------------------------------ drawer
    function section(title, ...children) { const s = el("section", undefined, "ins-section"); s.append(el("h3", title), ...children); return s; }

    function renderDetail(d) {
        const i = d.insight, root = $("ins-d-body"); root.replaceChildren();
        const head = el("div", undefined, "ins-d-summary");
        const card = (label, node) => { const c = el("div", undefined, "ins-d-card"); c.append(el("span", label, "ins-muted ins-small"), node); return c; };
        head.append(card("Level", levelBadge(i.level)), card("Overall mastery", el("strong", i.mastery === null ? "No answers yet" : `${i.mastery} / 100`)),
            card("Pilot model", riskBadge(i.atRisk, i.risk)));
        root.append(head);

        const reasons = el("ul", undefined, "ins-reasons");
        (i.reasons.length ? i.reasons : [{ text: "No single input stands out.", effect: 0 }]).forEach(r => {
            const li = el("li"); li.append(el("span", r.effect > 0 ? "▲" : r.effect < 0 ? "▼" : "•", r.effect > 0 ? "ins-up" : "ins-down"), el("span", r.text));
            reasons.append(li);
        });
        root.append(section(i.atRisk ? "Why the model flagged this student" : "Why the model sees this student on track", reasons,
            el("p", "▲ raises the chance of falling behind, ▼ lowers it. Each reason = the model's weight × the student's standardized value.", "ins-muted ins-small")));

        const topics = el("div", undefined, "ins-topics");
        if (!i.topics.length) topics.append(el("p", "No quiz or lesson-check answers yet.", "ins-muted"));
        i.topics.forEach(t => {
            const row = el("div", undefined, "ins-topic");
            row.append(el("span", t.topic, "ins-topic-name"), masteryBar(t.mastery, t.topic), el("span", `${t.correct}/${t.answers} right`, "ins-muted ins-small"));
            topics.append(row);
        });
        root.append(section("Topic mastery (Bayesian Knowledge Tracing)", topics));

        const chart = el("div", undefined, "ins-days"); const max = Math.max(30, ...d.studyDays.map(x => x.minutes));
        d.studyDays.forEach(x => {
            const col = el("div", undefined, "ins-day"); col.title = `${x.day}: ${x.minutes} min`;
            const bar = el("span", undefined, "ins-day-bar"); bar.style.height = `${Math.max(2, Math.round(100 * x.minutes / max))}%`;
            col.append(bar, el("span", x.day.slice(8), "ins-day-label")); chart.append(col);
        });
        root.append(section("Study minutes, last 14 days", chart));

        const ai = el("div", undefined, "ins-ai");
        const text = el("p", i.aiSummary || (d.aiAvailable ? "No AI summary yet." : "AI summaries need a Gemini key on the server. Everything else on this page works without it."), i.aiSummary ? "ins-ai-text" : "ins-muted");
        const button = el("button", i.aiSummary ? "Write a new AI summary" : "Write AI summary", "button"); button.type = "button"; button.disabled = !d.aiAvailable;
        const status = el("p", i.aiSummaryAt ? "Written " + ago(i.aiSummaryAt).toLowerCase() : "", "ins-muted ins-small"); status.setAttribute("role", "status");
        button.addEventListener("click", async () => {
            button.disabled = true; status.textContent = "Asking the AI…";
            try { const r = await api("POST", `/api/admin/insights/${d.student.id}/summary`); text.textContent = r.aiSummary; text.className = "ins-ai-text"; status.textContent = "Written just now"; }
            catch (e) { status.textContent = e.message; }
            finally { button.disabled = false; }
        });
        ai.append(text, button, status);
        root.append(section("AI summary (Gemini)", ai));

        const table = el("table", undefined, "ins-features"); const tb = el("tbody");
        i.features.forEach(f => { const tr = el("tr"); tr.append(el("td", f.name), el("td", String(f.value)), el("td", (f.effect > 0 ? "+" : "") + f.effect.toFixed(2), f.effect > 0.01 ? "ins-up" : f.effect < -0.01 ? "ins-down" : "")); tb.append(tr); });
        const thead = el("thead"); const hr = el("tr"); ["Model input (14 days)", "Value", "Effect"].forEach(h => hr.append(el("th", h))); thead.append(hr);
        table.append(thead, tb);
        const details = el("details", undefined, "ins-section"); details.append(el("summary", "Model inputs"), table);
        root.append(details);

        const foot = el("div", undefined, "ins-d-foot");
        const again = el("button", "Recompute this student", "button button-outline"); again.type = "button";
        again.addEventListener("click", async () => { again.disabled = true; try { renderDetail(await api("POST", `/api/admin/insights/${d.student.id}/recompute`)); } catch (e) { again.textContent = e.message; } });
        foot.append(el("span", `Computed ${ago(i.computedAt).toLowerCase()} · ${d.model.version}`, "ins-muted ins-small"), again);
        root.append(foot);
    }

    async function openDrawer(s) {
        state.open = s.id;
        $("ins-d-name").textContent = s.name; $("ins-d-email").textContent = s.email; $("ins-d-path").textContent = s.language.toUpperCase();
        $("ins-d-body").replaceChildren(el("p", "Loading…", "ins-muted"));
        const dialog = $("ins-drawer"); if (!dialog.open) dialog.showModal();
        try { const d = await api("GET", `/api/admin/insights/${s.id}`); if (state.open === s.id) renderDetail(d); }
        catch (e) { $("ins-d-body").replaceChildren(el("p", e.message, "form-message is-error")); }
    }

    // Keep the page hidden (max 1.2 s) until the first list is drawn, so the stats do not push the filters down.
    const releaseEntry = window.cmPageEntry?.hold() || (() => {});
    document.addEventListener("DOMContentLoaded", async () => {
        try {
            const status = await api("GET", "/api/auth/status");
            if (status?.user?.role !== "admin") throw new Error("Sign in as an administrator to see student insights.");
            state.csrf = status.csrfToken;
        } catch (e) { $("ins-message").textContent = e.message; releaseEntry(); return; }
        try { $("ins-show-test").checked = sessionStorage.getItem("cm-admin-show-test") === "1"; } catch { /* ignore */ }
        ["ins-search", "ins-level", "ins-language", "ins-risk-only"].forEach(id => $(id).addEventListener("input", () => state.data && renderTable()));
        $("ins-show-test").addEventListener("change", () => { try { sessionStorage.setItem("cm-admin-show-test", $("ins-show-test").checked ? "1" : "0"); } catch { /* ignore */ } load(false); });
        $("ins-recompute").addEventListener("click", async () => { const b = $("ins-recompute"); b.disabled = true; await load(true); b.disabled = false; });
        $("ins-d-close").addEventListener("click", () => $("ins-drawer").close());
        $("ins-drawer").addEventListener("click", e => { if (e.target === $("ins-drawer")) $("ins-drawer").close(); });
        try { await load(false); } finally { releaseEntry(); }
        const wanted = new URLSearchParams(location.search).get("student");
        const match = wanted && state.data?.students.find(s => s.id === wanted);
        if (match) openDrawer(match);
    });
})();
