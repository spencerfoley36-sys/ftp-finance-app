# Personal Finance App — Claude Code Agent Kit

A reusable Claude Code operating system for designing, building, testing, securing, and improving a long-term personal finance app.

## What this creates

This kit configures a small specialist team around one lead architect:

- **Finance Product Architect** — owns the product direction, architecture, sequence of work, and agent coordination.
- **Product & UX Designer** — turns real user needs into flows, wireframes, interaction specs, and accessible UI.
- **Full-Stack App Engineer** — implements the product in small, tested vertical slices.
- **Financial Domain Engineer** — owns money models, budget logic, debt schedules, savings goals, and scenario calculations.
- **Security & Privacy Reviewer** — challenges authentication, authorization, data handling, privacy, and threat models.
- **QA & Release Engineer** — builds test plans, validates calculations and user journeys, and blocks unsafe releases.

It also includes reusable skills for discovery, feature specification, UI design, financial calculations, secure implementation, delivery, QA/release, and session handoff.

**This is the development team and project-control layer. It is not the finished finance app.** It gives Claude Code a disciplined way to build the app over many sessions without losing the product direction.

## Install it

1. Create a new folder for the app, for example `money-command-center-app`.
2. Extract this ZIP into that folder. The `CLAUDE.md` and `.claude/` directory should be directly inside the project root.
3. Open a terminal in that project folder.
4. Initialize Git if this is a new repository: `git init`.
5. Start Claude Code from the project root: `claude`.
6. Paste the complete contents of `MASTER_BUILD_PROMPT.md` as your first request.

Do not place actual bank credentials, account numbers, tax documents, or other sensitive financial records in the repository or prompts. Use fictional data in development.

## Recommended default technical direction

Unless discovery identifies a stronger reason, begin with a responsive web app/PWA rather than trying to ship web, iOS, and Android simultaneously:

- TypeScript throughout.
- Next.js with React for the web application.
- PostgreSQL for relational financial data.
- Supabase Auth and Postgres are a reasonable starting option; use Row Level Security (RLS) and test both allowed and denied access paths.
- A consistent accessible component system and mobile-first design.
- Zod or an equivalent schema validator at trust boundaries.
- Vitest (or equivalent) for unit/domain tests and Playwright (or equivalent) for end-to-end tests.
- Database migrations checked into version control.

Treat these as defaults, not permanent commitments. Claude must verify current official documentation and supported versions before installing dependencies. Never select packages based solely on an old tutorial.

## How to operate the team

Use the lead agent (the regular Claude Code session) as the decision-maker. It should delegate specific reviews and design tasks to the specialist agents, reconcile disagreements, then implement in a single coherent plan. Specialists should not independently create competing architectures or make uncoordinated overlapping edits.

Useful requests after setup:

- `Run product discovery for the next release. Do not code yet.`
- `Use the feature-spec skill to define the debt payoff scenario feature.`
- `Use the UX designer and financial domain engineer to design the house-buying planner.`
- `Implement this approved feature as a complete vertical slice. Use the feature-delivery skill.`
- `Run security review and QA on the current branch. Do not fix anything until you report the findings.`
- `Use the session-handoff skill and leave the project ready for the next work session.`

## Project guardrails

- Never use floating-point arithmetic as the authoritative representation of money.
- Never let an LLM invent, estimate, or silently alter financial calculations.
- Never expose another user's or partner's financial data without explicit, granular authorization.
- Do not connect real financial institutions in the initial MVP.
- Do not claim the app is a financial advisor, tax professional, attorney, lender, or fiduciary.
- Do not call forecasts, projections, or affordability estimates guarantees.
- Do not mark work complete until tests and acceptance criteria pass.
- Do not deploy, migrate production data, incur paid services, or send user communications without explicit approval.

## Where project truth lives

Keep these files current:

- `docs/PRODUCT_VISION.md` — what the product is and who it serves.
- `docs/ROADMAP.md` — phased delivery order and scope boundaries.
- `docs/PROJECT_STATUS.md` — current state, latest decisions, blockers, and next tasks.
- `docs/TECHNICAL_DECISIONS.md` — architecture decisions and the reason behind them.
- `docs/FINANCIAL_DOMAIN.md` — financial concepts, calculation conventions, and assumptions.
- `docs/SECURITY_BASELINE.md` — privacy, security, and data-access requirements.

When a decision changes, update the relevant file. Do not rely on chat history as the only project memory.
