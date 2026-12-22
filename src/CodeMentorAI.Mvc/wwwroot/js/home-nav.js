/* Home page navbar: a floating pill. It firms up once the page scrolls, and the link for the section
   you are reading is highlighted (aria-current="location"). The mobile menu is still handled by main.js. */
(() => {
    "use strict";
    function init() {
        const header = document.querySelector(".site-header.pillnav");
        if (!header) return;
        const links = [...header.querySelectorAll('.navigation > a[href^="#"]')];
        const targets = links.map(a => document.getElementById(a.getAttribute("href").slice(1)));
        let queued = false;
        function update() {
            queued = false;
            header.classList.toggle("is-scrolled", scrollY > 24);
            const line = Math.max(160, innerHeight * 0.4);
            let current = -1;
            targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top <= line) current = i; });
            if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) current = targets.length - 1;
            links.forEach((a, i) => { if (i === current) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
        }
        const ask = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
        addEventListener("scroll", ask, { passive: true });
        addEventListener("resize", ask);
        update();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
