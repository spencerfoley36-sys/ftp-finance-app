import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { serverEnv } from '../env';
import { AUTH_COOKIE_OPTIONS } from './cookie-options';

/**
 * Supabase client for server components, server actions and route handlers. It acts as the
 * signed-in user (their JWT from the request cookies), so Row Level Security always applies.
 * Create one per request; never share between requests.
 */
export async function createClient() {
  const { supabaseUrl, supabasePublishableKey } = serverEnv();
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl, supabasePublishableKey, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server components cannot set cookies. proxy.ts refreshes the session before rendering,
          // so a write attempted here is safe to skip.
        }
      },
    },
  });
}
