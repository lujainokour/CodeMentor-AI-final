/* Password recovery against the server: request a reset link (forgot page) and set a new password from it (reset page).
   The token travels in the URL fragment (#token=...), so it is never sent to the server in a URL, logged, or leaked through Referer. */
(() => {
    "use strict";
    const message = document.getElementById("recovery-message");
    const say = (text, error = false) => { if (!message) return; message.textContent = text; message.classList.toggle("is-error", error); };

    async function post(path, body) {
        const response = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const wait = data?.error?.retryAfter ? ` Try again in about ${Math.ceil(data.error.retryAfter / 60)} minute(s).` : "";
            throw new Error((data?.error?.message || "Something went wrong. Try again.") + (data?.error?.code === "rate_limited" ? wait : ""));
        }
        return data;
    }

    const forgot = document.getElementById("forgot-form");
    if (forgot) {
        const email = document.getElementById("forgot-email");
        const submit = forgot.querySelector('button[type="submit"]');
        forgot.addEventListener("submit", async event => {
            event.preventDefault();
            if (submit.disabled) return;
            const value = email.value.trim();
            if (!value || email.validity.typeMismatch) { say("Enter a valid email address.", true); email.focus(); return; }
            submit.disabled = true;
            try {
                await post("/api/auth/forgot-password", { email: value });
                forgot.reset();
                say("If an account exists for that email, a reset link is on its way. Check your inbox and spam folder. The link expires in 30 minutes.");
            } catch (error) { say(error.message, true); }
            finally { submit.disabled = false; }
        });
    }

    const reset = document.getElementById("reset-form");
    if (reset) {
        const token = new URLSearchParams(location.hash.slice(1)).get("token") || "";
        if (location.hash) history.replaceState(null, "", location.pathname + location.search);   // keep the secret out of history and screenshots
        const first = document.getElementById("reset-password");
        const second = document.getElementById("reset-confirm");
        const submit = reset.querySelector('button[type="submit"]');
        const next = document.getElementById("recovery-next");
        const linkTo = (href, text) => { const a = document.createElement("a"); a.className = "button button-outline"; a.href = href; a.textContent = text; next.replaceChildren(a); };
        if (!token) { reset.hidden = true; say("This reset link is missing its token. Request a new one.", true); linkTo("forgot-password.html", "Request a new link"); }
        reset.addEventListener("submit", async event => {
            event.preventDefault();
            if (submit.disabled) return;
            if (first.value.length < 12) { say("Use at least 12 characters.", true); first.focus(); return; }
            if (first.value !== second.value) { say("The two passwords do not match.", true); second.focus(); return; }
            submit.disabled = true;
            try {
                await post("/api/auth/reset-password", { token, newPassword: first.value });
                reset.hidden = true;
                say("Your password was changed and every device was signed out.");
                linkTo("login.html", "Sign in");
            } catch (error) {
                say(error.message, true);
                if (/invalid or has expired/i.test(error.message)) { reset.hidden = true; linkTo("forgot-password.html", "Request a new link"); }
            } finally { submit.disabled = false; }
        });
    }
    const verify = document.getElementById("verify-root");
    if (verify) {
        const token = new URLSearchParams(location.hash.slice(1)).get("token") || "";
        if (location.hash) history.replaceState(null, "", location.pathname + location.search);
        const title = document.getElementById("recovery-title");
        const next = document.getElementById("recovery-next");
        const link = (href, text) => { const a = document.createElement("a"); a.className = "button button-outline"; a.href = href; a.textContent = text; next.replaceChildren(a); };
        (async () => {
            if (!token) { title.textContent = "Link incomplete"; say("This confirmation link is missing its token. Sign in to receive a new one.", true); link("login.html", "Sign in"); return; }
            try { await post("/api/auth/verify-email", { token }); title.textContent = "Email confirmed"; say("Your email is confirmed. You can sign in now."); link("login.html", "Sign in"); }
            catch (error) { title.textContent = "Link not valid"; say(error.message, true); link("login.html", "Sign in"); }
        })();
    }
})();
