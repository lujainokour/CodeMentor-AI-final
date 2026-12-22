/* Live AI Mentor connector (opt-in). Talks to the CodeMentor AI server (`npm start`) at /api/assistant/*.
   - Works only with a real server session; in static/demo mode (no /api, or not signed in) it stays
     disabled and the Mentor keeps its prepared replies exactly as before.
   - Never holds a provider key: the server calls the model. The page only sends the typed question and an
     explicit consent flag, with the session cookie and CSRF token. */
(() => {
    "use strict";
    const root = new URL("../", document.currentScript.src);
    const apiUrl = path => new URL("api/" + path, root).href;
    const consentKey = "codementor-mentor-live-consent";
    let csrf = null, conversationId = null, available = false, user = null, reason = "static", tools = [], provider = "external";

    const json = async response => {
        if (!(response.headers.get("content-type") || "").includes("json")) return null;
        try { return await response.json(); } catch { return null; }
    };

    // reason: "static" (no CodeMentor server), "signed_out", "not_configured", "unreachable" or "available".
    async function detect() {
        if (location.protocol === "file:") { reason = "static"; return false; }
        try {
            const init = { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } };
            const auth = await fetch(apiUrl("auth/status"), init);
            const body = auth.ok ? await json(auth) : null;
            if (!body || body.server !== true) { reason = "static"; return false; }
            if (!body.user || !body.csrfToken) { reason = "signed_out"; return false; }
            csrf = body.csrfToken;
            user = { id: body.user.id, role: body.user.role, name: body.user.name };
            const status = await fetch(apiUrl("assistant/status"), init);
            const data = status.ok ? await json(status) : null;
            tools = Array.isArray(data?.tools) ? data.tools : [];
            provider = data?.provider === "local" ? "local" : "external";   // "local": the CodeMentor model answers on the server, nothing is shared
            if (data?.available === true) { reason = "available"; return true; }
            reason = status.ok ? "not_configured" : "unreachable";
            return false;
        } catch { reason = "unreachable"; return false; }
    }

    let ready = detect().then(value => { available = value; mount(); return value; });
    // A failed first check (server restarting, slow start) must not stick for the whole page: check again when asked.
    let settled = false; ready.then(() => { settled = true; });
    const info = () => {
        if (settled && !available) { settled = false; ready = detect().then(value => { available = value; settled = true; return value; }); }
        return ready.then(() => ({ available, reason, user, tools, provider }));
    };
    const consent = Object.freeze({
        get: () => { try { return window.sessionStorage.getItem(consentKey) === "1"; } catch { return false; } },
        set: value => { try { window.sessionStorage.setItem(consentKey, value ? "1" : "0"); } catch { /* ignore */ } }
    });

    function mount() {
        if (!available) return;
        const form = document.getElementById("chat-form");
        const actions = form?.querySelector(".chat-form-actions");
        if (!form || !actions || document.getElementById("live-consent")) return;
        const label = document.createElement("label");
        label.className = "mentor-live-consent";
        const box = document.createElement("input");
        box.type = "checkbox"; box.id = "live-consent";
        box.checked = consent.get();
        box.addEventListener("change", () => consent.set(box.checked));
        label.append(box, " Use live AI replies. My messages are sent to the AI provider through the CodeMentor server.");
        actions.before(label);
        const notice = document.querySelector(".mentor-demo-notice");
        if (notice) notice.textContent = "Live AI available · Turn on live AI replies below, otherwise prepared responses are used";
    }

    const wantsLive = () => available && (document.getElementById("live-consent")?.checked ?? consent.get()) === true;

    // The server keeps conversations in memory only. After a server restart the old id is gone: start a fresh
    // conversation once, transparently, instead of showing an error.
    async function ask(question, { lang, page, image } = {}) {
        const hadConversation = Boolean(conversationId);
        try { return await send(question, lang, page, image); }
        catch (error) {
            if (hadConversation && error.code === "conversation_expired") { conversationId = null; return send(question, lang, page, image); }
            throw error;
        }
    }

    // What the student is looking at right now: page kind, lesson/task id, heading, visible lesson text, their own code and the
    // last error. Solutions, answer keys and hidden elements are never read. The server clips every field again.
    function pageContext() {
        const text = node => (node?.value ?? node?.innerText ?? node?.textContent ?? "").trim();
        const visible = node => !!node && node.offsetParent !== null && !node.closest("[hidden], .cm-assistant-panel, #task-solution-code, [data-solution]");
        const path = location.pathname, params = new URLSearchParams(location.search), file = path.split("/").pop() || "index.html";
        const kind = /lesson\.html|module\.html/.test(file) ? "lesson" : /workspace\.html/.test(file) ? (params.get("task") ? "task" : "editor")
            : /level-assessment|placement-question|placement-review/.test(file) ? "assessment" : /progress\.html/.test(file) ? "progress" : /study-plan\.html/.test(file) ? "plan" : "page";
        let language = null; try { language = window.cmStorage?.activeLanguage?.() || null; } catch { /* no active language */ }
        const main = document.querySelector("main") || document.body;
        const clone = main.cloneNode(true);
        clone.querySelectorAll("script, style, noscript, textarea, input, select, button, nav, [hidden], [aria-hidden=true], #task-solution-code, [data-solution], .cm-assistant-panel").forEach(n => n.remove());
        const excerpt = (clone.innerText || clone.textContent || "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 2500);
        const code = ["code-editor", "topic-exercise-code"].map(id => document.getElementById(id)).find(n => visible(n) && text(n));
        const output = ["program-output", "topic-exercise-output", "attempt-result", "lesson-output"].map(id => document.getElementById(id)).filter(visible).map(text).find(t => /error|traceback|exception|line \d+/i.test(t));
        return {
            path, title: document.title.replace(/\s*\|\s*CodeMentor AI$/, ""), language, kind,
            item: params.get("lesson") || params.get("task") || params.get("level") || null,
            heading: text(main.querySelector("h1")) || null, excerpt: excerpt || null,
            code: code ? text(code).slice(0, 4000) : null, error: output ? output.slice(0, 1200) : null
        };
    }

    async function send(question, lang, page, image) {
        let response;
        try { response = await fetch(apiUrl("assistant/chat"), {
            method: "POST", credentials: "same-origin", cache: "no-store",
            headers: { accept: "application/json", "content-type": "application/json", "x-csrf-token": csrf },
            body: JSON.stringify({
                question, consent: true, conversationId: conversationId || undefined,
                lang: lang === "ar" || /[؀-ۿ]/.test(question) ? "ar" : "en",
                page: page || undefined, image: image ? { mimeType: image.mimeType, data: image.data } : undefined
            })
        }); } catch { throw new Error("Can't reach the CodeMentor server. Check that it is running and try again."); }
        const data = await json(response);
        if (!response.ok) {
            if (response.status === 401) throw new Error("Your session has ended. Sign in again to use the AI Assistant.");
            throw Object.assign(new Error(data?.error?.message || "The AI Mentor could not answer. Try again."), { code: data?.error?.code });
        }
        if (typeof data?.text !== "string") throw new Error("The AI Mentor returned an unreadable reply.");
        conversationId = data.conversationId || conversationId;
        const sources = Array.isArray(data.sources) ? data.sources.filter(item => typeof item?.title === "string" && (/^https:\/\//.test(item.url || "") || /^pages\/[a-z0-9/_.-]+(\?[a-z0-9=&%_.-]*)?$/i.test(item.url || ""))) : [];   // https sources, or CodeMentor lesson pages
        const imageText = typeof data.imageText === "string" ? data.imageText.slice(0, 1600) : null;   // text read from an attached screenshot (server OCR)
        return { text: data.text, sources, imageText };
    }

    // Role tools (practice, CV, drafts, insights). The server decides what this account may run.
    async function tool(payload) {
        let response;
        try {
            response = await fetch(apiUrl("assistant/tool"), { method: "POST", credentials: "same-origin", cache: "no-store", headers: { accept: "application/json", "content-type": "application/json", "x-csrf-token": csrf }, body: JSON.stringify(payload) });
        } catch { throw new Error("Can't reach the CodeMentor server. Check that it is running and try again."); }
        const data = await json(response);
        if (!response.ok) throw new Error(response.status === 401 ? "Your session has ended. Sign in again." : data?.error?.message || "The tool could not run. Try again.");
        return data;
    }

    window.mentorLive = Object.freeze({ ready, wantsLive, ask, tool, pageContext, reset: () => { conversationId = null; }, info, consent,
        conversation: Object.freeze({ get: () => conversationId, set: value => { conversationId = typeof value === "string" ? value : null; } }) });
})();
