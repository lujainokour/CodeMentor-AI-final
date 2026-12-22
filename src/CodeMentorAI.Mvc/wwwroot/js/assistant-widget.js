/* "Ask CodeMentor": the floating assistant for the whole site. Injected once by js/workspace-shell.js.
   It is a view onto the same live client as the AI Mentor page (js/mentor-live.js): real /api/assistant calls,
   no canned replies. The provider key lives on the server only; the server decides the role and the tools.
   Messages are sent to the model provider only after the user ticks the consent box.
   Model output is always rendered as text (never HTML). Code fences become code blocks with a Copy button. */
(() => {
    "use strict";
    if (window.cmAssistantWidget) return;
    const script = document.currentScript;
    const root = new URL("../", script.src);
    const relative = decodeURIComponent(location.pathname.slice(root.pathname.length));
    // Public, student, services, admin and company pages. Never sign-in/sign-up, assessments, onboarding, or the
    // AI Mentor pages (they have their own chat).
    const inScope = relative === "" || relative === "index.html" || /^pages\/(public|student|services|admin|company)\//.test(relative);
    const skipped = /^pages\/student\/(mentor|mentor-studio|onboarding|level-assessment|placement-question|placement-review)\.html$/.test(relative);
    if (!inScope || skipped) return;
    window.cmAssistantWidget = true;

    const HISTORY_CAP = 40;
    const els = {};
    let voiceStarting = false, chooserOpener = null;
    let state = null, busy = false, history = [], storageKey = null, view = "chat", activeTool = null, attempt = null;

    const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
    // External sources must be https; CodeMentor lesson links are site-relative and stay on this site.
    const safeLink = value => { try { const url = new URL(value, root); return (url.protocol === "https:" || url.origin === location.origin) && !url.username && !url.password ? url.href : null; } catch { return null; } };

    function loadStyles() {
        if (document.querySelector("link[data-cm-assistant]")) return;
        const link = document.createElement("link");
        link.rel = "stylesheet"; link.href = new URL("css/assistant-widget.css?v=robot-access-3", root).href; link.dataset.cmAssistant = "";
        document.head.append(link);
    }
    function loadClient() {
        if (window.mentorLive) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const tag = document.createElement("script");
            tag.src = new URL("js/mentor-live.js?v=20261207F", root).href;
            tag.onload = resolve; tag.onerror = () => reject(new Error("load"));
            document.head.append(tag);
        });
    }
    const icon = () => {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" })) svg.setAttribute(k, v);
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z");
        svg.append(path);
        return svg;
    };

    // ---------- safe rich text: plain text + ``` code blocks with Copy ----------
    async function copyText(text, button) {
        try { await navigator.clipboard.writeText(text); }
        catch {
            const area = el("textarea"); area.value = text; area.style.cssText = "position:fixed;left:-9999px"; document.body.append(area); area.select();
            try { document.execCommand("copy"); } catch { /* nothing more to try */ } area.remove();
        }
        const label = button.textContent; button.textContent = "Copied"; setTimeout(() => { button.textContent = label; }, 1500);
    }
    function richText(target, text) {
        let parts = String(text).split("```");
        if (parts.length % 2 === 0) parts = [parts.join("```")];   // unbalanced fence: show it all as text
        parts.forEach((part, index) => {
            if (index % 2 === 1) {
                const code = part.replace(/^[^\n]*\n/, "").replace(/\n$/, "");
                const wrap = el("div", "cm-assistant-code");
                const copy = el("button", "cm-assistant-copy", "Copy"); copy.type = "button"; copy.setAttribute("aria-label", "Copy code");
                copy.addEventListener("click", () => copyText(code, copy));
                const pre = el("pre"); const inner = el("code", "", code); inner.dir = "ltr"; pre.append(inner);
                wrap.append(copy, pre); target.append(wrap);
            } else if (part.trim()) {
                const block = el("div", "cm-assistant-text", part.trim()); block.dir = "auto"; target.append(block);
            }
        });
    }

    // ---------- build ----------
    function build() {
        loadStyles();
        els.launcher = el("button", "cm-assistant-launcher cm-robot-launcher");
        els.launcher.type = "button"; els.launcher.id = "cm-assistant-launcher";
        els.launcher.setAttribute("aria-haspopup", "dialog"); els.launcher.setAttribute("aria-expanded", "false"); els.launcher.setAttribute("aria-controls", "cm-assistant-panel");
        const robot = el("img", "cm-robot-art"); robot.src = new URL("images/assistant-robot.svg?v=2", root).href; robot.alt = ""; robot.setAttribute("aria-hidden", "true"); robot.draggable = false;
        els.launcher.append(robot, el("span", "cm-robot-caption", "CodeMentor"));
        els.launcher.setAttribute("aria-label", "Open CodeMentor assistant: text or voice");
        els.launcher.addEventListener("click", openChooser);

        els.panel = el("section", "cm-assistant-panel");
        els.panel.id = "cm-assistant-panel"; els.panel.hidden = true; els.panel.setAttribute("role", "dialog"); els.panel.setAttribute("aria-labelledby", "cm-assistant-title");
        const head = el("div", "cm-assistant-head");
        const title = el("div"); const h = el("h2", "", "Ask CodeMentor"); h.id = "cm-assistant-title"; els.sub = el("small", "", "General chat");
        title.append(h, els.sub);
        const actions = el("div", "cm-assistant-head-actions");
        els.toolsBtn = el("button", "", "Tools"); els.toolsBtn.type = "button"; els.toolsBtn.hidden = true; els.toolsBtn.addEventListener("click", () => setView(view === "tools" ? "chat" : "tools"));
        const fresh = el("button", "", "New chat"); fresh.type = "button"; fresh.addEventListener("click", reset);
        const close = el("button", "", "✕"); close.type = "button"; close.setAttribute("aria-label", "Close Ask CodeMentor"); close.addEventListener("click", closePanel);
        actions.append(els.toolsBtn, fresh, close); head.append(title, actions);

        els.notice = el("p", "cm-assistant-notice"); els.notice.hidden = true; els.notice.setAttribute("role", "status");
        els.attempt = el("div", "cm-assistant-attempt"); els.attempt.hidden = true;

        // chat view
        els.chat = el("div", "cm-assistant-view");
        els.log = el("div", "cm-assistant-log"); els.log.setAttribute("role", "log"); els.log.setAttribute("aria-live", "polite"); els.log.setAttribute("aria-label", "Conversation"); els.log.tabIndex = 0;
        els.empty = el("p", "cm-assistant-empty", "General chat: ask about a concept, an error message or your approach. For an active exercise use Tools → Exercise coaching, which gives hints but no solutions.");
        els.form = el("form", "cm-assistant-form"); els.form.noValidate = true;
        els.row = el("div", "cm-assistant-row");
        els.input = el("textarea"); els.input.rows = 1; els.input.maxLength = 2000; els.input.placeholder = "Ask a question…"; els.input.setAttribute("aria-label", "Your question"); els.input.dir = "auto";
        els.send = el("button", "", "Send"); els.send.type = "submit";
        els.row.append(els.input, els.send);
        buildAttachments();
        els.form.append(els.contextRow, els.preview, els.row, els.attachRow, el("p", "cm-assistant-hint", "Enter to send · Shift + Enter for a new line · Paste a screenshot with Ctrl + V · Esc to close"));
        els.form.addEventListener("submit", event => { event.preventDefault(); submit(); });
        els.input.addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); els.form.requestSubmit(); } });
        els.input.addEventListener("input", sync);
        els.chat.append(els.log, els.form);

        // tools view
        els.tools = el("div", "cm-assistant-view cm-assistant-tools"); els.tools.hidden = true;

        // shared consent + language (applies to chat and tools)
        els.options = el("div", "cm-assistant-options");
        const consent = el("label", "cm-assistant-consent");
        els.consent = el("input"); els.consent.type = "checkbox";
        consent.append(els.consent, el("span", "", "I agree that what I type here (messages, answers, CV text, draft details) is sent to the AI provider through the CodeMentor server."));
        els.consent.addEventListener("change", () => { window.mentorLive?.consent.set(els.consent.checked); sync(); });
        const arabic = el("label", "cm-assistant-consent");
        els.arabic = el("input"); els.arabic.type = "checkbox";
        arabic.append(els.arabic, el("span", "", "Reply in Arabic · الرد بالعربية"));
        els.options.append(consent, arabic);

        els.panel.addEventListener("keydown", event => { if (event.key === "Escape") { event.stopPropagation(); closePanel(); } });
        els.panel.append(head, els.notice, els.attempt, els.chat, els.tools, els.options);
        buildChooser();
        window.addEventListener("cm-accessibility-change", refreshChooser);
        window.addEventListener("cm-accessibility-ready", refreshChooser);
        window.addEventListener("cm-voice-availability", refreshChooser);
        document.body.append(els.launcher, els.panel, els.chooser);
        // Keyboard shortcut to the voice assistant for students (shown only when reached with Tab). Admin pages have no voice mode.
        if (!document.body.classList.contains("admin-page")) {
            els.entry = el("button", "cm-assistant-entry"); els.entry.id = "cm-assistant-entry"; els.entry.type = "button";
            els.entry.setAttribute("aria-haspopup", "dialog"); els.entry.setAttribute("aria-controls", els.chooser.id);
            els.entry.append(el("span", "", "Voice assistant and accessible learning"));
            els.entry.onclick = () => { if (window.cmVoiceAgent?.available?.() && window.cmVoiceAgent.openChooser()) return; openChooser(); els.voiceChoice.focus(); };
            document.body.prepend(els.entry);
        }
        window.dispatchEvent(new CustomEvent("cm-assistant-ready"));
    }

    // ---------- page context + screenshot / image ----------
    let image = null;   // { mimeType, data (base64), url (preview) }
    const robotArabic = () => window.cmAccessibility?.preferences()?.interactionLanguage === "ar";
    const robotText = (en, ar) => robotArabic() ? ar : en;
    function buildChooser() {
        els.chooser = el("dialog", "cm-robot-chooser"); els.chooser.id = "cm-robot-chooser";
        els.chooser.setAttribute("aria-labelledby", "cm-robot-chooser-title");
        const head = el("div", "cm-robot-chooser-head"); els.chooserTitle = el("h2", "", "CodeMentor"); els.chooserTitle.id = "cm-robot-chooser-title";
        els.chooserClose = el("button", "", "×"); els.chooserClose.type = "button"; els.chooserClose.onclick = () => els.chooser.close(); head.append(els.chooserTitle, els.chooserClose);
        els.chooserHint = el("p");
        els.textChoice = el("button", "cm-robot-choice"); els.textChoice.type = "button"; els.textChoice.onclick = () => { els.chooser.close(); open(); };
        els.voiceChoice = el("button", "cm-robot-choice"); els.voiceChoice.type = "button"; els.voiceChoice.id = "cm-robot-voice-choice";
        els.voiceChoice.onclick = enableVoice;
        els.voiceHint = el("p", "cm-robot-voice-hint"); els.voiceHint.id = "cm-robot-voice-hint"; els.voiceChoice.setAttribute("aria-describedby", els.voiceHint.id);
        els.entryStatus = el("p"); els.entryStatus.id = "cm-robot-entry-status"; els.entryStatus.setAttribute("role", "status");
        els.signin = el("a", "", "Sign in / تسجيل الدخول"); els.signin.id = "cm-robot-signin"; els.signin.href = new URL("pages/auth/login.html", root).href; els.signin.hidden = true;
        els.chooser.append(head, els.chooserHint, els.textChoice, els.voiceChoice, els.voiceHint, els.entryStatus, els.signin);
        els.chooser.addEventListener("close", () => {
            if (!els.panel.hidden || document.querySelector("dialog[open]")) return;
            els.launcher.setAttribute("aria-expanded", "false"); const target = chooserOpener?.isConnected === false ? els.launcher : chooserOpener || els.launcher; target.focus();
        });
        els.launcher.setAttribute("aria-controls", els.chooser.id);
        refreshChooser();
    }
    function refreshChooser() {
        if (!els.chooser) return;
        els.chooser.lang = robotArabic() ? "ar" : "en"; els.chooser.dir = robotArabic() ? "rtl" : "ltr";
        els.launcher.setAttribute("aria-label", robotText("Open CodeMentor assistant: text or voice", "افتح مساعد CodeMentor: كتابة أو صوت"));
        els.chooserClose.setAttribute("aria-label", robotText("Close assistant options", "إغلاق خيارات المساعد"));
        els.chooserHint.textContent = robotText("Hi! How would you like to chat?", "أهلًا! كيف تحب أن نتحدث؟");
        els.textChoice.textContent = robotText("Type a message", "محادثة كتابية");
        const voice = window.cmVoiceAgent?.available?.() === true, signedIn = window.cmAccessibility?.confirmed?.() === true;
        els.voiceChoice.textContent = voice ? robotText("Voice conversation", "محادثة صوتية") : signedIn ? robotText("Enable accessible voice and continue", "تفعيل المساعد الصوتي والمتابعة") : robotText("Sign in to use voice", "تسجيل الدخول لاستخدام الصوت");
        els.voiceChoice.disabled = voiceStarting;
        els.signin.hidden = signedIn;
        els.voiceHint.hidden = voice; els.voiceHint.textContent = signedIn ? robotText("This enables Accessible Mode and live voice. Start the call and allow the microphone when ready; keyboard access remains available.", "يُفعّل هذا الوضع الميسّر والصوت المباشر. ابدأ المكالمة واسمح بالميكروفون عندما تكون مستعدًا؛ يبقى الكيبورد متاحًا.") : robotText("Sign in as a student to save your accessible preferences and start a voice call.", "سجّل الدخول كطالب لحفظ تفضيلات الوصول وبدء المكالمة الصوتية.");
    }
    async function enableVoice() {
        if (voiceStarting) return;
        if (!window.cmAccessibility?.confirmed?.()) { els.signin.hidden = false; els.signin.focus(); return; }
        voiceStarting = true; els.voiceChoice.disabled = true; els.entryStatus.textContent = robotText("Preparing voice…", "جارٍ تهيئة الصوت…");
        try {
            const preferences = window.cmAccessibility.preferences();
            if (preferences.learningMode !== "accessible" || preferences.narrationEnabled !== true)
                await window.cmAccessibility.update({learningMode:"accessible", narrationEnabled:true});
            const available = window.cmVoiceAgent?.prepare ? await window.cmVoiceAgent.prepare() : window.cmVoiceAgent?.available?.();
            if (!available) { els.entryStatus.textContent = robotText("Voice service is unavailable. You can keep using text and the keyboard.", "خدمة الصوت غير متاحة حاليًا. يمكنك متابعة الكتابة واستخدام الكيبورد."); return; }
            els.entryStatus.textContent = ""; els.chooser.close(); window.cmVoiceAgent.openChooser();
        } catch { els.entryStatus.textContent = robotText("Could not prepare voice. Check your session or try again.", "تعذّرت تهيئة الصوت. تحقق من تسجيل الدخول أو حاول مجددًا."); }
        finally { voiceStarting = false; refreshChooser(); }
    }
    function openChooser() {
        chooserOpener = document.activeElement || els.launcher;
        refreshChooser(); els.launcher.setAttribute("aria-controls", els.chooser.id); els.chooser.showModal(); els.launcher.setAttribute("aria-expanded", "true"); els.textChoice.focus();
    }

    function buildAttachments() {
        els.contextRow = el("label", "cm-assistant-context");
        els.useContext = el("input"); els.useContext.type = "checkbox"; els.useContext.checked = true;
        els.contextText = el("span", "", "Use this page");
        els.contextRow.append(els.useContext, els.contextText);
        els.contextRow.title = "Sends the page you are on (lesson text, your code, the last error) so the answer fits what you see. Never solutions or answer keys.";
        els.preview = el("div", "cm-assistant-preview"); els.preview.hidden = true;
        els.attachRow = el("div", "cm-assistant-attach");
        els.file = el("input"); els.file.type = "file"; els.file.accept = "image/png,image/jpeg,image/webp"; els.file.hidden = true; els.file.id = "cm-assistant-file";
        const pick = el("button", "", "📎 Add image"); pick.type = "button"; pick.addEventListener("click", () => els.file.click());
        els.capture = el("button", "", "📸 Capture screen"); els.capture.type = "button"; els.capture.title = "Take a screenshot of this tab (your browser asks which tab or window to share)";
        els.capture.hidden = !navigator.mediaDevices?.getDisplayMedia;
        els.capture.addEventListener("click", captureScreen);
        els.file.addEventListener("change", () => { const f = els.file.files?.[0]; if (f) attachBlob(f); els.file.value = ""; });
        els.input.addEventListener("paste", event => {
            const item = [...(event.clipboardData?.items || [])].find(i => i.type.startsWith("image/"));
            if (item) { event.preventDefault(); attachBlob(item.getAsFile()); }
        });
        els.attachRow.append(pick, els.capture, els.file);
    }
    function describeContext() {
        if (!els.contextText || !window.mentorLive?.pageContext) return;
        const c = window.mentorLive.pageContext();
        const what = { lesson: "this lesson", task: "this task and your code", editor: "your code", progress: "your progress page", plan: "your study plan" }[c.kind] || "this page";
        els.contextText.textContent = `Use ${what}${c.heading ? `: ${c.heading.slice(0, 40)}` : ""}`;
    }
    // Every image is redrawn on a canvas (max 1600 px, JPEG): this strips metadata and keeps it under the 2 MB limit.
    async function toJpeg(source, width, height) {
        const scale = Math.min(1, 1600 / Math.max(width, height));
        const canvas = document.createElement("canvas"); canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
        const ctx = canvas.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.85, 0.7, 0.55]) {
            const url = canvas.toDataURL("image/jpeg", quality);
            if (url.length * 0.75 < 1.9 * 1024 * 1024) return { mimeType: "image/jpeg", data: url.split(",")[1], url };
        }
        throw new Error("The image is too large. Crop it and try again.");
    }
    async function attachBlob(blob) {
        try {
            if (!/^image\/(png|jpeg|webp)$/.test(blob?.type || "")) throw new Error("Attach a PNG, JPEG or WebP image.");
            if (blob.size > 15 * 1024 * 1024) throw new Error("The image is too large.");
            const bitmap = await createImageBitmap(blob);
            setImage(await toJpeg(bitmap, bitmap.width, bitmap.height)); bitmap.close?.();
        } catch (error) { showNotice(error.message || "The image could not be read."); }
    }
    async function captureScreen() {
        let stream;
        try {
            stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: "browser" }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include" });
            const video = document.createElement("video"); video.muted = true; video.srcObject = stream; await video.play();
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            setImage(await toJpeg(video, video.videoWidth, video.videoHeight));
        } catch (error) { if (error?.name !== "NotAllowedError") showNotice("The screen could not be captured. Use 📎 Add image or paste a screenshot instead."); }
        finally { stream?.getTracks().forEach(t => t.stop()); }
    }
    function setImage(next) {
        image = next; els.preview.replaceChildren();
        els.preview.hidden = !image;
        if (image) {
            const img = el("img"); img.src = image.url; img.alt = "Attached screenshot";
            const remove = el("button", "", "✕"); remove.type = "button"; remove.setAttribute("aria-label", "Remove the image"); remove.addEventListener("click", () => { setImage(null); els.input.focus(); });
            els.preview.append(img, el("span", "", "Screenshot attached. It is sent with your next message and not stored."), remove);
        }
        sync();
    }
    function showNotice(text) { els.notice.textContent = text; els.notice.hidden = false; setTimeout(() => { if (els.notice.textContent === text) els.notice.hidden = true; }, 5000); }

    // ---------- chat ----------
    function bubble(item) {
        const node = el("div", "cm-assistant-msg " + (item.role === "user" ? "is-user" : item.role === "error" ? "is-error" : "is-bot"));
        if (item.role === "error") { node.setAttribute("role", "alert"); node.textContent = item.text; node.dir = "auto"; return node; }
        if (item.role === "user") { node.textContent = item.text; node.dir = "auto"; return node; }
        if (item.imageText) {   // what the server read from the screenshot, so the user can check it was understood
            const read = el("details", "cm-assistant-read"); read.append(el("summary", "", "📸 I read this from your image · قرأت هاد من الصورة"));
            const pre = el("pre"); pre.textContent = item.imageText; pre.dir = "auto"; read.append(pre); node.append(read);
        }
        richText(node, item.text);
        if (item.link?.path && !/^[a-z]+:|^\//i.test(item.link.path)) { const a = el("a", "cm-assistant-sources", item.link.label); a.href = new URL(item.link.path, root).href; node.append(a); }
        const sources = (item.sources || []).map(source => ({ title: source.title, href: safeLink(source.url) })).filter(source => source.href);
        if (sources.length) {
            const list = el("div", "cm-assistant-sources", "Sources");
            for (const source of sources) { const link = el("a", "", source.title); link.href = source.href; if (new URL(source.href).origin !== location.origin) { link.target = "_blank"; link.rel = "noopener noreferrer"; } list.append(link); }
            node.append(list);
        }
        return node;
    }
    function render() {
        els.log.replaceChildren();
        if (!history.length) els.log.append(els.empty);
        for (const item of history) els.log.append(bubble(item));
        els.log.scrollTop = els.log.scrollHeight;
    }
    function persist() {
        if (!storageKey) return;
        try {
            const keep = history.filter(item => item.role !== "error").slice(-HISTORY_CAP);
            sessionStorage.setItem(storageKey, JSON.stringify({ conversationId: window.mentorLive?.conversation.get() || null, messages: keep }));
        } catch { /* history simply is not kept */ }
    }
    function restore() {
        try {
            const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
            if (saved && Array.isArray(saved.messages) && saved.messages.every(item => ["user", "bot"].includes(item?.role) && typeof item.text === "string" && item.text.length <= 8000)) {
                history = saved.messages.slice(-HISTORY_CAP).map(({ role, text, sources, imageText }) => ({ role, text, imageText: typeof imageText === "string" ? imageText.slice(0, 1600) : undefined, sources: Array.isArray(sources) ? sources.filter(s => typeof s?.title === "string" && safeLink(s.url)) : [] }));
                window.mentorLive.conversation.set(saved.conversationId);
            }
        } catch { history = []; }
    }
    async function submit() {
        const text = els.input.value.trim();
        if (busy || (!text && !image) || !els.consent.checked || !state?.available) return;
        const sending = image;
        busy = true; history.push({ role: "user", text: (text || "Explain this screenshot") + (sending ? "  📸" : "") }); els.input.value = ""; render();
        const pending = el("div", "cm-assistant-msg is-bot is-pending", sending ? "Reading your screenshot…" : "Thinking…"); els.log.append(pending); els.log.scrollTop = els.log.scrollHeight; sync();
        try {
            const page = els.useContext?.checked && window.mentorLive.pageContext ? window.mentorLive.pageContext() : undefined;
            const answer = await window.mentorLive.ask(text, { lang: els.arabic.checked ? "ar" : undefined, page, image: sending || undefined });
            history.push({ role: "bot", text: answer.text, sources: answer.sources, imageText: answer.imageText || undefined });
            if (sending) setImage(null);
        } catch (error) {
            history.pop();    // the unanswered question goes back into the box so it can be resent
            history.push({ role: "error", text: error.message || "Ask CodeMentor could not answer. Try again." });
            els.input.value = text;
        } finally { busy = false; persist(); render(); sync(); els.input.focus(); }
    }
    function reset() {
        if (busy) return;
        history = []; window.mentorLive?.reset(); persist(); render(); sync();
        (view === "chat" ? els.input : els.panel.querySelector(".cm-assistant-head button")).focus();
    }

    // ---------- tools (generated from the server's catalogue for this account) ----------
    function setView(next) {
        view = next;
        els.chat.hidden = next !== "chat"; els.tools.hidden = next !== "tools";
        els.toolsBtn.textContent = next === "tools" ? "Chat" : "Tools";
        els.sub.textContent = next === "tools" ? "Tools for your account" : "General chat";
        if (next === "tools") { activeTool = null; renderTools(); }
        sync();
        (next === "chat" ? els.input : els.tools.querySelector("button, input, textarea, select") || els.toolsBtn).focus();
    }
    function renderTools() {
        els.tools.replaceChildren();
        if (!activeTool) {
            els.tools.append(el("p", "cm-assistant-tools-intro", "Pick a tool. Each one says whether it uses the AI model or approved course content."));
            for (const tool of state.tools) {
                const button = el("button", "cm-assistant-tool"); button.type = "button";
                button.append(el("strong", "", tool.label), el("span", "", tool.mode));
                button.addEventListener("click", () => { activeTool = tool; renderTools(); els.tools.querySelector("input, textarea, select, button").focus(); });
                els.tools.append(button);
            }
            return;
        }
        const tool = activeTool;
        const back = el("button", "cm-assistant-back", "← All tools"); back.type = "button"; back.addEventListener("click", () => { activeTool = null; renderTools(); els.tools.querySelector("button").focus(); });
        const form = el("form", "cm-assistant-toolform"); form.noValidate = true;
        form.append(el("h3", "", tool.label), el("p", "cm-assistant-tools-intro", tool.mode));
        const inputs = {};
        for (const field of tool.fields) {
            const label = el("label", "", field.label);
            let control;
            if (field.type === "select") { control = el("select"); for (const option of field.options) { const o = el("option", "", option.label); o.value = option.value; control.append(o); } }
            else if (field.type === "textarea") { control = el("textarea"); control.rows = 4; control.maxLength = field.max || 2000; control.dir = "auto"; }
            else { control = el("input"); control.type = "text"; control.maxLength = field.max || 200; control.dir = "auto"; }
            control.name = field.name; control.required = Boolean(field.required); inputs[field.name] = control;
            label.append(control); form.append(label);
        }
        const consentNote = tool.consent === "required" ? el("p", "cm-assistant-hint", tool.consentText || "This tool sends your text to the AI model. Tick the consent box below to run it.")
            : tool.consent === "optional" ? el("p", "cm-assistant-hint", tool.consentText || "With consent the AI model helps. Without it you get an approved or template result.") : null;
        const run = el("button", "cm-assistant-run", "Run"); run.type = "submit";
        const result = el("div", "cm-assistant-result"); result.setAttribute("aria-live", "polite");
        form.append(...(consentNote ? [consentNote] : []), run);
        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (busy) return;
            const payload = { tool: tool.id, lang: els.arabic.checked ? "ar" : undefined };
            for (const field of tool.fields) payload[field.name] = inputs[field.name].value;
            if (tool.consent !== "none") payload.consent = els.consent.checked;
            if (tool.consent === "required" && !els.consent.checked) { showResult(result, { error: "Tick the consent box below to share this text with the AI provider first." }); return; }
            busy = true; run.disabled = true; run.textContent = "Working…"; sync();
            try { showResult(result, await window.mentorLive.tool(payload)); } catch (error) { showResult(result, { error: error.message }); }
            finally { busy = false; run.disabled = false; run.textContent = "Run"; sync(); }
        });
        els.tools.append(back, form, result);
    }
    function showResult(target, data) {
        target.replaceChildren();
        if (data.error) { const err = el("div", "cm-assistant-msg is-error", data.error); err.setAttribute("role", "alert"); target.append(err); return; }
        const card = el("div", "cm-assistant-msg is-bot");
        if (data.label) card.append(el("div", "cm-assistant-badge", data.label));
        const body = el("div"); richText(body, data.text || ""); card.append(body);
        const copy = el("button", "cm-assistant-copy cm-assistant-copy-text", "Copy text"); copy.type = "button"; copy.addEventListener("click", () => copyText(data.editable || data.text || "", copy));
        card.append(copy);
        if (data.link?.path && !/^[a-z]+:|^\//i.test(data.link.path)) { const a = el("a", "cm-assistant-sources", data.link.label); a.href = new URL(data.link.path, root).href; card.append(a); }
        target.append(card);
    }

    // ---------- the latest coding attempt (workspace) ----------
    function readAttempt(taskId) {
        // Counts and a short category only. No source code, test inputs or expected outputs are read.
        try {
            const progress = JSON.parse(window.cmStorage.getItem("codementor-demo-learning") || "null");
            const result = progress?.taskResults?.[taskId];
            if (!result || !Number.isInteger(result.passed) || !Number.isInteger(result.total) || result.total < 1) return null;
            const failed = Array.isArray(result.cases) ? result.cases.find(item => item && item.passed === false) : null;
            const language = window.languageCatalog?.get(window.cmStorage.activeLanguage())?.name;
            return { language: language === "JavaScript" ? "JavaScript" : "Python", task: String(taskId).toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 80), skill: failed?.error ? "errors" : "output", passed: result.passed, total: result.total, submittedAt: new Date().toISOString() };
        } catch { return null; }
    }
    function showAttempt() {
        const summary = attempt;
        els.attempt.replaceChildren(); els.attempt.hidden = !summary || !state?.tools?.some(tool => tool.id === "practice-hint");
        if (els.attempt.hidden) return;
        const button = el("button", "cm-assistant-attempt-btn", "Ask assistant about this attempt"); button.type = "button";
        els.attempt.append(el("span", "", `Saved result: ${summary.task} · ${summary.passed}/${summary.total} checks`), button);
        button.addEventListener("click", async () => {
            if (busy) return;
            busy = true; button.disabled = true; sync();
            try {
                const data = await window.mentorLive.tool({ tool: "attempt-help", attempt: summary, lang: els.arabic.checked ? "ar" : undefined });
                history.push({ role: "bot", text: `${data.label}\n\n${data.text}`, link: data.link }); setView("chat"); persist(); render();
            } catch (error) { history.push({ role: "error", text: error.message }); setView("chat"); render(); }
            finally { busy = false; button.disabled = false; sync(); }
        });
    }
    window.addEventListener("task-attempt-recorded", event => {
        const taskId = event.detail?.taskId;
        attempt = taskId ? readAttempt(taskId) : null;
        els.launcher?.classList.toggle("has-update", Boolean(attempt));
        if (state) showAttempt();
    });

    // ---------- state ----------
    function loginLink() { const login = new URL("pages/auth/login.html", root); login.searchParams.set("next", relative); return login.href; }
    function setNotice(text, link) {
        els.notice.replaceChildren(); els.notice.hidden = !text;
        if (!text) return;
        els.notice.append(text);
        if (link) { els.notice.append(" "); const a = el("a", "", link.label); a.href = link.href; els.notice.append(a); }
    }
    // The page may be open on the wrong origin (Live Server, file://, a static server). Find the real app.
    async function findApp() {
        const bases = [];
        let recorded = null;   // the address tools/dev-start.mjs wrote down for the server it started
        try {
            const response = await fetch(new URL("tmp/dev-server.json", root), { cache: "no-store" });
            const saved = response.ok ? await response.json() : null;
            if (typeof saved?.url === "string") { bases.push(saved.url); recorded = new URL(saved.url).origin; }
        } catch { /* no record */ }
        for (const port of [8780, 8781, 8782]) bases.push("http://localhost:" + port + "/");
        for (const base of [...new Set(bases)]) {
            let url;
            try { url = new URL(base); } catch { continue; }
            if (url.origin === location.origin || !["localhost", "127.0.0.1"].includes(url.hostname)) continue;
            try {
                await fetch(new URL("api/health", url), { mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(1500) });   // resolves only if something is listening
                return { origin: url.origin, href: new URL(relative, url).href, confirmed: url.origin === recorded };
            } catch { /* not listening */ }
        }
        return null;
    }
    function sync() {
        const ready = state?.available === true && Boolean(state.user);
        els.consent.disabled = !ready;
        els.arabic.disabled = !ready;
        els.input.disabled = !ready || busy;
        els.send.disabled = !ready || busy || !els.consent.checked || (!els.input.value.trim() && !image);
        if (els.attachRow) { els.attachRow.hidden = !ready; els.contextRow.hidden = !ready; els.attachRow.querySelectorAll("button").forEach(b => { b.disabled = busy; }); }
        els.options.hidden = !ready;
        els.toolsBtn.hidden = !(ready && state.tools?.length);
        els.panel.setAttribute("aria-busy", String(busy));
    }
    async function prepare() {
        if (state && !state.retry) return;
        state = null;
        setNotice("Checking Ask CodeMentor…");
        try { await loadClient(); } catch { state = { available: false, reason: "unreachable" }; }
        if (window.mentorLive) state = await window.mentorLive.info();
        const { reason } = state;
        if (state.available) {
            setNotice("");
            storageKey = "codementor-assistant-history:" + state.user.id;
            restore(); render();
            els.consent.checked = window.mentorLive.consent.get();
            // The CodeMentor model runs on the server: nothing goes to an outside provider, so no consent box is needed.
            const local = state.provider === "local";
            els.consent.closest("label").hidden = local;
            if (local) els.consent.checked = true;
            els.panel.classList.toggle("is-local-model", local);
            els.sub.textContent = ({ student: "Student assistant", admin: "Admin assistant (totals)", company: "Company assistant" }[state.user.role] || "General chat") + (local ? " · local AI" : "");
            els.sub.title = local ? "Answered by the CodeMentor model on this server. Nothing is sent to an outside AI." : "";
            showAttempt();
        } else if (reason === "signed_out") setNotice("Sign in with your CodeMentor account to use Ask CodeMentor.", { label: "Sign in", href: loginLink() });
        else if (reason === "not_configured") setNotice("Ask CodeMentor is not available right now. Please try again later.");
        else if (reason === "static" || reason === "unreachable") {
            const app = await findApp();
            const where = location.protocol === "file:" ? "a local file" : location.origin;
            if (app?.confirmed && location.protocol !== "file:") {
                // The server this project started is running: go to the same page there (sign-in is asked for if needed).
                setNotice("This page is on " + where + ", which has no CodeMentor server. Opening the same page on the working app (" + app.origin + ")…", { label: "Open now", href: app.href });
                setTimeout(() => { if (!els.panel.hidden) location.assign(app.href); }, 1500);
            } else if (app) setNotice("This page is open on " + where + ", which is not the CodeMentor app server, so Ask CodeMentor cannot connect. Open the running app instead:", { label: app.origin, href: app.href });
            else setNotice("The CodeMentor app server is not running at " + where + ". Open the project folder in VS Code (the server starts automatically) or run: node tools/dev-start.mjs, then open the address it prints.");
        } else setNotice("Ask CodeMentor could not be reached. Check that the CodeMentor server is running, then reopen this panel.");
        if (!state.available) state = { ...state, retry: true };
    }
    async function open() {
        els.panel.hidden = false; els.launcher.setAttribute("aria-controls", "cm-assistant-panel"); els.launcher.setAttribute("aria-expanded", "true"); els.launcher.classList.remove("has-update");
        await prepare(); render(); describeContext(); sync();
        (els.input.disabled ? els.panel.querySelector(".cm-assistant-head button:not([hidden])") : els.input).focus();
    }
    function closePanel() { els.panel.hidden = true; els.launcher.setAttribute("aria-expanded", "false"); els.launcher.setAttribute("aria-controls", els.chooser.id); els.launcher.focus(); }

    // The robot floats over the page. When it would sit on a button, link or field, it slides to the edge so the control stays readable and clickable.
    function keepClear() {
        const main = document.querySelector("main"), launcher = els.launcher; if (!main || !launcher) return;
        const controls = "a[href],button,input,textarea,select,summary,[role=button]"; let timer = 0;
        const check = () => {
            timer = 0;
            const left = launcher.offsetLeft, top = launcher.offsetTop, right = left + launcher.offsetWidth, bottom = top + launcher.offsetHeight;   // where it rests, ignoring the slide
            if (!launcher.offsetWidth) return;
            const covers = [...main.querySelectorAll(controls)].some(node => {
                const r = node.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && r.left < right && r.right > left && r.top < bottom && r.bottom > top && getComputedStyle(node).visibility !== "hidden";
            });
            launcher.classList.toggle("is-tucked", covers);
        };
        const later = () => { if (!timer) timer = setTimeout(check, 100); };
        addEventListener("scroll", later, { passive: true, capture: true }); addEventListener("resize", later);
        if (window.ResizeObserver) new ResizeObserver(later).observe(main);
        later();
    }

    const start = () => { if (!document.getElementById("cm-assistant-launcher")) { build(); keepClear(); } };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
