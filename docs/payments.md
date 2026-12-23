# Payments: CliQ through JoPACC (sandbox)

CodeMentor AI takes CliQ payments through the JoPACC Open Banking gateway
(Payment Initiation Services, PIS v0.4.3). It is wired to the **sandbox**, so no real money moves.

## Where students pay
| What | Where | Price comes from |
|---|---|---|
| Premium plan (30 days) | Student → Plans & access → **Pay with CliQ** → `pages/student/checkout.html?plan=premium` | `JoPacc:PremiumMonthlyPrice` (3.000 JOD, same as the Plans page) |
| Paid platform-session booking | Student → My local requests → My platform bookings → **Pay with CliQ** → `checkout.html?booking=<id>` | The booking's own price in `PlatformBookings` |

Administrators see every payment in **Admin → Platform sessions → Payments** (`pages/admin/admin-payments.html`),
with filters by status and purpose.

These two places were chosen because they are the only paid things on the site: the Premium plan
and the platform sessions that have a fee. Free sessions show no Pay button.

## How a payment works
1. The browser only says what is being paid (`{ "purpose": "plan", "reference": "premium" }`
   or `{ "purpose": "booking", "reference": "<booking id>" }`). **The server sets the amount.** An amount sent by the
   browser is ignored.
2. The server saves a `Payments` row (Pending), then calls JoPACC `POST …/PIS/initiation` with a CliQ instruction
   (`DOMESTIC.CLIQ`, JOD, a unique `endToEnd` id `CMA…` and an `x-idempotency-key`).
3. The student approves the request in their bank app, then presses **Check status**. The page also checks every
   5–15 seconds for about 4 minutes. A check calls `GET …/PIS/initiation/{messageId}`.
4. Statuses: `Pending` → `Accepted`/`Confirmed` (paid) or `Rejected`; `Failed` means the gateway could not be
   reached. Only forward moves are allowed. A paid or rejected payment never changes again.
   - Bank codes `ACSC`, `ACCC`, `ACSP`, `ACWC`, "Accepted", "Completed" count as paid.
   - `RJCT` and "Cancelled" count as rejected.
   - Anything else (`RCVD`, `PDNG`, `ACTC`…) stays Pending.
5. Premium opens only for a paid payment, for `PremiumDays` (30) from the payment time.
   A paid booking shows "Paid with CliQ". The booking workflow itself (Pending → Confirmed by the admin) is unchanged.
6. One open payment per item: a second click within 30 minutes returns the same payment, so it is never charged twice.

## Safety
- **Sign-in and CSRF:** `/api/payments/*` needs a student session plus the CSRF header, like the rest of the API.
- **Rate limits:** 6 new payments per 10 minutes, and 30 status checks per 5 minutes.
- **Who can see a payment:** only its student, or an admin (`/api/admin/payments`). Anyone else gets 404.
- **Gateway errors:** they are logged and stored for admins (`LastError`). Students only see a friendly message.
- **Stored data:** only references and the gateway's answer, trimmed to 2,000 characters. No bank details are sent or stored.
- **Switched off or not set up:** with `JoPacc:Enabled = false` (the default in `appsettings.json`) or without the
  Payments table, the Pay buttons are hidden and everything works exactly as before.

## Settings (`appsettings.json` → `JoPacc`)
| Key | Meaning |
|---|---|
| `Enabled` | `false` by default, `true` in `appsettings.Development.json` |
| `BaseUrl`, `InitiationPath`, `ConfirmationPath` | Sandbox addresses (from the JoPACC sample project) |
| `TimeoutSeconds` | 15. The sandbox takes about 30 s to answer with an error, so a student never waits longer than 15 s |
| `PauseAfterFailureSeconds` | 120. After a timeout or a 5xx answer, new payments fail at once (marked Failed, friendly message) for 2 minutes instead of waiting again |
| `PremiumMonthlyPrice`, `PremiumDays` | 3.000 JOD, 30 days |
| `ExtraHeaders` | Optional headers if JoPACC issues an API key. Put the values in user-secrets, never in the repo: `dotnet user-secrets set "JoPacc:ExtraHeaders:x-api-key" "<key>" --project src/CodeMentorAI.Mvc` |

## Database
Migration `20261205183510_Payments` adds one table, `Payments`. It changes nothing else, and its checks cover
status, purpose, amount > 0, JOD only, and that only paid payments have a paid date.
Apply it with `dotnet ef database update --project src/CodeMentorAI.Mvc`, or with Update-Database in Visual Studio.

## Endpoints
| Method | Path | Who |
|---|---|---|
| GET | `/api/payments` | student: on/off, Premium price and state, own payments, paid booking ids |
| POST | `/api/payments/initiate` | student + CSRF: start a payment |
| GET | `/api/payments/{id}?refresh=true` | the payment's student: status (asks the bank while Pending) |
| GET | `/api/admin/payments?status=&purpose=` | admin: all payments and totals |
| GET | `/api/admin/payments/{id}?refresh=true` | admin: one payment |

## Sandbox test, 5 Dec 2026
- **Request:** `POST …/PIS/initiation` with headers `x-interactions-id` and `x-idempotency-key`, and the same body as the JoPACC sample.
- **Response:** after about 30 s, **HTTP 500** `{"code":"internal.server.error","desc":"Internal server error"}`.
- **Same result outside the site:** the identical request from curl (and from the sample project's own code path)
  gets the same answer. The problem is on the sandbox side, or it needs credentials the sample does not include
  (an API key, OAuth token or client certificate from the JoPACC developer portal).
- **How the site handles it:** the payment is marked `Failed` and the student sees "not answering, no money was taken".
- **When JoPACC answers:** no code change is needed. Add any key with user-secrets (see `ExtraHeaders`).

## Tests
`tests/CodeMentorAI.Mvc.Tests/PaymentsTests.cs` uses a fake gateway. It covers:
- the amount coming from the server;
- Premium opening only after acceptance, and the open payment being reused;
- owner and admin access only;
- booking price and ownership;
- gateway errors failing softly;
- payments being switched off;
- CSRF being required;
- status mapping and forward-only moves.

## PayPal (Sandbox)

Works like the PayPal plugin of the OKAZ nopCommerce store: PayPal's own buttons (PayPal, or a debit or credit card) on the checkout page, Orders v2 on the server.

1. `POST /api/payments/paypal/create` creates the order at the server's price. PayPal does not support JOD, so 3 JOD is charged as 4.23 USD (fixed rate 0.709). The payment is stored in JOD.
2. The student approves it in PayPal's window.
3. `POST /api/payments/paypal/{id}/capture` takes the payment. It counts as paid only when PayPal reports a completed capture with the same order, reference and amount.

- **Keys:** run `setup-paypal.cmd`. It checks the Sandbox Client ID and Secret and saves them in `%USERPROFILE%\.codementor\paypal.json`, outside the project. Without keys PayPal stays hidden and CliQ works as before. On a server use `PayPal__ClientId` and `PayPal__Secret`.
- **Sandbox only:** the address of PayPal's test server is fixed in `Payments/PayPalGateway.cs`.
- **No double payment:** an item that is already paid, or has a CliQ request waiting, cannot be captured.
- **Headers:** only the checkout page allows PayPal's scripts and window (`Auth/AuthMiddleware.cs`).
- **Tests:** `PayPalTests.cs`.
