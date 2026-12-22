/* Home page road map: the rail fills as the section scrolls into view, and each stop lights up when the fill reaches it. */
(() => {
    "use strict";
    function init() {
        const track = document.getElementById("road-map");
        if (!track) return;
        const steps = [...track.querySelectorAll(".rm-step")];
        const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let queued = false;
        function update() {
            queued = false;
            const r = track.getBoundingClientRect();
            const start = innerHeight * 0.9, end = innerHeight * 0.55;
            let p = reduce ? 1 : (start - r.top) / (start - end);
            if (innerHeight + scrollY >= document.documentElement.scrollHeight - 40) p = 1;
            p = Math.max(0, Math.min(1, p));
            track.style.setProperty("--p", p.toFixed(3));
            steps.forEach((s, i) => s.classList.toggle("is-lit", p >= (i / (steps.length - 1)) - 0.001));
        }
        const ask = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
        addEventListener("scroll", ask, { passive: true });
        addEventListener("resize", ask);
        track.classList.add("is-ready");
        update();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
