/**
 * Returns a same-origin path to continue to after sign-in, or "/" when the value is missing or
 * could leave the site (open redirect, THREAT_MODEL T-11). Only plain absolute paths are allowed.
 */
export function safeNextPath(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  // Control characters and backslashes can be normalised into another host by some browsers.
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return '/';
  try {
    const url = new URL(value, 'http://placeholder.invalid');
    if (url.origin !== 'http://placeholder.invalid') return '/';
    if (AUTH_PAGES.has(url.pathname)) return '/';
    const path = `${url.pathname}${url.search}`;
    // Dot segments can normalise into a protocol-relative URL: '/.//evil.example' becomes '//evil.example'.
    return path.startsWith('//') ? '/' : path;
  } catch {
    return '/';
  }
}

/** Pages for signed-out visitors. A signed-in visitor is sent home from these. */
export const AUTH_PAGES = new Set(['/sign-in', '/sign-up', '/check-email', '/forgot-password']);

/** Pages anyone may open. Every other page needs a signed-in user. */
export const PUBLIC_PAGES = new Set([...AUTH_PAGES, '/auth/confirm', '/reset-password']);
