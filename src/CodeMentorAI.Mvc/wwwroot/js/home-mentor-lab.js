/* Home page "Mentor in action": run the prepared example, read the hint, pick the fix, run it again.
   A prepared walk-through (no AI call). Without the script, the static hint in <details> still works. */
(() => {
    "use strict";
    const HINT = "range() stops just before its end value, so range(1, 5) gives 1, 2, 3, 4. Which end value would include 5?";
    const CHOICES = {
        "5": "That is what the code has now, and it stops at 4. Try another one.",
        "6": "That’s it. You found the fix yourself.",
        "10": "Close, but now it prints up to 9. Which value stops right after 5?"
    };
    const slow = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = ms => new Promise(r => setTimeout(r, slow ? ms : 0));
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

    function init() {
        const root = document.getElementById("mentor-lab");
        if (!root) return;
        const run = root.querySelector(".ml-run"), out = root.querySelector(".ml-out"), stop = root.querySelector(".ml-stop");
        const chat = root.querySelector(".ml-chat");
        root.classList.add("ml-live");
        root.querySelector(".ml-hint-static").remove();
        let busy = false, asked = false, solved = false;

        async function execute() {
            if (busy) return; busy = true; run.disabled = true;
            const end = Number(stop.textContent);
            out.textContent = ""; out.classList.remove("ok");
            for (let n = 1; n < end; n++) { out.textContent += (n > 1 ? "\n" : "") + n; await wait(160); }
            busy = false; run.disabled = false;
            if (solved) { out.classList.add("ok"); out.textContent += "\n✓ 5 is printed"; return; }
            if (!asked) { asked = true; await wait(350); ask(); }
        }
        async function ask() {
            const you = chat.querySelector(".ml-you"); you.classList.add("show");
            await wait(600);
            const typing = el("p", "ml-bubble ml-mentor ml-typing"); typing.innerHTML = '<span>Mentor</span><i></i><i></i><i></i>';
            typing.setAttribute("aria-hidden", "true"); chat.append(typing);
            await wait(900);
            typing.remove();
            chat.append(say(HINT));
            const pick = el("div", "ml-choices"); pick.setAttribute("role", "group"); pick.setAttribute("aria-label", "Choose the new end value");
            pick.append(el("span", "ml-choices-label", "Change the 5 to:"));
            Object.keys(CHOICES).forEach(v => {
                const b = el("button", "ml-choice", v); b.type = "button";
                b.addEventListener("click", () => choose(v, b, pick));
                pick.append(b);
            });
            chat.append(pick);
        }
        function say(text) { const p = el("p", "ml-bubble ml-mentor show"); p.append(el("span", null, "Mentor"), document.createTextNode(text)); return p; }
        async function choose(v, btn, pick) {
            pick.querySelectorAll(".ml-choice").forEach(b => b.classList.toggle("picked", b === btn));
            chat.querySelector(".ml-reply")?.remove();
            const reply = say(CHOICES[v]); reply.classList.add("ml-reply"); if (v === "6") reply.classList.add("good");
            chat.append(reply);
            if (v !== "6") return;
            solved = true;
            pick.querySelectorAll(".ml-choice").forEach(b => b.disabled = true);
            stop.textContent = "6"; stop.classList.add("fixed");
            await wait(500);
            execute();
            const again = el("button", "ml-again", "Start over"); again.type = "button";
            again.addEventListener("click", reset); chat.append(again);
        }
        function reset() {
            solved = asked = false;
            stop.textContent = "5"; stop.classList.remove("fixed");
            out.classList.remove("ok"); out.textContent = "Press Run to see the output.";
            chat.querySelectorAll(".ml-mentor, .ml-choices, .ml-again").forEach(n => n.remove());
            chat.querySelector(".ml-you").classList.remove("show");
            run.focus();
        }
        run.addEventListener("click", execute);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
