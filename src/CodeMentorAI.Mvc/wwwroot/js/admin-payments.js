/* Admin › Payments: list of CliQ payments (JoPACC sandbox) with status / purpose filters. Read-only. */
(() => {
    "use strict";
    const $ = id => document.getElementById(id);
    const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined && text !== null) n.textContent = text; if (cls) n.className = cls; return n; };
    const jod = n => `${Number(n || 0).toFixed(3)} JOD`;
    const release = window.cmPageEntry?.hold?.() || (() => {});

    async function load() {
        const q = new URLSearchParams(); if ($("apay-status").value) q.set("status", $("apay-status").value); if ($("apay-purpose").value) q.set("purpose", $("apay-purpose").value);
        const rows = $("apay-rows");
        try {
            const r = await fetch("/api/admin/payments?" + q, { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
            const data = await r.json().catch(() => null);
            if (!r.ok) throw new Error(data?.error?.code === "payments_not_ready" ? "Payments are not set up yet (the Payments table is missing — apply the Payments migration)." : data?.error?.message || "Payments could not be loaded.");
            const count = s => data.totals.byStatus.find(x => x.status === s)?.count || 0;
            $("apay-stats").replaceChildren(...[["All payments", data.totals.count], ["Paid (total)", jod(data.totals.paid)], ["Waiting", count("Pending")], ["Failed / rejected", count("Failed") + count("Rejected")]]
                .map(([label, value]) => { const c = el("div", undefined, "apay-stat"); c.append(el("p", label), el("strong", String(value))); return c; }));
            if (!data.enabled) $("apay-stats").append(el("p", "Online payment is switched off (JoPacc:Enabled = false). Students see their old flow.", "dashboard-footnote"));
            $("apay-count").textContent = `Showing ${data.payments.length} payment${data.payments.length === 1 ? "" : "s"}`;
            if (!data.payments.length) { rows.replaceChildren(Object.assign(el("tr"), { innerHTML: "" })); const td = el("td", "No payments yet.", "apay-empty"); td.colSpan = 6; rows.firstChild.append(td); return; }
            rows.replaceChildren(...data.payments.map(({ payment: p, student }) => {
                const tr = el("tr");
                const date = el("td", new Date(p.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }));
                const who = el("td", student.name); who.append(el("small", student.email));
                const what = el("td", p.purpose === "Plan" ? "Premium plan" : "Session booking"); what.append(el("small", p.description));
                const amount = el("td", jod(p.amount)); amount.append(el("small", p.method));
                const status = el("td"); status.append(el("span", p.paid ? "Paid" : p.status, "pay-badge is-" + p.status.toLowerCase()));
                if (p.gatewayStatus) status.append(el("small", (p.provider === "PayPal" ? "PayPal: " : "Bank: ") + p.gatewayStatus));
                if (p.lastError) status.append(el("small", p.lastError));
                const ref = el("td", p.bank.messageId || "—"); ref.append(el("small", p.bank.endToEnd));
                tr.append(date, who, what, amount, status, ref); return tr;
            }));
        } catch (e) {
            rows.replaceChildren(el("tr")); const td = el("td", e.message, "apay-empty"); td.colSpan = 6; rows.firstChild.append(td);
        }
    }
    document.addEventListener("DOMContentLoaded", async () => {
        $("apay-status").addEventListener("change", load); $("apay-purpose").addEventListener("change", load);
        try { await load(); } finally { release(); }
    });
})();
