# Information Architecture

**Status:** Accepted for MVP (Phase 1). Owner: Finance Product Architect. Source: ux-product-designer discovery, reconciled with the financial and security specs.
**Last updated:** 2026-12-10

All user types and behaviours below are **hypotheses** until validated (see PRODUCT_REQUIREMENTS.md §2 and §9).

---

## 1. Navigation

### Mobile (bottom bar, 5 items)
| Item | Contains |
|---|---|
| **Home** | Dashboard, next actions |
| **Money** | Month overview (cash flow), budget, transactions, recurring items, categories |
| **Goals** | Savings goals, emergency fund, sinking funds |
| **Debt** | Debt list, payoff planner, saved plan |
| **More** | Accounts, profile, security, preferences, export, delete, help, legal |

A global **+ Add** button (floating on mobile, top bar on desktop) opens a sheet: Expense · Income · Transfer · Account · Goal · Debt.

### Desktop (left sidebar)
Home · Money · **Accounts** (promoted to top level) · Goals · Debt — then Settings and Help pinned to the bottom.

### Rules
- Maximum depth of 3 levels (section → list → detail). Editors open as sheets/modals over the list on mobile, side panels on desktop.
- Every screen title states the period it covers when it shows period data ("December 2026").
- URLs are stable and shareable within the user's own session only; record IDs in URLs are opaque UUIDs and are always re-authorized server-side.

---

## 2. Screen map (MVP)

```
Auth
  Sign up · Verify email · Sign in · Forgot password · Reset password · MFA challenge
Onboarding (skippable after step 2)
  1 Currency (USD only at MVP, shown for transparency)
  2 Focus (budget / debt / save / see everything — multi-select, optional)
  3 Monthly take-home income (with "it varies" → typical + low month)
  4 Regular expenses quick-add (up to 5 chips: rent, utilities, phone, groceries, transport)
  → Dashboard
Home
  Dashboard
Money
  Month overview (cash flow: income, expenses, net; planned vs actual)
  Budget (categories: planned vs actual, remaining)
  Transactions (list, filter by month/account/category) → Transaction add/edit
  Recurring income & expenses → Recurring add/edit
  Categories manager
Accounts
  Accounts list (Cash · Savings · Credit cards · Loans · Other assets · Other liabilities)
  Account detail (balance history, "Update balance", transactions)
  Add/edit account
Goals
  Goals list → Goal detail (progress, contributions, projected date)
  Create goal (templates: Emergency fund · Sinking fund · Custom)
Debt
  Debt list (total owed, total minimums, focus debt)
  Debt detail (balance, APR, minimum, due day)
  Payoff planner (minimum-only / snowball / avalanche / custom order; extra monthly amount)
  Saved plan (month-by-month schedule, payoff date per debt, total interest — all Estimates)
More / Settings
  Profile · Security (password, MFA, active sessions, sign out everywhere)
  Preferences (budget month start day, number/date format)
  Export my data (CSV bundle)
  Delete my data / account
  Help & glossary · Privacy · Terms · "Not financial advice" disclaimer · About
```

---

## 3. Dashboard hierarchy

The dashboard answers, in order: **Where am I this month? What needs attention? What can I do next? How am I progressing?**

1. **This month, one line** — "Income $X · Spent $Y of $P planned · Left $Z", with month name and days remaining. Actual and planned figures are labelled as such.
2. **Next actions (max 3 cards)** — deterministic rules below, each with one button.
3. **Budget status** — the 3 categories closest to or over plan. Neutral wording ("$40 over plan").
4. **Savings goals** — up to 3 progress bars with projected month/year (tagged *Estimate*).
5. **Debt** — total owed, current focus debt, projected debt-free month for the saved plan (*Estimate*).
6. **Net position** — assets − liabilities, "based on what you've entered", with the oldest balance date shown.

### Next-action rules (deterministic, unit-tested, no AI text)
Evaluated in this fixed order; the first 3 that match are shown. Each card can be dismissed or snoozed for 7 days (stored per user).

| # | Condition | Card |
|---|---|---|
| 1 | No income recorded or planned | Add your income |
| 2 | Planned expenses > planned income this month | Review this month's plan |
| 3 | Any account balance older than 30 days | Update *[account]* balance |
| 4 | A debt is missing APR or minimum payment | Complete *[debt]* details |
| 5 | ≥1 debt and no saved payoff plan | Compare payoff plans |
| 6 | No emergency-fund goal | Start an emergency fund (user chooses the amount) |
| 7 | A category ≥ 90% used with > 7 days left in the month | Check *[category]* |
| 8 | A goal's projected date is later than its target date | Adjust *[goal]* |
| 9 | No transactions in the last 7 days (and the user has logged before) | Log recent spending |
| 10 | Fallback | Review your month |

The onboarding "focus" answer re-orders rules 4–6 (debt focus promotes 4–5, save focus promotes 6). It never hides a feature.

---

## 4. Journeys

### J1 — First session (target: useful dashboard in under 3 minutes)
Sign up → verify email → currency → focus → income → quick-add expenses → Dashboard shows this month's planned surplus/shortfall and next actions. "Setup 2 of 4" progress can be dismissed and is never a guilt meter.

### J2 — Debt plan
Debt tab → add debts (balance, APR, minimum, due day) → Payoff planner → enter extra monthly amount → compare minimum-only / snowball / avalanche / custom (payoff month, total interest, months saved) → save plan → dashboard shows focus debt and payoff month.

### J3 — Monthly budget
Money → Budget → planned amounts per category (pre-filled from recurring items) → during the month add transactions via + Add → budget shows actual vs planned → month end: unspent amounts **do not roll over** by default (see FINANCIAL_CALCULATION_SPEC §3.5).

### J4 — Savings goal
Goals → Emergency fund template → target amount (user's choice; helper shows "N months of essential expenses" = their own figures × N) → target date (optional) → app shows required monthly contribution or projected date → contributions logged as transfers into the linked savings account or as manual contributions.

### J5 — Recurring use (weekly)
Open app → dashboard → act on 1–3 next actions (update a balance, log spending) → leave. Designed for a 2-minute visit.

### J6 — Leave with my data
More → Export → CSV bundle (zip) downloads → More → Delete → re-authenticate → typed confirmation → account disabled immediately, hard-deleted per the retention schedule (DATA_MODEL §6).

---

## 5. States

| State | Rule |
|---|---|
| **First use / empty** | One sentence on what the screen is for + a primary button. Illustrations may show an example; never fake numbers mixed into the user's data. |
| **Insufficient data** | Projections show "Needs: APR, minimum payment" instead of a guessed number. |
| **Impossible result** | Payment ≤ monthly interest → "At this payment the balance won't go down." No infinite date. Horizon > 50 years → "More than 50 years." |
| **Single debt** | Planner hides strategy picker; compares minimum-only vs minimum + extra. |
| **Loading** | Skeletons; keep last data visible while refreshing. |
| **Field error** | Inline, plain language, keeps the typed value. |
| **Save failure** | "Couldn't save. Your entry is kept." + Retry. Never lose a form. |
| **Calculation error** | "We couldn't calculate this." Hide partial numbers; log an error code (no amounts). |
| **Offline (PWA)** | Read-only cached app shell + "You're offline" banner; add/edit disabled with explanation. Financial data is **not** cached to device storage in the MVP (THREAT_MODEL T-14). |
| **Session expired** | Re-auth modal, return to the same screen with the draft kept in memory. |
| **Not found / no access** | One generic message: "Not found or you don't have access." Never reveal that a record exists. |
| **Destructive action** | Soft delete with 10-second Undo for single records; typed confirmation + recent re-auth + "export first?" for account deletion. |
| **Success** | Toast; export confirms file name and contents. |

---

## 6. Interaction and content rules

- **Amounts:** `inputmode="decimal"`, currency prefix, accepts `1,234.5` and `1234.50`, formats on blur, max 2 decimals (USD), no user-typed negative sign. Server validates again.
- **Sign convention shown to users:** users pick a type (Income / Expense / Transfer) and always enter positive amounts. Income shows "+$50" with an icon and label; expenses show "$50"; minus signs appear only in net figures. Debts show as positive "owed".
- **Transfers** between the user's own accounts never count as income or spending. Credit-card purchases are expenses; the card payment is a transfer (one-time explainer).
- **Balances** are dated snapshots the user updates. If the user wants to reconcile, "Add adjustment" creates a visible balance-adjustment entry.
- **Estimates vs actuals:** every projection carries an *Estimate* tag and an *Assumptions* disclosure. Actuals carry "As of [date]". Projected dates show as month + year.
- **Language:** plain, non-judgmental. Glossary tooltips for APR, APY, minimum payment, net worth. Use "over plan by", never "overspent!".
- **Accessibility target:** WCAG 2.2 AA — 4.5:1 text contrast, 24px minimum target (44px preferred), full keyboard path, visible focus, `aria-live` for errors and toasts, charts paired with a table, no colour-only status, reflow at 320px / 200% zoom, `prefers-reduced-motion` respected, amounts read correctly by screen readers ("owed", "minus").

---

## 7. Phase 2–3 placement (reserved, not built)
- **Plan** tab (Phase 2) joins the nav between Goals and Debt: Home purchase planner, Family planner, Scenario compare, Timeline. On mobile, Accounts moves fully under More to keep 5 items.
- **Household** (Phase 3) appears as a space switcher at the top of the app ("Personal" / "Household"), with every shared record visibly badged. Personal is the default space.
