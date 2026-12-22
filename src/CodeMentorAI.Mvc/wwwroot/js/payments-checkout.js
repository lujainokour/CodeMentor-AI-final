/* Checkout (CliQ through the JoPACC sandbox).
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
        badge.textContent = payment.paid ? "Paid" : payment.status === "Pending" ? "Waiting for your bank" : payment.status === "Rejected" ? "Not accepted" : "Not sent";
        badge.className = "pay-badge is-" + (payment.paid ? "paid" : payment.status.toLowerCase());
        $("pay-status-text").textContent = payment.message;
        $("pay-ref").textContent = payment.bank?.messageId ? `Reference: ${payment.bank.messageId}` : "";
        $("pay-amount").textContent = jod(payment.amount);
        const pending = payment.status === "Pending";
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

    async function init() {
        $("pay-back").href = order.purpose === "plan" ? "subscription.html" : "requests.html#platform-bookings";
        try {
            const status = await api("/api/auth/status"); state.csrf = status.csrfToken;
            const summary = await api("/api/payments");
            if (order.purpose === "plan") {
                $("pay-item").textContent = "CodeMentor AI Premium";
                $("pay-item-sub").textContent = `${summary.premium.days} days of Premium access for every learning path.`;
                $("pay-amount").textContent = jod(summary.premium.price);
                if (summary.premium.active) { $("pay-status").hidden = false; $("pay-badge").textContent = "Active"; $("pay-badge").className = "pay-badge is-paid"; $("pay-status-text").textContent = `Premium is active until ${new Date(summary.premium.until).toLocaleDateString()}.`; $("pay-start").hidden = true; }
            } else {
                const booking = (await api("/api/platform/state"))?.bookings?.find(b => b.id === order.reference);
                $("pay-item").textContent = booking ? booking.sessionTitle : "Platform session booking";
                $("pay-item-sub").textContent = booking ? `${booking.requestedDate} · ${booking.requestedTime} · ${booking.status}` : "";
                $("pay-amount").textContent = booking ? jod(booking.price) : "–";
                if (summary.paidBookings.includes(order.reference)) { $("pay-status").hidden = false; $("pay-badge").textContent = "Paid"; $("pay-badge").className = "pay-badge is-paid"; $("pay-status-text").textContent = "This booking is already paid."; $("pay-start").hidden = true; }
            }
            const open = summary.payments.find(p => p.reference === order.reference && p.status === "Pending");
            if (open && !$("pay-start").hidden) show(open);
            if (!summary.enabled) { $("pay-start").disabled = true; $("pay-status").hidden = false; $("pay-badge").textContent = "Off"; $("pay-badge").className = "pay-badge is-failed"; $("pay-status-text").textContent = "Online payment is switched off on this site."; }
            else $("pay-start").disabled = false;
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
