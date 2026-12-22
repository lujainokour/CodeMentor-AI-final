/* Home page closing section: the visitor types a name, runs print("Hello, <name>!"), and gets a welcome. */
(() => {
    "use strict";
    function init() {
        const form = document.getElementById("first-line");
        if (!form) return;
        const input = form.querySelector(".fl-input");
        const out = form.querySelector(".fl-out-text");
        const outBox = form.querySelector(".fl-out");
        const welcome = form.querySelector(".fl-welcome");
        const welcomeText = form.querySelector(".fl-welcome-text");
        const run = form.querySelector(".fl-run");

        function fit() { input.style.width = Math.max(input.placeholder.length, input.value.length) + 1 + "ch"; }
        input.addEventListener("input", fit);
        fit();

        form.addEventListener("submit", e => {
            e.preventDefault();
            const name = input.value.trim().replace(/\s+/g, " ");
            if (!name) {
                outBox.classList.add("is-error");
                out.textContent = "Type your name between the quotes first.";
                input.focus();
                return;
            }
            outBox.classList.remove("is-error");
            run.disabled = true;
            out.textContent = "Running…";
            setTimeout(() => {
                out.textContent = `Hello, ${name}!`;
                outBox.classList.add("is-done");
                welcomeText.textContent = `That was your first line of code, ${name}. Ready for the next one?`;
                welcome.hidden = false;
                run.disabled = false;
            }, 600);
        });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
