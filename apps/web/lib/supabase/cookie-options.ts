import type { CookieOptionsWithName } from '@supabase/ssr';

/**
 * Auth cookies are HttpOnly: the app never uses a browser Supabase client, so page scripts have
 * no reason to read the session (THREAT_MODEL Q-S2, decision TD-021). SameSite=Lax blocks
 * cross-site POSTs; Secure is on in production builds (browsers accept Secure cookies on http://localhost).
 */
export const AUTH_COOKIE_OPTIONS: CookieOptionsWithName = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};
