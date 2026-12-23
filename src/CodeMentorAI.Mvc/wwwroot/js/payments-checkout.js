/* Checkout (CliQ through the JoPACC sandbox, or PayPal Sandbox).
   checkout.html?plan=premium          → Premium plan
   checkout.html?booking=<booking id>  → a paid platform-session booking
   The browser only says WHAT is being paid; the server sets the amount. Status is polled while the payment is pending. */
(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const params = new URLSearchParams(location.search);
    const order = params.get("booking") ? { purpose: "booking", reference: params.get("booking") } : { purpose: "plan", reference: (params.get("plan") || "premium").toLowerCase() };
    const state = { csrf: null, payment: null, timer: null, polls: 0 };
    const release = window.cmPageEntry?.hold?.() || (() => {});

    async function api(path, method = "GET", body) {
        const r = await fetch(path, {
            method, credentials: "same-origin", cache: "no-store",
            headers: { accept: "application/json", ...(body ? { "content-type": "application/json" } : {}), ...(method !== "GET" && state.csrf ? { "x-csrf-token": state.csrf } : {}) },
            body: body ? JSON.stringify(body) : undefined
        });
        const data = await r.json().catch(() => null);
        if (!r.ok) { const e = new Error(data?.error?.message || "Something went wrong. Please try again."); e.code = data?.error?.code; e.status = r.status; throw e; }
        return data;
    }
    const jod = n => `${Number(n).toFixed(3)} JOD`;

    function show(payment) {
        state.payment = payment;
        const box = $("pay-status"), badge = $("pay-badge");
        box.hidden = false;
        badge.textContent = payment.paid ? "Paid" : payment.status === "Pending" ? (payment.provider === "PayPal" ? "Waiting for PayPal" : "Waiting for your bank") : payment.status === "Rejected" ? "Not accepted" : "Not sent";
        badge.className = "pay-badge is-" + (payment.paid ? "paid" : payment.status.toLowerCase());
        $("pay-status-text").textContent = payment.message;
        $("pay-ref").textContent = payment.bank?.messageId ? `Reference: ${payment.bank.messageId}` : "";
        $("pay-amount").textContent = jod(payment.amount);
        const pending = payment.status === "Pending";
        // After 30 minutes a waiting CliQ request no longer blocks paying another way (same rule as the server).
        const created = Date.parse(/Z$|[+-]\d\d:\d\d$/.test(payment.createdAt) ? payment.createdAt : payment.createdAt + "Z");
        $("pay-paypal").hidden = !state.paypal || payment.paid || (pending && (payment.provider === "PayPal" || Date.now() - created < 30 * 60000));
        $("pay-check").hidden = !pending;
        $("pay-start").hidden = payment.paid || pending;
        $("pay-start").textContent = payment.status === "Failed" || payment.status === "Rejected" ? "Try again" : "Pay with CliQ";
        if (payment.paid) $("pay-back").textContent = order.purpose === "plan" ? "Back to plans" : "Back to my bookings";
        clearTimeout(state.timer);
        if (pending && state.polls < 20) state.timer = setTimeout(() => check(true), state.polls < 6 ? 5000 : 15000);   // gentle polling, stops after ~4 min
    }

    async function check(auto) {
        if (!state.payment) return;
        const button = $("pay-check"); if (!auto) { button.disabled = true; button.textContent = "Checking…"; }
        state.polls++;
        try { show(await api(`/api/payments/${encodeURIComponent(state.payment.id)}?refresh=true`)); }
        catch (e) { $("pay-status-text").textContent = e.message; }
        finally { button.disabled = false; button.textContent = "Check status"; }
    }

    async function start() {
        const button = $("pay-start"); button.disabled = true; button.textContent = "Sending to your bank…";
        $("pay-status").hidden = false; $("pay-badge").textContent = "Sending"; $("pay-badge").className = "pay-badge is-pending";
        $("pay-status-text").textContent = "Waiting for the bank (up to 15 seconds).";
        state.polls = 0;
        try { show(await api("/api/payments/initiate", "POST", order)); }
        catch (e) { $("pay-badge").textContent = "Not sent"; $("pay-badge").className = "pay-badge is-failed"; $("pay-status-text").textContent = e.message; button.textContent = "Try again"; }
        finally { button.disabled = false; }
    }

    function say(badge, text, kind) {
        $("pay-status").hidden = false; $("pay-badge").textContent = badge; $("pay-badge").className = "pay-badge is-" + kind; $("pay-status-text").textContent = text; $("pay-ref").textContent = "";
    }

    // PayPal's own buttons: the server creates the order at its price, the student approves it at PayPal, the server takes the payment.
    async function setUpPayPal(amount) {
        const p = await api("/api/payments/paypal?jod=" + encodeURIComponent(amount));
        if (!p.enabled) return;
        await new Promise((ok, fail) => {
            const s = document.createElement("script");
            s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(p.clientId)}&currency=${p.currency}&intent=capture&components=buttons&enable-funding=card`;
            s.onload = ok; s.onerror = () => fail(new Error("PayPal could not be loaded. Check the internet connection and reload the page."));
            document.head.append(s);
        });
        $("pay-usd").textContent = `$${p.usd}`;
        state.paypal = true;
        $("pay-method").textContent = state.cliq ? "CliQ or PayPal" : "PayPal";
        $("pay-gateway").hidden = true;
        $("pay-paypal").hidden = false;   // shown first: PayPal measures the space for its buttons
        if (state.payment) show(state.payment);
        let id = null, problem = null;
        await window.paypal.Buttons({
            style: { layout: "vertical", shape: "pill", label: "pay" },
            createOrder: async () => {
                problem = null;
                try {
                    const o = await api("/api/payments/paypal/create", "POST", order);
                    id = o.id; $("pay-usd").textContent = `$${o.usd}`; return o.orderId;
                } catch (e) { problem = e.message; throw e; }
            },
            onApprove: async (_, actions) => {
                say("Confirming", "Confirming your payment with PayPal…", "pending");
                try {
                    const payment = await api(`/api/payments/paypal/${encodeURIComponent(id)}/capture`, "POST", {});
                    if (payment.status === "Pending" && !payment.bank.instructionId) say("Not finished", "The payment could not be confirmed yet. Reload this page before you try again.", "failed");
                    else { state.polls = 0; show(payment); }
                } catch (e) {
                    say("Not paid", e.message, "failed");
                    if (e.code === "declined") return actions.restart();
                }
            },
            onCancel: () => say("Cancelled", "You closed PayPal. No money was taken. You can try again.", "failed"),
            onError: () => say("Not paid", problem || "Something went wrong with PayPal. Please try again.", "failed")
        }).render("#paypal-buttons");
    }

    async function init() {
        $("pay-back").href = order.purpose === "plan" ? "subscription.html" : "requests.html#platform-bookings";
        try {
            const status = await api("/api/auth/status"); state.csrf = status.csrfToken;
            const summary = await api("/api/payments");
            let amount = summary.premium.price;
            state.cliq = summary.enabled;
            if (order.purpose === "plan") {
                $("pay-item").textContent = "CodeMentor AI Premium";
                $("pay-item-sub").textContent = `${summary.premium.days} days of Premium access for every learning path.`;
                $("pay-amount").textContent = jod(summary.premium.price);
                if (summary.premium.active) { $("pay-status").hidden = false; $("pay-badge").textContent = "Active"; $("pay-badge").className = "pay-badge is-paid"; $("pay-status-text").textContent = `Premium is active until ${new Date(summary.premium.until).toLocaleDateString()}.`; $("pay-start").hidden = true; }
            } else {
                const booking = (await api("/api/platform/state"))?.bookings?.find(b => b.id === order.reference);
                $("pay-item").textContent = booking ? booking.sessionTitle : "Platform session booking";
                $("pay-item-sub").textContent = booking ? `${booking.requestedDate} · ${booking.requestedTime} · ${booking.status}` : "";
                amount = booking?.price || 0;
                $("pay-amount").textContent = booking ? jod(booking.price) : "–";
                if (summary.paidBookings.includes(order.reference)) { $("pay-status").hidden = false; $("pay-badge").textContent = "Paid"; $("pay-badge").className = "pay-badge is-paid"; $("pay-status-text").textContent = "This booking is already paid."; $("pay-start").hidden = true; }
            }
            const open = summary.payments.find(p => p.reference === order.reference && p.status === "Pending" && (p.provider !== "PayPal" || p.bank.instructionId));
            state.done = $("pay-start").hidden;
            if (open && !$("pay-start").hidden) show(open);
            if (!summary.enabled && summary.paypalEnabled) $("pay-cliq").hidden = true;
            else if (!summary.enabled) { $("pay-start").disabled = true; $("pay-status").hidden = false; $("pay-badge").textContent = "Off"; $("pay-badge").className = "pay-badge is-failed"; $("pay-status-text").textContent = "Online payment is switched off on this site."; }
            else $("pay-start").disabled = false;
            if (summary.paypalEnabled && !state.done && amount > 0) setUpPayPal(amount).catch(e => { if (!state.payment) say("PayPal is off", e.message, "failed"); });
        } catch (e) {
            $("pay-item").textContent = e.code === "payments_not_ready" ? "Online payment is not set up yet." : e.message;
        } finally {
            $("pay-layout").classList.remove("is-loading"); $("pay-layout").removeAttribute("aria-busy"); release();
        }
        $("pay-start").addEventListener("click", start);
        $("pay-check").addEventListener("click", () => check(false));
    }
    document.addEventListener("DOMContentLoaded", init);
})();
