/* My Progress › "My level" card. Reads the signed-in student's own level and topic mastery from /api/student/insights.
   The student never sees risk wording; the server sends a soft message instead. Hidden when the server is not reachable. */
(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined && text !== null) n.textContent = text; if (cls) n.className = cls; return n; };
    const bar = (value, label) => {
        const wrap = el("div", undefined, "ins-bar"); wrap.setAttribute("role", "img"); wrap.setAttribute("aria-label", `${label}: ${value ?? 0} out of 100`);
        const fill = el("span", undefined, "ins-bar-fill " + (value >= 80 ? "is-high" : value >= 60 ? "is-mid" : "is-low")); fill.style.width = `${value ?? 0}%`; wrap.append(fill);
        const out = el("div", undefined, "ins-mastery"); out.append(wrap, el("span", value === null || value === undefined ? "—" : String(value), "ins-mastery-num")); return out;
    };
    const topicList = (root, topics, empty) => {
        root.replaceChildren();
        if (!topics.length) { root.append(el("p", empty, "sp-small")); return; }
        topics.forEach(t => { const row = el("div", undefined, "ins-topic"); row.append(el("span", t.topic.replace(/^[^·]+·\s*/, ""), "ins-topic-name"), bar(t.mastery, t.topic), el("span", `${t.correct}/${t.answers}`, "ins-muted ins-small")); root.append(row); });
    };
    document.addEventListener("DOMContentLoaded", async () => {
        const card = $("my-level-card"); if (!card) return;
        try {
            const response = await fetch("/api/student/insights", { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
            if (!response.ok) { card.hidden = true; return; }
            const d = await response.json();
            $("my-level-badge").replaceChildren(el("span", d.level === "New" ? "Just starting" : d.level, "ins-level is-" + d.level.toLowerCase()));
            $("my-level-mastery").replaceChildren(d.mastery === null ? el("span", "Answer a lesson check to see it", "sp-small") : bar(d.mastery, "Overall mastery"));
            $("my-level-message").textContent = d.message;
            $("my-level-message").classList.toggle("is-soft-alert", d.needsAttention);
            topicList($("my-level-strong"), d.strongest, "Answer a few more questions to see your strengths.");
            topicList($("my-level-focus"), d.focus, "Nothing to revisit right now. Great work!");
            card.classList.remove("is-loading"); card.removeAttribute("aria-busy");
        } catch { card.hidden = true; /* static copy of the site: no card */ }
    });
})();
