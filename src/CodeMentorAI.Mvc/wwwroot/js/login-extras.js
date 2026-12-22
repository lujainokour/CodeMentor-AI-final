/* Login page extras: "Remember me" (keeps the email on this device only) and social buttons. */
(() => {
    "use strict";
    const KEY = "codementor-remembered-email";
    const form = document.getElementById("login-form") || document.getElementById("company-login-form");
    const email = document.getElementById("email");
    const remember = document.getElementById("remember-me");
    const message = document.getElementById("login-message");
    if (!form || !email || !remember) return;

    const store = {
        get() { try { return localStorage.getItem(KEY); } catch { return null; } },
        set(value) { try { localStorage.setItem(KEY, value); } catch { /* storage unavailable */ } },
        clear() { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } }
    };

    try { const fromHash = new URLSearchParams(location.hash.slice(1)).get("email"); if (fromHash && !email.value) email.value = fromHash; } catch { /* bad hash */ }
    const saved = store.get();
    if (saved && !email.value) {
        email.value = saved;
        remember.checked = true;
    }

    // Runs alongside login.js; never stores the password.
    form.addEventListener("submit", () => {
        const value = email.value.trim().toLowerCase();
        if (remember.checked && value) store.set(value);
        else if (!remember.checked) store.clear();
    });
    remember.addEventListener("change", () => { if (!remember.checked) store.clear(); });

    // Keep the login video playing all the time (no pause button, even with reduced-motion on).
    const video = document.querySelector(".lg-stage .auth-student-video");
    if (video) {
        video.muted = true;
        video.loop = true;
        const keepPlaying = () => { if (!document.hidden && video.paused) video.play().catch(() => {}); };
        video.addEventListener("pause", () => setTimeout(keepPlaying, 50));
        video.addEventListener("ended", keepPlaying);
        document.addEventListener("visibilitychange", keepPlaying);
        window.addEventListener("pageshow", keepPlaying);
        setTimeout(keepPlaying, 300);
    }

    document.querySelectorAll("[data-social]").forEach(button => {
        button.addEventListener("click", () => {
            if (!message) return;
            message.textContent = button.dataset.social + " sign-in is coming soon. Please use your email and password for now.";
            message.classList.remove("is-error");
        });
    });
})();
