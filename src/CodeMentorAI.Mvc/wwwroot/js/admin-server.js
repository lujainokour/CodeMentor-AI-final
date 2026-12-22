/* Administrator pages: access to the SQL-backed /api/admin/* read APIs.
   Active only when the browser has a SERVER administrator session. Without one (static copy of the site) the admin pages keep
   their previous browser-only behaviour. Requests are synchronous so the existing page scripts can stay synchronous. */
(() => {
    "use strict";
    const state = { active: false, csrf: null, user: null };
    function call(method, path, body) {
        const request = new XMLHttpRequest();
        try {
            request.open(method, path, false); request.setRequestHeader("Accept", "application/json");
            if (body !== undefined) request.setRequestHeader("Content-Type", "application/json");
            if (state.csrf) request.setRequestHeader("X-CSRF-Token", state.csrf);
            request.send(body === undefined ? null : JSON.stringify(body));
        } catch { return { status: 0, json: null }; }
        let json = null; try { json = JSON.parse(request.responseText); } catch { /* not JSON */ }
        return { status: request.status, json };
    }
    try {
        const status = call("GET", "/api/auth/status");
        if (status.status === 200 && status.json?.server === true && status.json.user?.role === "admin") { state.active = true; state.csrf = status.json.csrfToken; state.user = status.json.user; }
    } catch { state.active = false; }
    const fail = result => new Error(result.json?.error?.message || (result.status === 0 ? "The server could not be reached." : `The server answered ${result.status}.`));
    const cache = new Map();
    window.cmAdminServer = Object.freeze({
        get active() { return state.active; },
        get user() { return state.user; },
        /** GET /api/admin/<path>; results are cached for this page view unless fresh is true. */
        get(path, fresh = false) {
            if (!state.active) throw new Error("Sign in as an administrator.");
            if (!fresh && cache.has(path)) return cache.get(path);
            const result = call("GET", "/api/admin/" + path);
            if (result.status !== 200) throw fail(result);
            cache.set(path, result.json); return result.json;
        },
        put(path, body) {
            if (!state.active) throw new Error("Sign in as an administrator.");
            const result = call("PUT", "/api/admin/" + path, body);
            if (result.status !== 200) throw fail(result);
            cache.clear(); return result.json;
        },
        /** "Show test accounts" preference (accounts with an @example.test address), kept for this browser tab. */
        get showTest() { try { return sessionStorage.getItem("cm-admin-show-test") === "1"; } catch { return false; } },
        set showTest(value) { try { sessionStorage.setItem("cm-admin-show-test", value ? "1" : "0"); } catch { /* ignore */ } }
    });
})();
