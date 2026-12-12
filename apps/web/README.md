# @ftp/web

Next.js app. All Supabase access is server-side with the signed-in user's session, so Row Level
Security always applies (docs/TECHNICAL_ARCHITECTURE.md §4–5).

## Environment (server-only)
| Name | What |
|---|---|
| `SUPABASE_URL` | Supabase API URL |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` key (falls back to the local anon key in CI) |
| `APP_ORIGIN` | This app's public origin, used for links in auth emails. Must be listed in Supabase `additional_redirect_urls` as `<origin>/auth/confirm`. |

See `.env.example`. Local Supabase needs Docker (blocker B-1 on the owner's PC); CI runs it.

## Commands
- `npm run dev` — dev server on :3000
- `npm test` — unit tests (Vitest)
- `npm run build && npm run e2e` — Playwright on a production build. Signed-out tests need no database.
  Signed-in tests run with `E2E_AUTH=1`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`,
  `SUPABASE_TEST_ADMIN_KEY` (local service key, used only by tests to create synthetic users) and
  `MAILPIT_URL` (local test mailbox).

## Auth flow (M1)
- `proxy.ts` refreshes the session and calls `getUser()` on every page request; signed-out visitors go to
  `/sign-in?next=…`, signed-in visitors are sent away from sign-in pages.
- Cookies are HttpOnly, SameSite=Lax, Secure in production (TD-021).
- Email links land on `/auth/confirm`, which verifies the token only when the button is pressed.
- `/reset-password` accepts only a session created from an emailed link in the last 30 minutes.
