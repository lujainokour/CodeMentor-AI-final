/* Home page FAQ: pick a question and the robot answers it in its speech bubble.
   The questions and answers come from the <details> list, which stays as the fallback without JavaScript.
   Screen readers hear each full answer once. */
(() => {
    "use strict";
    const slow = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = ms => new Promise(r => setTimeout(r, slow ? ms : 0));
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

    function init() {
        const root = document.getElementById("faq-chat");
        if (!root) return;
        const faq = root.querySelector(".fb-faq");
        const items = [...faq.querySelectorAll("details")].map(d => ({ q: d.querySelector("summary").textContent.trim(), a: d.querySelector("p").textContent.trim() }));
        if (!items.length) return;
        const asked = root.querySelector(".fq-asked"), ans = root.querySelector(".fq-answer"), bubble = root.querySelector(".fq-bubble"), sr = root.querySelector(".fq-sr");
        const list = el("ol", "fq-list");
        faq.replaceWith(list);
        root.classList.add("fq-live");
        let run = 0;

        async function answer(item, btn) {
            const me = ++run;
            list.querySelectorAll(".fq-q").forEach(b => { b.classList.toggle("is-on", b === btn); b.setAttribute("aria-pressed", String(b === btn)); });
            asked.textContent = item.q;
            ans.textContent = ""; bubble.classList.add("thinking");
            sr.textContent = item.a;                                   // announced once, in full
            await wait(650);
            if (me !== run) return;
            bubble.classList.remove("thinking");
            if (!slow) { ans.textContent = item.a; return; }
            for (const word of item.a.split(" ")) {
                if (me !== run) return;
                ans.textContent += (ans.textContent ? " " : "") + word;
                await wait(40);
            }
        }
        items.forEach((item, i) => {
            const li = el("li"), b = el("button", "fq-q");
            b.type = "button"; b.setAttribute("aria-pressed", "false");
            b.append(el("span", "fq-n", String(i + 1).padStart(2, "0")), el("span", "fq-qt", item.q), el("span", "fq-arrow", "→"));
            b.querySelector(".fq-n").setAttribute("aria-hidden", "true"); b.querySelector(".fq-arrow").setAttribute("aria-hidden", "true");
            b.addEventListener("click", () => answer(item, b));
            li.append(b); list.append(li);
        });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
