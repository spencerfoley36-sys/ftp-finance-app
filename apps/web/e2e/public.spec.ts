import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible } from './helpers';

/** Signed-out behaviour. Needs no database. */

const PROTECTED = ['/', '/money', '/accounts', '/goals', '/debt', '/settings', '/accounts/00000000-0000-0000-0000-000000000000'];

const AUTH_PAGES = [
  { path: '/sign-in', heading: 'Sign in' },
  { path: '/sign-up', heading: 'Create an account' },
  { path: '/forgot-password', heading: 'Reset your password' },
  { path: '/check-email', heading: 'Check your email' },
  { path: '/auth/confirm?token_hash=abcdef0123456789&type=email', heading: 'Confirm your email' },
  { path: '/auth/confirm', heading: 'Confirm your email' },
  { path: '/reset-password', heading: 'Choose a new password' },
];

for (const path of PROTECTED) {
  test(`signed-out visit to ${path} goes to sign-in and remembers the page`, async ({ page }) => {
    await page.goto(path);
    const url = new URL(page.url());
    expect(url.pathname).toBe('/sign-in');
    expect(url.searchParams.get('next')).toBe(path === '/' ? null : path);
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
    // The app's navigation and page content are never sent to a signed-out visitor.
    await expect(page.getByRole('navigation', { name: /Main/ })).toHaveCount(0);
  });
}

for (const route of AUTH_PAGES) {
  test(`${route.path} renders, is accessible and has no console errors`, async ({ page }) => {
    const errors = collectErrors(page);
    const response = await page.goto(route.path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();
    await expectAccessible(page);
    expect(errors).toEqual([]);
  });
}

test('the redirect to sign-in is not cacheable', async ({ request }) => {
  const res = await request.get('/debt', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()['location']).toBe('/sign-in?next=%2Fdebt');
  expect(res.headers()['cache-control']).toContain('no-store');
});

test('security headers are set', async ({ request }) => {
  const res = await request.get('/sign-in');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(h['content-security-policy']).not.toContain('unsafe-eval');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(h['strict-transport-security']).toContain('max-age=');
  expect(h['cache-control']).toContain('no-store');
  expect(h['x-powered-by']).toBeUndefined();
});

test('CSP nonce changes on every request', async ({ request }) => {
  const nonce = async () => /nonce-([^']+)/.exec((await request.get('/sign-in')).headers()['content-security-policy'] ?? '')?.[1];
  expect(await nonce()).not.toEqual(await nonce());
});

test('sign-in ignores a "next" value that points to another site', async ({ page }) => {
  for (const next of ['//evil.example', 'https://evil.example', '/.//evil.example', '/\\evil.example']) {
    await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
    await expect(page.locator('input[name="next"]')).toHaveValue('/');
  }
});

test('sign-up checks the form on the server and explains what to fix', async ({ page }) => {
  await page.goto('/sign-up');
  await page.getByLabel('Email').fill('not-an-email');
  await page.getByLabel('Password').fill('too short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Enter a valid email address, like name@example.com.')).toBeVisible();
  await expect(page.getByText(/Use at least 15 characters/)).toBeVisible();
  await expect(page.getByLabel('Password')).toHaveAttribute('aria-invalid', 'true');
  // The email is kept so the visitor does not retype it; the password is never echoed back.
  await expect(page.getByLabel('Email')).toHaveValue('not-an-email');
  await expect(page.getByLabel('Password')).toHaveValue('');
  await expectAccessible(page);
});

test('reset-password without an emailed link explains the link has expired', async ({ page }) => {
  await page.goto('/reset-password');
  await expect(page.getByText(/Your reset link has expired/)).toBeVisible();
  await expect(page.getByLabel('New password')).toHaveCount(0);
});

test('skip link is the first tab stop and moves focus to the main content', async ({ page }) => {
  await page.goto('/sign-in');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});

test('PWA manifest is served without signing in', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.status()).toBe(200);
  expect((await res.json()).display).toBe('standalone');
});
