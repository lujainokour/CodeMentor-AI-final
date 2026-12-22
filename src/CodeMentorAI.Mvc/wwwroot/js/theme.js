/* Loaded synchronously in <head>, before CSS: select the palette before first paint. */
(() => {
    "use strict";
    // The current design uses the light palette. Preserve any historical choice.
    let current = "light";
    function apply(value) {
        current = "light";
        document.documentElement.dataset.theme = current;
        window.dispatchEvent(new CustomEvent("codementor:themechange", { detail: current }));
    }
    apply("light");
    window.codeMentorTheme = Object.freeze({
        get: () => current,
        set(value) {
            if (value !== "light") return false;
            apply(value);
            return true;
        }
    });
})();

/* Smooth page entry: the workspace content stays invisible until the page scripts have filled it
   (journey bar, lesson text, cards), then fades in once. Without this the browser paints a half-built
   page and everything jumps down a moment later. Only the main area is held; the sidebar paints at once.
   Safety: it always shows after 1.2 s, even if a script fails. */
(() => {
    "use strict";
    const root = document.documentElement;
    if (window.__cmEntry) return;   // theme.js is included twice on some pages
    window.__cmEntry = true;
    root.classList.add("cm-booting");
    const style = document.createElement("style");
    style.textContent = "html.cm-booting main.workspace-main{opacity:0}" +
        "html.cm-entered main.workspace-main{animation:cm-enter .18s ease-out both}" +
        "@keyframes cm-enter{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}" +
        "@media (prefers-reduced-motion:reduce){html.cm-entered main.workspace-main{animation:none}}" +
        // Page-to-page crossfade (cross-document View Transitions; browsers without support just navigate as before).
        // The sidebar, top bar and assistant button keep their place, so only the page content changes.
        "@view-transition{navigation:auto}" +
        "::view-transition-old(root),::view-transition-new(root){animation-duration:.2s;animation-timing-function:ease}" +
        ".workspace-sidebar{view-transition-name:cm-sidebar}.workspace-topbar{view-transition-name:cm-topbar}#cm-assistant-launcher{view-transition-name:cm-ask}" +
        "::view-transition-group(cm-sidebar),::view-transition-group(cm-topbar),::view-transition-group(cm-ask){animation-duration:0s}" +
        "@media (prefers-reduced-motion:reduce){@view-transition{navigation:none}}";
    document.head.append(style);
    let shown = false, holds = 0, loaded = false;
    const show = () => { if (shown) return; shown = true; root.classList.add("cm-entered"); root.classList.remove("cm-booting"); };
    const maybeShow = () => { if (loaded && holds === 0) requestAnimationFrame(() => requestAnimationFrame(() => { if (holds === 0) show(); })); };
    // A page script whose first content comes from the server can hold the entry until it has drawn it:
    // const release = window.cmPageEntry.hold(); ... release();   (the 1.2 s safety still applies)
    window.cmPageEntry = Object.freeze({ hold() { if (shown) return () => {}; holds++; let done = false; return () => { if (done) return; done = true; holds--; maybeShow(); }; } });
    document.addEventListener("DOMContentLoaded", () => { loaded = true; maybeShow(); }, { once: true });
    window.addEventListener("pageshow", event => { if (event.persisted) show(); });
    setTimeout(show, 1200);
})();
