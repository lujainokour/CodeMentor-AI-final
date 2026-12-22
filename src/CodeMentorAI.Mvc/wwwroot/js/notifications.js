/* Notifications bell for the student, company and admin workspaces. Injected once by js/workspace-shell.js.
   Items come from /api/notifications (built from bookings, applications, messages, payments and AI insights).
   Which items were read is remembered in this browser per account (no extra table). Polls every 60 s while the tab is visible. */
(() => {
    "use strict";
    if (window.cmNotifications || location.protocol === "file:") return;
    window.cmNotifications = true;

    const POLL_MS = 60_000, KEEP = 300;
    const root = new URL("../", document.currentScript?.src || location.href);   // js/ -> site root
    const appRoot = root;
    let items = [], readKey = null, timer = null, open = false;
    const els = {};

    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
    const readSet = () => { try { return new Set(JSON.parse(localStorage.getItem(readKey) || "[]")); } catch { return new Set(); } };
    const saveRead = set => { try { localStorage.setItem(readKey, JSON.stringify([...set].slice(-KEEP))); } catch { /* storage full or blocked */ } };
    const ago = iso => {
        const s = Math.max(0, (Date.now() - new Date(iso + (iso.endsWith("Z") ? "" : "Z")).getTime()) / 1000);
        if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
        const d = Math.floor(s / 86400); return d === 1 ? "yesterday" : `${d} days ago`;
    };
    const ICON = { booking: "📅", application: "📄", message: "💬", payment: "💳", project: "📦", insight: "🧠" };

    function bellSvg() {
        const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1.9"); svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
        for (const d of ["M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9", "M10.3 21a1.94 1.94 0 0 0 3.4 0"]) { const p = document.createElementNS(ns, "path"); p.setAttribute("d", d); svg.append(p); }
        return svg;
    }

    function build(topbar) {
        const wrap = el("div", "cm-notif");
        els.button = el("button", "cm-notif-button"); els.button.type = "button";
        els.button.setAttribute("aria-haspopup", "true"); els.button.setAttribute("aria-expanded", "false"); els.button.setAttribute("aria-controls", "cm-notif-panel");
        els.badge = el("span", "cm-notif-badge"); els.badge.hidden = true; els.badge.setAttribute("aria-hidden", "true");
        els.button.append(bellSvg(), els.badge);
        els.panel = el("section", "cm-notif-panel"); els.panel.id = "cm-notif-panel"; els.panel.hidden = true; els.panel.setAttribute("aria-label", "Notifications");
        const head = el("div", "cm-notif-head"); head.append(el("h2", "", "Notifications"));
        els.markAll = el("button", "cm-notif-markall", "Mark all read"); els.markAll.type = "button";
        head.append(els.markAll);
        els.list = el("ul", "cm-notif-list");
        els.live = el("p", "cm-notif-live"); els.live.setAttribute("role", "status"); els.live.setAttribute("aria-live", "polite");
        els.panel.append(head, els.list);
        wrap.append(els.button, els.panel, els.live);
        const anchor = topbar.querySelector(".admin-topbar-divider, .account-pill, .admin-account-pill");
        const before = anchor && [...topbar.children].find(child => child === anchor || child.contains(anchor));   // the admin pill sits inside its menu wrapper
        if (before) topbar.insertBefore(wrap, before); else topbar.append(wrap);

        els.button.addEventListener("click", () => toggle(!open));
        els.markAll.addEventListener("click", () => { const set = readSet(); items.forEach(i => set.add(i.id)); saveRead(set); render(); });
        document.addEventListener("click", e => { if (open && !wrap.contains(e.target)) toggle(false); });
        document.addEventListener("keydown", e => { if (open && e.key === "Escape") { toggle(false); els.button.focus(); } });
    }

    function toggle(value) {
        open = value; els.panel.hidden = !open; els.button.setAttribute("aria-expanded", String(open));
        if (open) { refresh(); els.panel.querySelector("a, button")?.focus({ preventScroll: true }); }
    }

    function render() {
        const read = readSet(); const unread = items.filter(i => !read.has(i.id)).length;
        els.badge.hidden = unread === 0; els.badge.textContent = unread > 9 ? "9+" : String(unread);
        els.button.setAttribute("aria-label", unread ? `Notifications, ${unread} unread` : "Notifications");
        els.markAll.disabled = unread === 0;
        els.list.replaceChildren();
        if (!items.length) { const li = el("li", "cm-notif-empty", "You're all caught up. New updates about your bookings, applications, messages and payments appear here."); els.list.append(li); return; }
        for (const item of items) {
            const li = el("li", read.has(item.id) ? "is-read" : "is-unread");
            const link = el("a", "cm-notif-item"); link.href = new URL(item.url, root).href;
            const icon = el("span", "cm-notif-icon", ICON[item.kind] || "🔔"); icon.setAttribute("aria-hidden", "true");
            const body = el("span", "cm-notif-body");
            body.append(el("strong", "", item.title), el("span", "cm-notif-text", item.text), el("small", "", ago(item.at)));
            link.append(icon, body);
            if (!read.has(item.id)) { const dot = el("span", "cm-notif-dot"); dot.setAttribute("aria-label", "unread"); link.append(dot); }
            link.addEventListener("click", () => { const set = readSet(); set.add(item.id); saveRead(set); });
            li.append(link); els.list.append(li);
        }
    }

    async function refresh() {
        try {
            const r = await fetch(new URL("api/notifications", root), { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
            if (r.status === 401 || r.status === 403) { stop(); return; }
            if (!r.ok) return;
            const before = new Set(items.map(i => i.id));
            items = (await r.json()).items || [];
            const fresh = items.filter(i => !before.has(i.id) && !readSet().has(i.id));
            if (before.size && fresh.length) els.live.textContent = `${fresh.length} new notification${fresh.length === 1 ? "" : "s"}: ${fresh[0].title}`;
            render();
        } catch { /* offline: keep the last list */ }
    }
    function stop() { clearInterval(timer); timer = null; }
    function start() { if (!timer) timer = setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS); }

    function loadStyles() {
        if (document.querySelector("link[data-cm-notif]")) return;
        const link = document.createElement("link"); link.rel = "stylesheet"; link.href = new URL("css/notifications.css?v=20261206n", appRoot).href; link.dataset.cmNotif = "";
        document.head.append(link);
    }

    async function init() {
        let status;
        try { status = await (await fetch(new URL("api/auth/status", root), { credentials: "same-origin", cache: "no-store" })).json(); } catch { return; }
        const user = status?.user; if (!user?.email) return;
        readKey = "codementor-notifications-read:" + user.email.toLowerCase();
        let tries = 0;
        const wait = () => {
            const topbar = document.querySelector(".workspace-topbar");
            if (topbar && topbar.children.length) { loadStyles(); build(topbar); refresh(); start(); document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); }); }
            else if (tries++ < 40) setTimeout(wait, 100);
        };
        wait();
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
