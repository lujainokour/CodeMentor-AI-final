/* Home page journey: as the page scrolls, the rail fills and each step lights up in turn. Decoration only:
   all four steps are always in the page for screen readers, and nothing moves with reduced motion. */
(() => {
    "use strict";
    function init() {
        const section = document.querySelector(".climb");
        if (!section) return;
        const track = section.querySelector(".climb-track");
        const steps = [...section.querySelectorAll(".climb-step")];
        const now = section.querySelector(".climb-meter-now");
        const bar = section.querySelector(".climb-meter-bar i");
        let queued = false;
        function update() {
            queued = false;
            const vh = window.innerHeight, r = track.getBoundingClientRect();
            const line = vh * 0.55;                                   // the "reading line"
            const p = Math.min(1, Math.max(0, (line - r.top) / Math.max(1, r.height)));
            track.style.setProperty("--p", p.toFixed(4));
            let active = 0;
            steps.forEach((s, i) => { if (s.getBoundingClientRect().top < line) active = i; });
            steps.forEach((s, i) => { s.classList.toggle("is-active", i === active); s.classList.toggle("is-done", i < active || (i === active && p >= 1)); s.classList.toggle("is-lit", i <= active); });
            now.textContent = String(active + 1).padStart(2, "0");
            bar.style.width = ((active + 1) / steps.length * 100) + "%";
        }
        const ask = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
        section.classList.add("climb-live");
        window.addEventListener("scroll", ask, { passive: true });
        window.addEventListener("resize", ask);
        document.addEventListener("scroll", ask, { passive: true, capture: true });   // pages that scroll an inner box
        update();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
