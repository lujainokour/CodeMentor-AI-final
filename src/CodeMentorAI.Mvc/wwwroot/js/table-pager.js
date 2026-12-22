/* Table pager (2026-12-08): every data table on the site shows 5 rows per page with
   Prev / page numbers / Next under it. UI only: rows stay in the DOM, the page's own
   search, filters, sorting and buttons keep working (rows they hide are skipped, and the
   pager follows any re-render). Opt out with <table data-no-pager> or class "cm-raw".
   Tables built by compact-list.js have their own pager and are skipped here. */
(() => {
    "use strict";
    const SIZE = 5;
    const OFF = "data-tp-off";
    const tables = new Map();   // table -> state

    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

    // Keep the pager exactly where it was on screen when the page changes (no jump to top/bottom).
    function scrollerOf(node) {
        for (let e = node.parentElement; e && e !== document.body; e = e.parentElement) {
            const o = getComputedStyle(e).overflowY;
            if ((o === "auto" || o === "scroll") && e.scrollHeight > e.clientHeight) return e;
        }
        return null;
    }
    function keepPosition(anchor, change) {
        const before = anchor.getBoundingClientRect().top;
        const label = document.activeElement && anchor.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null;
        // a shorter last page would pull the pager (and the rest of the page) up: keep the space the
        // tallest page used, as a gap above the pager, so nothing under the table moves
        const list = anchor.previousElementSibling;
        if (anchor.dataset.kpBase == null) anchor.dataset.kpBase = getComputedStyle(anchor).marginTop;
        const tallest = Math.max(+(anchor.dataset.kpMax || 0), list ? list.getBoundingClientRect().height : 0);
        change();
        anchor.dataset.kpMax = tallest;
        const lost = list ? Math.max(0, tallest - list.getBoundingClientRect().height) : 0;
        anchor.style.setProperty("margin-top", lost ? `calc(${anchor.dataset.kpBase} + ${lost}px)` : anchor.dataset.kpBase, "important");
        const diff = anchor.getBoundingClientRect().top - before;
        if (diff) { const sc = scrollerOf(anchor); if (sc) sc.scrollTop += diff; else window.scrollBy({ top: diff, left: 0, behavior: "instant" }); }
        if (label) { const again = anchor.querySelector(`[aria-label="${label}"]:not(:disabled)`) || anchor.querySelector(".is-current"); again?.focus({ preventScroll: true }); }
    }
    window.cmKeepPosition = keepPosition;

    function eligible(table) {
        return table.tBodies.length > 0 && !table.matches(".cm-raw, .cl-table, [data-no-pager]") && !table.closest(".cl-host, [data-no-pager]");
    }

    // the element the pager goes after: the table, or a scroll wrapper that only holds the table
    function anchorOf(table) {
        let a = table;
        while (a.parentElement && a.parentElement.children.length === 1 && a.parentElement !== document.body
            && !a.parentElement.matches("section, article, main, form, dialog, details, td")) a = a.parentElement;
        return a;
    }

    function rowsOf(table) { return [...table.tBodies].flatMap(b => [...b.rows]); }

    function render(table, st) {
        const rows = rowsOf(table);
        rows.forEach(r => r.removeAttribute(OFF));                        // measure without our own hiding
        const shown = table.getClientRects().length > 0;                  // a table in a closed tab: trust attributes only
        const visible = rows.filter(r => !r.hidden && r.style.display !== "none" && (!shown || getComputedStyle(r).display !== "none"));
        if (visible.length !== st.lastCount) { st.page = 0; st.lastCount = visible.length; st.nav.style.removeProperty("margin-top"); delete st.nav.dataset.kpMax; }
        const pages = Math.max(1, Math.ceil(visible.length / SIZE));
        st.page = Math.min(st.page, pages - 1);
        const from = st.page * SIZE, to = from + SIZE;
        visible.forEach((r, i) => { if (i < from || i >= to) r.setAttribute(OFF, ""); });

        const nav = st.nav;
        nav.replaceChildren();
        if (pages <= 1) { nav.hidden = true; return; }
        nav.hidden = false;
        const count = el("p", "tp-count", `Showing ${from + 1}–${Math.min(to, visible.length)} of ${visible.length}`);
        count.setAttribute("role", "status");
        const btns = el("div", "tp-buttons");
        const btn = (label, page, aria, current) => {
            const b = el("button", "tp-page" + (current ? " is-current" : ""), label);
            b.type = "button";
            b.disabled = page < 0 || page >= pages;
            if (aria) b.setAttribute("aria-label", aria);
            if (current) b.setAttribute("aria-current", "page");
            b.addEventListener("click", () => keepPosition(st.nav, () => { st.page = page; render(table, st); }));
            btns.append(b);
        };
        btn("‹ Prev", st.page - 1, "Previous page");
        // page numbers: all when few, otherwise first, last and the ones around the current page
        const show = new Set([0, pages - 1, st.page - 1, st.page, st.page + 1]);
        let gap = false;
        for (let i = 0; i < pages; i++) {
            if (pages <= 7 || show.has(i)) { btn(String(i + 1), i, `Page ${i + 1}`, i === st.page); gap = false; }
            else if (!gap) { btns.append(el("span", "tp-gap", "…")); gap = true; }
        }
        btn("Next ›", st.page + 1, "Next page");
        nav.append(count, btns);
    }

    function attach(table) {
        const nav = el("nav", "tp-pager");
        nav.setAttribute("aria-label", "Table pages");
        nav.hidden = true;
        anchorOf(table).after(nav);
        const st = { page: 0, lastCount: -1, nav, timer: 0 };
        st.observer = new MutationObserver(muts => {
            if (muts.every(m => m.type === "attributes" && m.attributeName === OFF)) return;
            clearTimeout(st.timer); st.timer = setTimeout(() => render(table, st), 40);
        });
        st.observer.observe(table, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "style", "class"] });
        tables.set(table, st);
        render(table, st);
    }

    function scan() {
        for (const [table, st] of tables) {                                 // tables that were removed
            if (!table.isConnected) { st.observer.disconnect(); st.nav.remove(); tables.delete(table); }
        }
        document.querySelectorAll("table").forEach(t => { if (!tables.has(t) && eligible(t)) attach(t); });
    }

    let timer = 0;
    function start() {
        scan();
        new MutationObserver(muts => {
            if (muts.every(m => [...m.addedNodes, ...m.removedNodes].every(n => n.nodeType !== 1 || (n.closest && n.closest(".tp-pager")) || n.classList?.contains("tp-pager")))) return;
            clearTimeout(timer); timer = setTimeout(scan, 80);
        }).observe(document.body, { childList: true, subtree: true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
