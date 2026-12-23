/* Plans page: adds "Pay with CliQ" to the Premium card when online payment is on (JoPACC sandbox).
   If payments are off, not set up or the server cannot be reached, the page stays exactly as before. */
(() => {
    "use strict";
    document.addEventListener("DOMContentLoaded", async () => {
        const anchor = document.getElementById("subscription-upgrade"); if (!anchor) return;
        try {
            const r = await fetch("/api/payments", { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
            if (!r.ok) return;
            const data = await r.json(); if (!data.enabled && !data.paypalEnabled) return;
            document.body.classList.add("cm-pay-enabled");   // real payment replaces the old local "Preview Premium access" button
            const box = document.createElement("div"); box.className = "pay-inline";
            if (data.premium.active) {
                const badge = document.createElement("span"); badge.className = "pay-badge is-paid";
                badge.textContent = "Premium paid · active until " + new Date(data.premium.until).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
                box.append(badge);
            } else {
                const pay = document.createElement("a"); pay.className = "button button-primary"; pay.href = "checkout.html?plan=premium";
                pay.textContent = `${!data.paypalEnabled ? "Pay with CliQ" : data.enabled ? "Pay with CliQ or PayPal" : "Pay with PayPal"} · ${Number(data.premium.price).toFixed(3)} JOD`;
                const note = document.createElement("span"); note.className = "pay-sandbox"; note.textContent = "Sandbox · no real money";
                box.append(pay, note);
            }
            anchor.before(box);
        } catch { /* payments are an extra: the old plan preview keeps working */ }
    });
})();
