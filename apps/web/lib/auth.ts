import { redirect } from 'next/navigation';
import { createClient } from './supabase/server';

export interface CurrentUser {
  readonly id: string;
  readonly email: string | null;
}

/**
 * The verified signed-in user, or null. Uses getClaims(), which validates the JWT signature,
 * never getSession() (THREAT_MODEL T-08).
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const email = typeof data.claims.email === 'string' ? data.claims.email : null;
  return { id: data.claims.sub, email };
}

/** Defence in depth behind proxy.ts: pages that need a user call this too. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in');
  return user;
}

/** Sign-in methods (object-form amr entries) that prove control of the inbox just now: an emailed recovery or confirmation link. */
const EMAIL_LINK_METHODS = new Set(['recovery', 'otp', 'magiclink', 'email/signup']);
/** The link must have been used in the last 30 minutes. */
const EMAIL_LINK_MAX_AGE_SECONDS = 30 * 60;

/**
 * The user, only if this session came from an emailed link. The reset-password page accepts
 * nothing else, so a borrowed signed-in browser cannot change the password there (T-11).
 */
export async function getEmailLinkUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  const amr: unknown[] = Array.isArray(claims.amr) ? claims.amr : [];
  const cutoff = Date.now() / 1000 - EMAIL_LINK_MAX_AGE_SECONDS;
  const fresh = amr.some((e) => {
    if (typeof e === 'string') return false; // no timestamp, so freshness cannot be proven
    const { method, timestamp } = (e ?? {}) as { method?: unknown; timestamp?: unknown };
    return typeof method === 'string' && EMAIL_LINK_METHODS.has(method) && typeof timestamp === 'number' && timestamp >= cutoff;
  });
  if (!fresh) return null;
  // Recovery never bypasses two-step sign-in (T-11): with a verified factor, require aal2.
  if (claims.aal !== 'aal2') {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    if (factors?.all?.some((f) => f.status === 'verified')) return null;
  }
  return { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : null };
}
