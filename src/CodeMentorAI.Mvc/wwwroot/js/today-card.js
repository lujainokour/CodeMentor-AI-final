/* Dashboard › "Today" card: today's study-plan item, the student's level and minutes studied today.
   Reads only the signed-in student's own data (/api/student/study-plan and /api/student/insights).
   The page stays still while it loads (the card keeps its size; see css/insights.css) and the card is
   hidden when the server is not reachable (static copy of the site). */
(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined && text !== null) n.textContent = text; if (cls) n.className = cls; return n; };
    const get = async url => {
        const r = await fetch(url, { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
    };
    const todayIso = () => new Date().toISOString().slice(0, 10);   // plan days and study days are UTC dates

    function plan(p) {
        const main = $("today-plan-main"), sub = $("today-plan-sub"), link = $("today-plan-link");
        if (!p) {
            main.textContent = "No plan yet";
            sub.textContent = "Tell CodeMentor how many minutes you have each day and get a 7-day plan.";
            link.textContent = "Make my plan"; link.href = "study-plan.html"; return null;
        }
        const index = (p.days || []).findIndex(d => d.date === todayIso());
        if (index < 0) {
            main.textContent = "Your plan week has ended";
            sub.textContent = "Make a new plan for the coming week."; link.textContent = "Make a new plan"; link.href = "study-plan.html"; return null;
        }
        const day = p.days[index], items = day.items || [];
        if (p.done?.[index]) {
            main.textContent = "Today is done ✓";
            sub.textContent = `Day ${index + 1} of 7 finished. Great work!`; link.textContent = "See the rest of my week"; link.href = "study-plan.html"; return day.minutes;
        }
        const first = items[0];
        main.textContent = first ? first.title : "Free practice";
        const more = items.length > 1 ? ` · then ${items.length - 1} more` : "";
        sub.textContent = `Day ${index + 1} of 7 · ${day.minutes} min planned${more}`;
        link.textContent = first ? "Start this" : "Open my study plan"; link.href = first?.href || "study-plan.html";
        return day.minutes;
    }

    function level(d) {
        const main = $("today-level-main"), sub = $("today-level-sub");
        if (!d) { main.replaceChildren(el("span", "Just starting", "ins-level is-new")); sub.textContent = "Answer a lesson check to see your level."; return; }
        const name = d.level === "New" ? "Just starting" : d.level;
        main.replaceChildren(el("span", name, "ins-level is-" + String(d.level).toLowerCase()));
        if (d.mastery !== null && d.mastery !== undefined) main.append(el("span", `${d.mastery}/100 mastery`, "today-mastery"));
        const focus = d.focus?.[0]?.topic?.replace(/^[^·]+·\s*/, "");
        sub.textContent = focus ? `Focus next: ${focus}` : d.message || "";
    }

    function time(d, planned) {
        const minutes = (d?.studyDays || []).find(x => x.day === todayIso())?.minutes || 0;
        const goal = planned || 0;
        $("today-time-main").textContent = goal ? `${minutes} of ${goal} min` : `${minutes} min`;
        const bar = $("today-time-bar"); bar.max = Math.max(goal, minutes, 1); bar.value = minutes;
        bar.setAttribute("aria-label", goal ? `Studied ${minutes} of ${goal} planned minutes today` : `Studied ${minutes} minutes today`);
        $("today-time-sub").textContent = goal && minutes >= goal ? "Daily goal reached 🎉" : "Counted only while you are active on CodeMentor.";
    }

    document.addEventListener("DOMContentLoaded", async () => {
        const card = $("today-card"); if (!card) return;
        try {
            const [p, d] = await Promise.all([get("/api/student/study-plan"), get("/api/student/insights")]);
            $("today-date").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
            const planned = plan(p?.plan || null);
            level(d); time(d, planned);
            card.classList.remove("is-loading"); card.removeAttribute("aria-busy");
        } catch { card.hidden = true; }
    });
})();
