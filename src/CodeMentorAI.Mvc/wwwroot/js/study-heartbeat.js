/* Study time: one beat to /api/study/heartbeat every 30 seconds, only while this tab is visible AND the student used the
   mouse, keyboard, touch or scroll in the last 60 seconds. Several open tabs do not add up: the server ignores beats that
   arrive less than 25 seconds apart. Nothing about the page content is sent, only its path. */
(() => {
    "use strict";
    if (window.cmStudyHeartbeat || location.protocol === "file:") return;
    const BEAT = 30000, IDLE = 60000;
    let lastInput = Date.now(), csrf = null, stopped = false, failures = 0;
    const mark = () => { lastInput = Date.now(); };
    ["pointerdown", "pointermove", "keydown", "scroll", "touchstart", "input"].forEach(type => addEventListener(type, mark, { passive: true, capture: true }));

    async function token() {
        if (csrf) return csrf;
        const response = await fetch("/api/auth/status", { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
        const status = await response.json().catch(() => null);
        if (status?.user?.role !== "student") { stopped = true; return null; }
        return (csrf = status.csrfToken);
    }

    async function beat() {
        if (stopped || document.visibilityState !== "visible" || Date.now() - lastInput > IDLE) return;
        try {
            const t = await token(); if (!t) return;
            const response = await fetch("/api/study/heartbeat", {
                method: "POST", credentials: "same-origin", cache: "no-store", keepalive: true,
                headers: { accept: "application/json", "content-type": "application/json", "x-csrf-token": t },
                body: JSON.stringify({ page: location.pathname })
            });
            if (response.status === 401 || response.status === 403) { csrf = null; if (++failures > 3) stopped = true; return; }
            if (response.ok) { failures = 0; const d = await response.json(); window.dispatchEvent(new CustomEvent("cm-study-time", { detail: d })); }
        } catch { /* offline: try again on the next beat */ }
    }

    window.cmStudyHeartbeat = Object.freeze({ beat });
    setInterval(beat, BEAT);
})();
