/* Persist the demo profile and its learning records; no passwords are stored. */
(() => {
    "use strict";
    const sessionKey = "codementor-demo-session";
    const profileKey = "codementor-profile-v1";
    function profile() {
        const saved = localStorage.getItem(profileKey);
        if (saved !== null) {
            let account;
            try { account = JSON.parse(saved); } catch { /* Return malformed data unchanged for the caller to report. */ }
            if (account?.role === "student") window.platformStore?.assertAccess(account.email);
            sessionStorage.removeItem(sessionKey);
            return saved;
        }
        const legacy = sessionStorage.getItem(sessionKey);
        if (legacy !== null) {
            let account;
            try { account = JSON.parse(legacy); } catch { /* Preserve unreadable legacy values. */ }
            if (account?.role === "student") window.platformStore?.assertAccess(account.email);
            localStorage.setItem(profileKey, legacy);
            sessionStorage.removeItem(sessionKey);
        }
        return legacy;
    }
    const persistent = key => ["codementor-demo-language", "codementor-demo-language-notifications", "codementor-demo-learning", "codementor-demo-onboarding", "codementor-demo-onboarding-draft", "codementor-demo-placement", "codementor-demo-placement-choice", "codementor-demo-placement-recommendation", "codementor-demo-subscription", "codementor-demo-virtual-internship"].includes(key) || key.startsWith("codementor-demo-code-");
    const languageScoped = key => ["codementor-demo-learning", "codementor-demo-placement", "codementor-demo-placement-choice", "codementor-demo-placement-recommendation"].includes(key) || key.startsWith("codementor-demo-code-");
    const shared = key => ["codementor-demo-peer-bookings", "codementor-demo-service-requests", "codementor-demo-service-drafts"].includes(key);
    function sharedRecords(key) {
        const saved = localStorage.getItem(key), legacy = sessionStorage.getItem(key);
        if (legacy === null) return saved;
        const parse = raw => {
            const value = JSON.parse(raw);
            if (value?.version !== 1 || !Array.isArray(value.records)) throw new Error("Existing service records could not be migrated. They were kept.");
            return value;
        };
        const incoming = parse(legacy), existing = saved === null ? { version: 1, records: [] } : parse(saved);
        const records = [...existing.records];
        for (const record of incoming.records) {
            const prior = records.find(item => item.id === record.id);
            if (!prior) records.push(record);
        }
        const merged = JSON.stringify({ ...existing, records });
        localStorage.setItem(key, merged);
        sessionStorage.removeItem(key);
        return merged;
    }
    function owner() {
        const raw = profile();
        if (!raw) return "guest";
        const account = JSON.parse(raw);
        if (typeof account.email !== "string" || !account.email.trim()) throw new Error("Learning account unavailable");
        return account.email.trim().toLowerCase();
    }
    function ownerKey(key) { return `codementor-learning-v1:${encodeURIComponent(owner())}:${key}`; }
    function activeLanguage() {
        const selected = localStorage.getItem(ownerKey("codementor-demo-language"));
        if (selected !== null) {
            const id = JSON.parse(selected);
            if (typeof id !== "string" || !/^[a-z][a-z0-9-]*$/.test(id)) throw new Error("Saved language selection is invalid. Existing data was kept.");
            return id;
        }
        const legacyOwner = sessionStorage.getItem("codementor-legacy-learning-owner");
        const legacy = legacyOwner === null || legacyOwner === owner() ? sessionStorage.getItem("codementor-demo-onboarding") : null;
        const raw = localStorage.getItem(ownerKey("codementor-demo-onboarding")) || legacy;
        if (legacy !== null && legacyOwner === null) sessionStorage.setItem("codementor-legacy-learning-owner", owner());
        if (raw) { const preferences = JSON.parse(raw); if (typeof preferences?.language === "string") return preferences.language; }
        return "python";
    }
    // The original Python key is retained byte for byte. New languages get their own namespace.
    function storageKey(key) {
        const language = languageScoped(key) ? activeLanguage() : "python";
        return ownerKey(language === "python" ? key : `${language}:${key}`);
    }
    // ---- Server persistence (ASP.NET Core MVC build) ----
    // Only active when the browser's student profile matches the signed-in SERVER student session. Everything else keeps working
    // exactly as before from localStorage. localStorage stays the working copy; the server copy is the durable one.
    //   page load : server records are merged into localStorage before any page script reads them (a local copy that differs is
    //               first saved under codementor-sync-backup:*; a local record the server does not have is uploaded, never dropped)
    //   every save: the record is also PUT to /api/student/records/<key>; removing a record DELETEs it
    // The server validates every record (known ids, scores 0..100, a revision that never goes backwards). A refused record is
    // kept locally and reported through window.cmServerSync.rejected().
    const sync = (() => {
        const state = { active: false, status: "off", csrf: null, prefix: null, rejected: {} };
        const names = "language|language-notifications|onboarding|onboarding-draft|placement|placement-choice|placement-recommendation|learning|subscription|virtual-internship|code-[a-z0-9-]{1,80}";
        const allowed = new RegExp("^(?:[a-z][a-z0-9-]*:)?codementor-demo-(?:" + names + ")$");
        function call(method, path, body) {
            const request = new XMLHttpRequest();
            try {
                request.open(method, path, false);
                request.setRequestHeader("Accept", "application/json");
                if (body !== undefined) request.setRequestHeader("Content-Type", "application/json");
                if (state.csrf) request.setRequestHeader("X-CSRF-Token", state.csrf);
                request.send(body === undefined ? null : JSON.stringify(body));
            } catch { return { status: 0, json: null }; }
            let json = null; try { json = JSON.parse(request.responseText); } catch { /* not JSON */ }
            return { status: request.status, json };
        }
        const serviceKeys = { draft: "codementor-demo-service-drafts", request: "codementor-demo-service-requests", booking: "codementor-demo-peer-bookings" };
        const route = key => "/api/student/records/" + encodeURIComponent(key);
        const revisionOf = raw => { try { const value = JSON.parse(raw); return Number.isInteger(value?.revision) ? value.revision : 0; } catch { return 0; } };
        function put(key, value) {
            const result = call("PUT", route(key), { value });
            if (result.status === 200) { delete state.rejected[key]; return true; }
            state.rejected[key] = result.json?.error?.message || ("HTTP " + result.status);
            state.status = result.status === 409 ? "conflict" : result.status === 0 ? "offline" : "rejected";
            if (result.status === 409) window.dispatchEvent(new CustomEvent("server-sync-conflict", { detail: { key } }));
            return false;
        }
        function start() {
            let account;
            try { const raw = localStorage.getItem(profileKey); account = raw ? JSON.parse(raw) : null; } catch { return; }
            if (account?.role !== "student" || typeof account.email !== "string") return;
            const status = call("GET", "/api/auth/status");
            if (status.status !== 200 || status.json?.server !== true || status.json.user?.role !== "student") return;
            if (status.json.user.email !== account.email.trim().toLowerCase()) { state.status = "identity-mismatch"; return; }
            state.csrf = status.json.csrfToken; state.prefix = `codementor-learning-v1:${encodeURIComponent(status.json.user.email)}:`;
            const listed = call("GET", "/api/student/records");
            if (listed.status !== 200) { state.status = "offline"; return; }
            const remote = listed.json.records || {};
            state.active = true; state.status = "synced";
            for (const [key, record] of Object.entries(remote)) {
                if (!allowed.test(key)) continue;
                const full = state.prefix + key, local = localStorage.getItem(full);
                if (local === record.value) continue;
                // learning records carry their own revision: a newer local record is uploaded instead of being replaced
                if (local !== null && key.endsWith("codementor-demo-learning") && revisionOf(local) > revisionOf(record.value)) { put(key, local); continue; }
                if (local !== null) { const backup = "codementor-sync-backup:" + full; if (localStorage.getItem(backup) === null) localStorage.setItem(backup, local); }
                localStorage.setItem(full, record.value);
            }
            // student service stores (shared keys): the server returns what this student may see; their own local-only records are uploaded first
            for (const [type, sharedKey] of Object.entries(window.cmRelease?.preview === false ? {} : serviceKeys)) {   // service stores belong to the closed preview areas
                const server = call("GET", "/api/services/" + type); if (server.status !== 200) continue;
                let local = null; try { local = JSON.parse(localStorage.getItem(sharedKey) || "null"); } catch { /* unreadable: kept */ }
                const have = new Set(JSON.parse(server.json.value).records.map(x => x.id));
                const mine = (local?.records || []).filter(x => x && typeof x.owner === "string" && x.owner.trim().toLowerCase() === status.json.user.email && !have.has(x.id));
                let text = server.json.value;
                if (mine.length) { const merged = JSON.parse(text); merged.records.push(...mine); const up = call("PUT", "/api/services/" + type, { value: JSON.stringify(merged) }); if (up.status === 200) text = up.json.value; else state.rejected[sharedKey] = up.json?.error?.message || ("HTTP " + up.status); }
                if (local !== null && JSON.stringify(local) !== text) { const backup = "codementor-sync-backup:" + sharedKey; if (localStorage.getItem(backup) === null) localStorage.setItem(backup, JSON.stringify(local)); }
                localStorage.setItem(sharedKey, text);
            }
            for (let index = 0; index < localStorage.length; index++) {
                const full = localStorage.key(index);
                if (!full || !full.startsWith(state.prefix)) continue;
                const key = full.slice(state.prefix.length);
                if (allowed.test(key) && !Object.hasOwn(remote, key)) put(key, localStorage.getItem(full));
            }
        }
        try { start(); } catch { state.active = false; state.status = "error"; }
        return {
            // a shared service store is pushed BEFORE it is saved locally; a refusal throws the server's message and nothing is saved
            shared(sharedKey, text) {
                if (!state.active) return text;
                const type = Object.keys(serviceKeys).find(t => serviceKeys[t] === sharedKey); if (!type) return text;
                const result = call("PUT", "/api/services/" + type, { value: text });
                if (result.status === 200) return result.json.value;
                throw new Error(result.json?.error?.message || (result.status === 0 ? "The server could not be reached. Nothing was saved." : "The server refused this change. Nothing was saved."));
            },
            saved(full) { if (state.active && full.startsWith(state.prefix)) { const key = full.slice(state.prefix.length); if (allowed.test(key)) put(key, localStorage.getItem(full)); } },
            removed(full) { if (state.active && full.startsWith(state.prefix)) { const key = full.slice(state.prefix.length); if (allowed.test(key)) call("DELETE", route(key)); } },
            api: Object.freeze({ active: () => state.active, status: () => state.status, rejected: () => ({ ...state.rejected }) })
        };
    })();
    window.cmServerSync = sync.api;
    let pageLanguage;
    try { pageLanguage = activeLanguage(); } catch { /* Existing readers report unreadable preferences. */ }
    window.cmStorage = Object.freeze({
        activeLanguage,
        captureOwner: owner,
        assertOwner(expectedOwner) {
            if (owner() !== expectedOwner) throw new Error("Your account changed. Reload this page before saving. Existing records were kept.");
        },
        getItem(key) {
            if (key === sessionKey) return profile();
            if (shared(key)) return sharedRecords(key);
            if (!persistent(key)) return sessionStorage.getItem(key);
            const saved = localStorage.getItem(storageKey(key));
            if (saved !== null) return saved;
            if (languageScoped(key) && activeLanguage() !== "python") return null;
            // Import existing tab data only for the first owner of this legacy tab.
            const currentOwner = owner(), marker = "codementor-legacy-learning-owner";
            const previousOwner = sessionStorage.getItem(marker);
            if (previousOwner === null) sessionStorage.setItem(marker, currentOwner);
            if (previousOwner !== null && previousOwner !== currentOwner) return null;
            const legacy = sessionStorage.getItem(key);
            if (legacy !== null) localStorage.setItem(storageKey(key), legacy);
            return legacy;
        },
        setItem(key, value) {
            if (key === sessionKey) {
                let account;
                try { account = JSON.parse(String(value)); } catch { /* Preserve the storage facade's raw-value contract. */ }
                if (account?.role === "student" && account.isDemo === true && account.name?.trim() && account.email?.trim()) {
                    window.platformStore?.assertAccess(account.email);
                    window.platformStore?.registerStudent(account);
                }
                localStorage.setItem(profileKey, String(value));
                sessionStorage.removeItem(sessionKey);
                window.dispatchEvent(new CustomEvent("student-account-changed"));
                return;
            }
            if (shared(key)) {
                localStorage.setItem(key, sync.shared(key, String(value)));
                sessionStorage.removeItem(key);
                window.dispatchEvent(new CustomEvent("service-store-changed", { detail: { key } }));
                return;
            }
            if (!persistent(key)) return sessionStorage.setItem(key, value);
            if (languageScoped(key) && pageLanguage !== activeLanguage()) throw new Error("Your learning language changed. Reload before saving. Existing progress was kept.");
            localStorage.setItem(storageKey(key), String(value));
            sync.saved(storageKey(key));
            window.dispatchEvent(new CustomEvent("learning-progress-changed", { detail: { key } }));
        },
        removeItem(key) {
            if (key === sessionKey) {
                sessionStorage.removeItem(sessionKey);
                localStorage.removeItem(profileKey);
                window.dispatchEvent(new CustomEvent("student-account-changed"));
                return;
            }
            if (shared(key)) { localStorage.removeItem(key); sessionStorage.removeItem(key); return; }
            if (!persistent(key)) return sessionStorage.removeItem(key);
            if (languageScoped(key) && pageLanguage !== activeLanguage()) throw new Error("Your learning language changed. Reload before changing progress.");
            localStorage.removeItem(storageKey(key));
            sync.removed(storageKey(key));
            if ((!languageScoped(key) || activeLanguage() === "python") && sessionStorage.getItem("codementor-legacy-learning-owner") === owner()) sessionStorage.removeItem(key);
        }
    });
})();
