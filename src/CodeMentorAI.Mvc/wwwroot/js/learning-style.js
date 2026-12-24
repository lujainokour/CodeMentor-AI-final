/* Onboarding question: standard learning or hands-free voice conversation, plus the interaction language. Saved once on the account. */
(() => {
    "use strict";
    const form = document.getElementById("learning-style-form");
    if (!form) return;
    const message = document.getElementById("learning-style-message");
    const say = (en, ar, error = false) => { message.textContent = ""; const a = document.createElement("span"); a.textContent = en; const b = document.createElement("span"); b.className = "cm-ar-reader"; b.lang = "ar"; b.dir = "rtl"; b.textContent = " · " + ar; message.append(a, b); message.classList.toggle("is-error", error); };
    function show(prefs) {
        const voice = prefs.learningMode === "accessible" && prefs.narrationEnabled;
        form.elements.learningStyle.value = prefs.revision > 0 ? (voice ? "voice" : prefs.learningMode === "accessible" ? "special" : "standard") : "";
        form.elements.interactionLanguage.value = prefs.revision > 0 ? prefs.interactionLanguage : "";
    }
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const style = form.elements.learningStyle.value, language = form.elements.interactionLanguage.value;
        if (!style || !language) { say("Choose a learning style and a language.", "اختر طريقة التعلّم واللغة.", true); (style ? form.elements.interactionLanguage[0] : form.elements.learningStyle[0]).focus(); return; }
        const api = window.cmAccessibility;
        try {
            await api.ready;
            const saved = await api.update({ learningMode: style === "standard" ? "standard" : "accessible", narrationEnabled: style === "voice", interactionLanguage: language });
            show(saved);
            if (style === "voice") say("Saved. Press any key on any page to start a voice call: the assistant talks with you and uses the site for you.", "تم الحفظ. اضغط أي مفتاح في أي صفحة لتبدأ مكالمة صوتية: المساعد يتكلم معك ويستخدم الموقع عنك.");
            else if (style === "special") say("Saved. Low-vision mode is on: larger text and stronger contrast on every page.", "تم الحفظ. وضع ضعيف البصر مفعّل: خط أكبر وتباين أقوى في كل الصفحات.");
            else say("Saved. Standard learning is on.", "تم الحفظ. التعلّم العادي مفعّل.");
        } catch (error) {
            say(error.message === "draft_open" ? "Save your code draft first, then try again." : "Your choice could not be saved. Try again.", error.message === "draft_open" ? "احفظ مسودة الكود أولاً ثم حاول مجدداً." : "تعذّر حفظ اختيارك. حاول مجدداً.", true);
        }
    });
    Promise.resolve(window.cmAccessibility?.ready).then(() => {
        const api = window.cmAccessibility; if (!api?.confirmed()) return;
        const prefs = api.preferences(); show(prefs);
        // First visit: the question is the first thing a screen reader user hears.
        if (prefs.revision === 0) document.getElementById("learning-accessibility-title")?.focus();
    });
})();
