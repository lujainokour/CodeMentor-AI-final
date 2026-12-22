/* My study plan: reads and generates the 7-day plan on the server (/api/student/study-plan) and shows real study time. */
(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined && text !== null) n.textContent = text; if (cls) n.className = cls; return n; };
    const state = { csrf: null, plan: null, average: 0, aiAvailable: false };
    const kinds = { lesson: "Lesson", review: "Review", practice: "Practice", quiz: "Quiz" };

    async function api(method, path, body) {
        const response = await fetch(path, {
            method, credentials: "same-origin", cache: "no-store",
            headers: { accept: "application/json", ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(method !== "GET" && state.csrf ? { "x-csrf-token": state.csrf } : {}) },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        let json = null; try { json = await response.json(); } catch { /* not JSON */ }
        if (!response.ok) throw new Error(json?.error?.message || `The server answered ${response.status}.`);
        return json;
    }

    const dayName = iso => new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
    const today = () => new Date().toISOString().slice(0, 10);

    function setMinutes(value) { const v = Math.max(10, Math.min(240, Math.round(value / 5) * 5 || 30)); $("plan-minutes").value = v; $("plan-minutes-range").value = Math.min(180, v); }

    function renderAverage() {
        $("plan-average").textContent = state.average > 0
            ? `This week you studied about ${state.average} minutes a day on CodeMentor.`
            : "No study time recorded this week yet. Your plan starts at a comfortable daily goal and adapts as you study.";
    }

    function renderPlan() {
        const p = state.plan, list = $("plan-week"); list.replaceChildren();
        $("plan-empty").hidden = !!p; $("plan-coach").hidden = !p;
        if (!p) { $("plan-progress").textContent = ""; return; }
        $("plan-coach-text").textContent = p.coachNote || "";
        const source = { chosen: "the time you chose", average: "your real average", default: "a starting estimate" }[p.minutesSource];
        $("plan-meta").textContent = `${p.minutesPerDay} minutes a day (${source}) · made ${new Date(p.createdAt).toLocaleString()}`;
        const doneCount = p.done.filter(Boolean).length;
        $("plan-progress").textContent = `${doneCount} of 7 days done`;
        p.days.forEach((d, i) => {
            const li = el("li", undefined, "plan-day" + (p.done[i] ? " is-done" : "") + (d.date === today() ? " is-today" : ""));
            const head = el("div", undefined, "plan-day-head");
            const title = el("h3"); title.append(el("span", dayName(d.date)), el("span", `${d.minutes} min`, "plan-day-min"));
            if (d.date === today()) title.append(el("span", "Today", "plan-today"));
            const label = el("label", undefined, "plan-done");
            const box = el("input"); box.type = "checkbox"; box.checked = p.done[i];
            box.setAttribute("aria-label", `Mark ${dayName(d.date)} as done`);
            box.addEventListener("change", async () => {
                box.disabled = true;
                try { state.plan = await api("PUT", `/api/student/study-plan/${p.id}/days/${i}`, { done: box.checked }); renderPlan(); }
                catch (e) { box.checked = !box.checked; $("plan-message").textContent = e.message; }
                finally { box.disabled = false; }
            });
            label.append(box, el("span", "Done"));
            head.append(title, label);
            const items = el("ul", undefined, "plan-items");
            d.items.forEach(item => {
                const row = el("li", undefined, "plan-item is-" + item.kind);
                const a = el("a", item.title); a.href = item.href;
                row.append(el("span", kinds[item.kind] || item.kind, "plan-kind"), a, el("span", `${item.minutes} min`, "plan-item-min"));
                items.append(row);
            });
            li.append(head, items); list.append(li);
        });
    }

    async function renderDays() {
        try {
            const d = await api("GET", "/api/student/insights");
            const root = $("plan-days"); root.replaceChildren();
            const max = Math.max(30, ...d.studyDays.map(x => x.minutes));
            d.studyDays.forEach(x => {
                const col = el("div", undefined, "ins-day"); col.title = `${x.day}: ${x.minutes} min`;
                const bar = el("span", undefined, "ins-day-bar"); bar.style.height = `${Math.max(2, Math.round(100 * x.minutes / max))}%`;
                col.append(el("span", `${x.minutes}`, "ins-day-label"), bar, el("span", new Date(x.day + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" }), "ins-day-label"));
                root.append(col);
            });
        } catch { /* chart is optional */ }
    }

    async function generate(minutes, useAverage = false) {
        const button = $("plan-generate"); button.disabled = true; $("plan-auto").disabled = true;
        $("plan-message").textContent = state.aiAvailable ? "Building your plan and asking the AI coach…" : "Building your plan…";
        try {
            const r = await api("POST", "/api/student/study-plan", { minutesPerDay: minutes, useAverage, aiNote: true });
            state.plan = r.plan; state.average = r.averageMinutes; renderAverage(); renderPlan();
            $("plan-message").textContent = "Your new plan is ready.";
            $("plan-coach").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
        } catch (e) { $("plan-message").textContent = e.message; }
        finally { button.disabled = false; $("plan-auto").disabled = false; }
    }

    // Keep the page hidden (max 1.2 s) until the plan and chart are drawn, so nothing jumps.
    const releaseEntry = window.cmPageEntry?.hold() || (() => {});
    document.addEventListener("DOMContentLoaded", async () => {
        try {
            const status = await api("GET", "/api/auth/status");
            if (status?.user?.role !== "student") throw new Error("Sign in as a student to see your study plan.");
            state.csrf = status.csrfToken;
            const r = await api("GET", "/api/student/study-plan");
            state.plan = r.plan; state.average = r.averageMinutes; state.aiAvailable = r.aiAvailable;
            setMinutes(r.plan?.minutesPerDay || r.averageMinutes || 30);
            renderAverage(); renderPlan(); await renderDays();
        } catch (e) { $("plan-message").textContent = e.message; return; }
        finally { releaseEntry(); }
        $("plan-minutes-range").addEventListener("input", () => { $("plan-minutes").value = $("plan-minutes-range").value; });
        $("plan-minutes").addEventListener("input", () => { const v = +$("plan-minutes").value; if (v >= 10) $("plan-minutes-range").value = Math.min(180, v); });
        $("plan-form").addEventListener("submit", e => { e.preventDefault(); const v = +$("plan-minutes").value; if (!(v >= 10 && v <= 240)) { $("plan-message").textContent = "Choose between 10 and 240 minutes."; return; } generate(v); });
        $("plan-auto").addEventListener("click", () => generate(null, true));
        window.addEventListener("cm-study-time", renderDays);
    });
})();
