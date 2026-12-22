/* Home page: the language bookshelf. Each language with a learning path is a book on a shelf.
   Hover or focus a book to read its title; press it to open the book as a two-page spread.
   Everything works by keyboard (arrows, Home/End, Enter, Esc) and is announced to screen readers. */
(() => {
    "use strict";
    const BOOKS = [
        { id: "python", name: "Python", mark: "Py", kind: "Coding practice", tone: "wine", h: 92,
          blurb: "Readable programming for scripting, automation and data. Start with the fundamentals and build towards a useful console program.",
          code: ['name = input("Your name: ")', 'print(f"Hello, {name}!")'] },
        { id: "javascript", name: "JavaScript", mark: "JS", kind: "Coding practice", tone: "sand", h: 86,
          blurb: "Interactive web experiences and general-purpose scripting. Practise in the browser as you learn.",
          code: ['const name = "World";', 'console.log(`Hello, ${name}!`);'] },
        { id: "csharp", name: "C#", mark: "C#", kind: "Lessons + quiz", tone: "ink", h: 96,
          blurb: "Structured applications with the .NET ecosystem. Short lessons and a level quiz.",
          code: ['var name = Console.ReadLine();', 'Console.WriteLine($"Hello, {name}!");'] },
        { id: "java", name: "Java", mark: "Jv", kind: "Lessons + quiz", tone: "ice", h: 89,
          blurb: "Object-oriented applications on the Java platform. Short lessons and a level quiz.",
          code: ['String name = "World";', 'System.out.println("Hello, " + name);'] },
        { id: "cpp", name: "C++", mark: "C++", kind: "Lessons + quiz", tone: "plum", h: 94,
          blurb: "Systems programming and performance-oriented applications. Short lessons and a level quiz.",
          code: ['std::string name = "World";', 'std::cout << "Hello, " << name;'] },
        { id: "typescript", name: "TypeScript", mark: "TS", kind: "Lessons + quiz", tone: "cream", h: 84,
          blurb: "Typed JavaScript for maintainable applications. Short lessons and a level quiz.",
          code: ['const name: string = "World";', 'console.log(`Hello, ${name}!`);'] },
        { id: "c", name: "C", mark: "C", kind: "Lessons + quiz", tone: "wine2", h: 80,
          blurb: "Low-level programming and systems foundations. Short lessons and a level quiz.",
          code: ['char name[] = "World";', 'printf("Hello, %s!\\n", name);'] },
        { id: "php", name: "PHP", mark: "PHP", kind: "Lessons + quiz", tone: "ink2", h: 88,
          blurb: "Server-side web application development. Short lessons and a level quiz.",
          code: ['$name = "World";', 'echo "Hello, $name!";'] },
        { id: "ruby", name: "Ruby", mark: "Rb", kind: "Lessons + quiz", tone: "rose", h: 91,
          blurb: "Expressive scripting and web applications. Short lessons and a level quiz.",
          code: ['name = "World"', 'puts "Hello, #{name}!"'] }
    ];
    const pathUrl = id => `pages/public/languages.html?language=${encodeURIComponent(id)}`;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

    function init() {
        const root = document.getElementById("language-shelf");
        if (!root) return;
        const now = root.querySelector(".bs-now-title"), nowKind = root.querySelector(".bs-now-kind");
        const shelf = root.querySelector(".bs-books");
        shelf.textContent = "";
        const buttons = BOOKS.map((b, i) => {
            const btn = el("button", `bs-book bs-${b.tone}`);
            btn.type = "button";
            btn.style.setProperty("--h", b.h + "%");
            btn.setAttribute("aria-label", `${b.name}. ${b.kind}. Open book`);
            btn.tabIndex = i === 0 ? 0 : -1;
            const spine = el("span", "bs-spine"); spine.setAttribute("aria-hidden", "true");
            spine.append(el("span", "bs-spine-mark", b.mark), el("span", "bs-spine-name", b.name), el("span", "bs-spine-foot", "CM"));
            btn.append(spine);
            const show = () => { now.textContent = b.name; nowKind.textContent = b.kind; buttons.forEach(x => x.classList.toggle("is-current", x === btn)); };
            btn.addEventListener("mouseenter", show);
            btn.addEventListener("focus", show);
            btn.addEventListener("click", () => open(b, btn));
            btn.addEventListener("keydown", e => {
                const keys = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: BOOKS.length - 1 };
                if (!(e.key in keys)) return;
                e.preventDefault();
                const next = buttons[(keys[e.key] + BOOKS.length) % BOOKS.length];
                buttons.forEach(x => x.tabIndex = -1); next.tabIndex = 0; next.focus();
            });
            shelf.append(btn);
            return btn;
        });
        shelf.addEventListener("mouseleave", () => { const cur = document.activeElement; if (!buttons.includes(cur)) { now.textContent = "Pick a book"; nowKind.textContent = "Nine languages with learning paths"; buttons.forEach(x => x.classList.remove("is-current")); } });

        // The open book
        const dlg = root.querySelector(".bs-dialog");
        let opener = null;
        function open(b, from) {
            opener = from;
            dlg.querySelector(".bs-cover-mark").textContent = b.mark;
            dlg.querySelector(".bs-dialog-title").textContent = b.name;
            dlg.querySelector(".bs-kind").textContent = b.kind;
            dlg.querySelector(".bs-blurb").textContent = b.blurb;
            const pre = dlg.querySelector(".bs-code code"); pre.textContent = b.code.join("\n");
            const cta = dlg.querySelector(".bs-cta"); cta.href = pathUrl(b.id); cta.firstChild.textContent = `Open the ${b.name} path `;
            dlg.querySelector(".bs-practice").textContent = b.kind === "Coding practice" ? "Lessons, quizzes and coding practice" : "Lessons and a level quiz";
            dlg.className = `bs-dialog bs-${b.tone}`;
            dlg.showModal();
        }
        dlg.addEventListener("close", () => opener?.focus());
        dlg.querySelector(".bs-close").addEventListener("click", () => dlg.close());
        dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });   // click outside the book
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
