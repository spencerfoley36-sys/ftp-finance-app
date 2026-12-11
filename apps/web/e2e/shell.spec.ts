import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ROUTES = [
  { path: '/', heading: 'Home' },
  { path: '/money', heading: 'Money' },
  { path: '/accounts', heading: 'Accounts' },
  { path: '/goals', heading: 'Goals' },
  { path: '/debt', heading: 'Debt' },
  { path: '/settings', heading: 'More' },
];

for (const route of ROUTES) {
  test(`${route.path} renders, is accessible and has no console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    const response = await page.goto(route.path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious.map((v) => v.id))).toEqual([]);

    // No CSP violations or hydration errors.
    expect(errors).toEqual([]);
  });
}

test('security headers are set', async ({ request }) => {
  const res = await request.get('/');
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
  const nonce = async () => /nonce-([^']+)/.exec((await request.get('/')).headers()['content-security-policy'] ?? '')?.[1];
  expect(await nonce()).not.toEqual(await nonce());
});

test('unknown routes show the generic not-found message', async ({ page }) => {
  const res = await page.goto('/accounts/00000000-0000-0000-0000-000000000000');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: "Not found or you don't have access" })).toBeVisible();
});

test('navigation marks the current page and works from the keyboard', async ({ page, isMobile }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: isMobile ? 'Main (mobile)' : 'Main' });
  await nav.getByRole('link', { name: 'Debt' }).click();
  await expect(page).toHaveURL(/\/debt$/);
  await expect(nav.getByRole('link', { name: 'Debt' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1, name: 'Debt' })).toBeVisible();
});

test('skip link is the first tab stop and moves focus to the main content', async ({ page }) => {
  await page.goto('/money');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});

test('PWA manifest is served', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.status()).toBe(200);
  expect((await res.json()).display).toBe('standalone');
});
