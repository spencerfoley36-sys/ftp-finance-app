import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { serverEnv } from './lib/env';
import { AUTH_PAGES, PUBLIC_PAGES } from './lib/safe-next';
import { AUTH_COOKIE_OPTIONS } from './lib/supabase/cookie-options';

/**
 * Next.js 16 proxy (formerly middleware). On every page request it:
 * 1. refreshes the Supabase session and confirms it with getUser(), which asks Supabase Auth whether
 *    the session is still live, so 'sign out on all devices' and password changes take effect on the
 *    next request instead of when the access token expires (THREAT_MODEL T-08, decision TD-022);
 * 2. sends signed-out visitors to /sign-in and signed-in visitors away from sign-in pages;
 * 3. sets a nonce-based Content-Security-Policy and no-store caching (T-10, T-14).
 */
export async function proxy(request: NextRequest) {
  const { supabaseUrl, supabasePublishableKey } = serverEnv();
  const pendingCookies: { name: string; value: string; options: object }[] = [];
  const pendingHeaders: Record<string, string> = {};

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value, options } of cookiesToSet) {
          // Updates the request's Cookie header, so pages rendered for this request see the new tokens.
          request.cookies.set(name, value);
          pendingCookies.push({ name, value, options });
        }
        Object.assign(pendingHeaders, headers);
      },
    },
  });

  // Do not put code between client creation and getUser(): it is what refreshes an expired token.
  const { data } = await supabase.auth.getUser();
  const signedIn = Boolean(data.user?.id);
  const { pathname, search } = request.nextUrl;

  let response: NextResponse;
  if (!signedIn && !PUBLIC_PAGES.has(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = '/sign-in';
    url.search = '';
    if (pathname !== '/') url.searchParams.set('next', `${pathname}${search}`);
    response = NextResponse.redirect(url);
  } else if (signedIn && AUTH_PAGES.has(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    response = NextResponse.redirect(url);
  } else {
    const nonce = btoa(crypto.randomUUID());
    const csp = contentSecurityPolicy(nonce);
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('Content-Security-Policy', csp);
    response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set('Content-Security-Policy', csp);
  }

  for (const { name, value, options } of pendingCookies) response.cookies.set(name, value, options);
  for (const [key, value] of Object.entries(pendingHeaders)) response.headers.set(key, value);
  // Financial pages must never be cached by shared caches (THREAT_MODEL T-14).
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

function contentSecurityPolicy(nonce: string): string {
  const isDev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self'${isDev ? " 'unsafe-inline'" : ` 'nonce-${nonce}'`}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

export const config = {
  matcher: [
    {
      // No 'missing: prefetch' exclusion: those headers are client-controlled, so skipping them
      // would let any request bypass the session check (security review 2026-12-12).
      source: '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon.svg).*)',
    },
  ],
};
