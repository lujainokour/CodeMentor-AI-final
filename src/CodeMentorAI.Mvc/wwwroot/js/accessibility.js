/* Account-owned interaction preferences. Learning records and language selection are never written here. */
(() => {
    "use strict";
    if (window.cmAccessibility) return;
    const defaults = Object.freeze({ learningMode: "standard", interactionLanguage: "en", narrationEnabled: false, speechRate: 1, symbolVerbosity: "detailed", revision: 0 });
    const messages = {
        en: { title: "Learning & accessibility", intro: "Choose how you interact with CodeMentor AI. Your progress, account, projects and achievements stay together.", mode: "Learning mode", standard: "Standard Learning Mode", accessible: "Accessible AI Learning Mode", language: "Interaction language", symbols: "Programming symbol detail", detailed: "Detailed", brief: "Brief", save: "Save preferences", close: "Close", reload: "Reload saved preferences", saved: "Preferences saved. Your learning progress has not changed.", failed: "Preferences could not be loaded or saved. Try again.", account: "Your account changed. Reload this page before continuing.", conflict: "Preferences changed in another tab. Reload saved preferences before saving again.", draft: "Save your code draft before changing preferences.", loading: "Loading saved preferences…", live: "Live voice conversation (Accessible mode): listen continuously, transcribe my voice on the CodeMentor server without saving it, and answer by voice", note: "Use the keyboard or a screen reader in either mode. Your interaction language applies to these controls and code-navigation guidance. Code stays left to right." },
        ar: { title: "التعلّم وإمكانية الوصول", intro: "اختر طريقة تفاعلك مع CodeMentor AI. يبقى تقدّمك وحسابك ومشاريعك وإنجازاتك محفوظاً في الحساب نفسه.", mode: "وضع التعلّم", standard: "وضع التعلّم القياسي", accessible: "وضع التعلّم الميسّر بالذكاء الاصطناعي", language: "لغة التفاعل", symbols: "تفاصيل رموز البرمجة", detailed: "تفصيلي", brief: "مختصر", save: "حفظ التفضيلات", close: "إغلاق", reload: "إعادة تحميل التفضيلات المحفوظة", saved: "حُفظت التفضيلات دون تغيير تقدّمك في التعلّم.", failed: "تعذّر تحميل التفضيلات أو حفظها. حاول مجدداً.", account: "تغيّر الحساب. أعد تحميل الصفحة قبل المتابعة.", conflict: "تغيّرت التفضيلات في علامة تبويب أخرى. أعد تحميل التفضيلات المحفوظة قبل الحفظ.", draft: "احفظ مسودة الكود قبل تغيير التفضيلات.", loading: "جارٍ تحميل التفضيلات المحفوظة…", live: "المحادثة الصوتية المباشرة (الوضع الميسّر): استماع متواصل، ويُحوَّل صوتي إلى نص على خادم CodeMentor دون حفظه، والرد يكون بالصوت", note: "استخدم لوحة المفاتيح أو قارئ الشاشة في الوضعين. تُطبّق لغة التفاعل على هذه الأدوات وإرشادات التنقّل في الكود. يبقى الكود من اليسار إلى اليمين." }
    };
    let state = defaults, identity = null, role = null, csrf = null, dialog, form, status, opener, busy = false, accountValid = true, confirmed = false;
    const text = key => messages[state.interactionLanguage]?.[key] || messages.en[key];
    const el = (tag, content, cls) => { const node = document.createElement(tag); if (content) node.textContent = content; if (cls) node.className = cls; return node; };
    const identityOf = user => user ? `${user.id}:${user.email}` : null;
    function apply(value) {
        const changed = state.learningMode !== value.learningMode || state.interactionLanguage !== value.interactionLanguage || state.symbolVerbosity !== value.symbolVerbosity || state.narrationEnabled !== value.narrationEnabled || state.speechRate !== value.speechRate;
        state = Object.freeze({ ...value });
        document.documentElement.dataset.learningMode = state.learningMode;
        document.documentElement.dataset.interactionLanguage = state.interactionLanguage;
        if (changed) window.dispatchEvent(new CustomEvent("cm-accessibility-change", { detail: state }));
        document.querySelectorAll("[data-accessibility-open]").forEach(button => {
            (button.querySelector("[data-accessibility-label]") || button).textContent = text("title");
            button.setAttribute("aria-label", text("title")); button.dataset.tooltip = text("title"); button.lang = state.interactionLanguage; button.dir = "auto";
        });
    }
    async function json(path, options = {}) {
        const response = await fetch(path, { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(10000), ...options });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.code || "request_failed");
        return body;
    }
    async function session() {
        if (!accountValid) throw new Error("account_changed");
        const current = await json("/api/auth/status");
        if (!current.user || (identity && identity !== identityOf(current.user))) throw new Error("account_changed");
        identity = identityOf(current.user); role = current.user.role; csrf = current.csrfToken;
    }
    function report(error) {
        const invalid = ["account_changed", "bad_csrf", "not_signed_in"].includes(error.message);
        if (invalid) { accountValid = false; confirmed = false; apply(defaults); renderForm(); }
        const key = invalid ? "account" : error.message === "preferences_conflict" ? "conflict" : "failed";
        status.textContent = text(key); status.classList.add("is-error");
        updateControls();
    }
    function updateControls() {
        form.querySelectorAll("input, select, button[type=submit]").forEach(control => { control.disabled = busy || !confirmed || !accountValid; });
        const reload = form.querySelector("[data-reload-preferences]"); if (reload) reload.disabled = busy || !accountValid;
    }
    function field(label, name, options, value) {
        const wrapper = el("div"), caption = el("label", label), select = el("select");
        select.id = "cm-pref-" + name; select.name = name; caption.htmlFor = select.id;
        options.forEach(([id, title, lang]) => { const option = el("option", title); option.value = id; if (lang) option.lang = lang; select.append(option); });
        select.value = value; wrapper.append(caption, select); return wrapper;
    }
    function renderForm() {
        dialog.lang = state.interactionLanguage; dialog.dir = state.interactionLanguage === "ar" ? "rtl" : "ltr";
        dialog.querySelector("h2").textContent = text("title");
        dialog.querySelector(".cm-accessibility-intro").textContent = text("intro");
        form.replaceChildren();
        if (role === "student") {
            const group = el("fieldset"); group.append(el("legend", text("mode")));
            for (const [value, key] of [["standard", "standard"], ["accessible", "accessible"]]) {
                const label = el("label"), input = el("input"); input.type = "radio"; input.name = "learningMode"; input.value = value; input.checked = state.learningMode === value;
                label.append(input, document.createTextNode(text(key))); group.append(label);
            }
            form.append(group);
            const live = el("label", "", "cm-accessibility-live"), box = el("input"); box.type = "checkbox"; box.name = "narrationEnabled"; box.checked = state.narrationEnabled;
            live.append(box, document.createTextNode(" " + text("live"))); form.append(live);
        }
        form.append(field(text("language"), "interactionLanguage", [["en", "English", "en"], ["ar", "العربية", "ar"]], state.interactionLanguage));
        form.append(field(text("symbols"), "symbolVerbosity", [["detailed", text("detailed")], ["brief", text("brief")]], state.symbolVerbosity));
        form.append(el("p", text("note"), "cm-accessibility-note"));
        status = el("p", "", "form-message"); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite"); form.append(status);
        const actions = el("div", "", "cm-accessibility-actions"), save = el("button", text("save"), "button button-primary"), reload = el("button", text("reload"), "button button-outline"), close = el("button", text("close"), "button button-outline");
        save.type = "submit"; reload.type = close.type = "button";
        reload.dataset.reloadPreferences = "";
        reload.addEventListener("click", () => load(true)); close.addEventListener("click", () => dialog.close());
        actions.append(save, reload, close); form.append(actions);
    }
    async function load(focus = false) {
        if (busy || !accountValid) return;
        busy = true;
        const focused = document.activeElement;
        updateControls();
        status.textContent = text("loading");
        try { await session(); const value = await json("/api/accessibility/preferences", { headers: { "X-CSRF-Token": csrf } }); confirmed = true; apply(value); window.dispatchEvent(new Event("cm-accessibility-ready")); renderForm(); if (focus && dialog.open) form.querySelector("input:checked, select")?.focus(); }
        catch (error) { report(error); }
        finally {
            busy = false;
            updateControls();
            if (focused && !document.contains(focused) && dialog.open && !focus) form.querySelector("input:checked, select")?.focus();
        }
    }
    async function save(event) {
        event.preventDefault(); if (busy || !confirmed || !accountValid) return;
        if (!window.dispatchEvent(new CustomEvent("cm-accessibility-beforechange", { cancelable: true }))) { status.textContent = text("draft"); return; }
        const values = new FormData(form);
        const input = { ...state, learningMode: role === "student" ? values.get("learningMode") : "standard", interactionLanguage: values.get("interactionLanguage"), symbolVerbosity: values.get("symbolVerbosity"), narrationEnabled: role === "student" ? values.get("narrationEnabled") === "on" : state.narrationEnabled };
        busy = true; updateControls();
        try {
            await session();
            const saved = await json("/api/accessibility/preferences", { method: "PUT", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(input) });
            apply(saved); renderForm(); status.textContent = text("saved"); if (dialog.open) form.querySelector("button[type=submit]").focus();
        } catch (error) { report(error); }
        finally { busy = false; updateControls(); }
    }
    /** Saves part of the preferences from another page control (the onboarding learning-style question). */
    async function update(changes) {
        if (!confirmed || !accountValid) throw new Error("not_ready");
        if (!window.dispatchEvent(new CustomEvent("cm-accessibility-beforechange", { cancelable: true }))) throw new Error("draft_open");
        await session();
        const input = { ...state, ...changes };
        if (role !== "student") input.learningMode = "standard";
        const saved = await json("/api/accessibility/preferences", { method: "PUT", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(input) });
        apply(saved); if (form) renderForm(); return saved;
    }
    function build() {
        dialog = el("dialog", "", "cm-accessibility-dialog"); dialog.id = "cm-accessibility-dialog"; dialog.setAttribute("aria-labelledby", "cm-accessibility-title");
        const heading = el("h2"); heading.id = "cm-accessibility-title";
        const intro = el("p", "", "cm-accessibility-intro"); form = el("form", "", "cm-accessibility-form"); form.addEventListener("submit", save);
        dialog.append(heading, intro, form); document.body.append(dialog); renderForm();
        dialog.addEventListener("close", () => {
            document.querySelectorAll("[data-accessibility-open]").forEach(node => node.setAttribute("aria-expanded", "false"));
            const target = opener?.isConnected && opener.getClientRects().length ? opener : document.getElementById("workspace-menu-toggle"); target?.focus();
        });
        const host = document.querySelector(".sidebar-bottom") || document.querySelector(".onboarding-header");
        if (host && !host.querySelector("[data-accessibility-open]")) {
            const button = el("button", text("title"), host.matches(".sidebar-bottom") ? "cm-accessibility-launcher" : "button button-outline");
            button.type = "button"; button.dataset.accessibilityOpen = ""; host.prepend(button);
        }
        document.querySelectorAll("[data-accessibility-open]").forEach(button => { button.setAttribute("aria-haspopup", "dialog"); button.setAttribute("aria-controls", dialog.id); button.setAttribute("aria-expanded", "false"); });
        apply(state);
    }
    document.addEventListener("click", event => {
        const button = event.target.closest("[data-accessibility-open]"); if (!button) return;
        if (!dialog) build();
        opener = button; button.setAttribute("aria-expanded", "true"); dialog.showModal(); load(true);
    });
    const ready = (async () => {
        try { const current = await json("/api/auth/status"); if (!current.user) return; identity = identityOf(current.user); role = current.user.role; csrf = current.csrfToken; build(); await load(); }
        catch { /* Keep existing launchers available so a temporary status failure can be retried. */ }
    })();
    window.cmAccessibility = Object.freeze({ preferences: () => state, confirmed: () => confirmed && accountValid, ready, update });
    window.addEventListener("pageshow", event => { if (event.persisted && dialog) load(); });
})();
