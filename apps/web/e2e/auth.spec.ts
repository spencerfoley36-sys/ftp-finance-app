import { expect, test } from '@playwright/test';
import {
  AUTH_ENABLED,
  PASSWORD,
  collectErrors,
  createConfirmedUser,
  emailLink,
  expectAccessible,
  newEmail,
  signIn,
} from './helpers';

/**
 * Signed-in journeys against a local Supabase with synthetic users (CI runs these with E2E_AUTH=1).
 * Covers PRD M1: sign up, confirm email, sign in/out, reset password, protected routes, sessions.
 */
test.skip(!AUTH_ENABLED, 'Needs a local Supabase: set E2E_AUTH=1 (CI does).');

const APP_ROUTES = [
  { path: '/', heading: 'Home' },
  { path: '/money', heading: 'Money' },
  { path: '/accounts', heading: 'Accounts' },
  { path: '/goals', heading: 'Goals' },
  { path: '/debt', heading: 'Debt' },
  { path: '/settings', heading: 'More' },
];

test('sign up, confirm by email link, and land signed in', async ({ page, context }) => {
  const email = newEmail();
  await page.goto('/sign-up');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/check-email\?sent=confirm$/);
  // The address is never put in the URL.
  expect(page.url()).not.toContain('example.test');

  // Not confirmed yet: sign-in explains what to do.
  await signIn(page, email);
  await expect(page.getByRole('alert')).toHaveText(/confirm your email first/);

  const link = await emailLink(email, 'Confirm your email');
  expect(link).toMatch(/^http:\/\/localhost:3100\/auth\/confirm\?token_hash=[\w-]+&type=email$/);
  await page.goto(link);
  // Opening the link alone changes nothing (link scanners); the button confirms.
  expect((await context.cookies()).some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))).toBe(false);
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page).toHaveURL(/\/\?notice=welcome$/);
  await expect(page.getByRole('status')).toHaveText('Your email is confirmed. Welcome!');

  // Session cookies are HttpOnly and SameSite=Lax (TD-021).
  const authCookies = (await context.cookies()).filter((c) => c.name.startsWith('sb-'));
  expect(authCookies.length).toBeGreaterThan(0);
  for (const c of authCookies) {
    expect(c.httpOnly, c.name).toBe(true);
    expect(c.sameSite, c.name).toBe('Lax');
    expect(c.secure, c.name).toBe(true);
  }
  expect(await page.evaluate(() => document.cookie)).not.toContain('sb-');

  await page.goto('/settings');
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();

  // A confirmation link works once.
  await page.goto(link);
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page.getByRole('alert')).toHaveText(/expired or was already used/);
});

test('sign-up with an address that already has an account looks the same as a new one', async ({ page }) => {
  const email = await createConfirmedUser();
  await page.goto('/sign-up');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a different synthetic passphrase');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/check-email\?sent=confirm$/);
});

test('wrong password and unknown email get the same message', async ({ page }) => {
  const email = await createConfirmedUser();
  await signIn(page, email, 'wrong synthetic passphrase');
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
  await expect(page.getByLabel('Email')).toHaveValue(email);
  await expect(page.getByLabel('Password')).toHaveValue('');

  await signIn(page, newEmail(), PASSWORD);
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
});

test('signing in returns to the page that was asked for', async ({ page }) => {
  const email = await createConfirmedUser();
  await page.goto('/debt');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fdebt$/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/debt$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Debt' })).toBeVisible();
});

test('signed-in pages render, are accessible and navigable; sign-in pages send you home', async ({ page, isMobile }) => {
  const email = await createConfirmedUser();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/$/);
  const errors = collectErrors(page);

  for (const route of APP_ROUTES) {
    const response = await page.goto(route.path);
    expect(response?.status()).toBe(200);
    expect(response?.headers()['cache-control']).toContain('no-store');
    await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();
    await expectAccessible(page);
  }

  const nav = page.getByRole('navigation', { name: isMobile ? 'Main (mobile)' : 'Main' });
  await nav.getByRole('link', { name: 'Goals' }).click();
  await expect(page).toHaveURL(/\/goals$/);
  await expect(nav.getByRole('link', { name: 'Goals' })).toHaveAttribute('aria-current', 'page');

  for (const path of ['/sign-in', '/sign-up', '/forgot-password', '/check-email']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/$/);
  }

  const missing = await page.goto('/accounts/00000000-0000-0000-0000-000000000000');
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: "Not found or you don't have access" })).toBeVisible();
  expect(errors).toEqual([]);
});

test('sign out ends the session in this browser', async ({ page, context }) => {
  const email = await createConfirmedUser();
  await signIn(page, email);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in\?notice=signed-out$/);
  await expect(page.getByRole('status')).toHaveText('You are signed out.');
  expect((await context.cookies()).filter((c) => c.name.startsWith('sb-') && c.value !== '')).toEqual([]);
  await page.goto('/money');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fmoney$/);
});

test('sign out on all devices ends other sessions on their next request', async ({ page, browser }) => {
  const email = await createConfirmedUser();
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signIn(otherPage, email);
  await expect(otherPage).toHaveURL(/\/$/);

  await signIn(page, email);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Sign out on all devices' }).click();
  await expect(page).toHaveURL(/\/sign-in\?notice=signed-out-everywhere$/);

  // The other browser still holds an unexpired access token, but the server checks the session is live.
  await otherPage.goto('/money');
  await expect(otherPage).toHaveURL(/\/sign-in\?next=%2Fmoney$/);
  await other.close();
});

test('forgot password: emailed link, new password, other sessions end, old password stops working', async ({ page, browser }) => {
  const email = await createConfirmedUser();
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signIn(otherPage, email);
  await expect(otherPage).toHaveURL(/\/$/);

  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page).toHaveURL(/\/check-email\?sent=reset$/);
  await expect(page.getByText(/If an account uses that address/)).toBeVisible();

  const link = await emailLink(email, 'Reset your password');
  expect(link).toMatch(/type=recovery$/);
  await page.goto(link);
  await page.getByRole('button', { name: 'Continue to reset password' }).click();
  await expect(page).toHaveURL(/\/reset-password$/);

  const newPassword = 'another synthetic passphrase two';
  await page.getByLabel('New password').fill(newPassword);
  await page.getByLabel('Type it again').fill('mismatched synthetic passphrase');
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page.getByText('The two passwords do not match.')).toBeVisible();

  await page.getByLabel('New password').fill(newPassword);
  await page.getByLabel('Type it again').fill(newPassword);
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page).toHaveURL(/\/\?notice=password-updated$/);

  await otherPage.goto('/settings');
  await expect(otherPage).toHaveURL(/\/sign-in/);
  await other.close();

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await signIn(page, email, PASSWORD);
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
  await signIn(page, email, newPassword);
  await expect(page).toHaveURL(/\/$/);
});

test('forgot password for an unknown address looks the same as for a real one', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(newEmail());
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page).toHaveURL(/\/check-email\?sent=reset$/);
});

test('a password session cannot use the reset-password page', async ({ page }) => {
  const email = await createConfirmedUser();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/reset-password');
  await expect(page.getByText(/Your reset link has expired/)).toBeVisible();
  await expect(page.getByLabel('New password')).toHaveCount(0);
});

test('a request claiming to be a prefetch cannot skip the session check after sign-out everywhere', async ({ page, browser }) => {
  const email = await createConfirmedUser();
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signIn(otherPage, email);
  await expect(otherPage).toHaveURL(/\/$/);

  await signIn(page, email);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Sign out on all devices' }).click();
  await expect(page).toHaveURL(/\/sign-in/);

  const prefetchHeaders: Record<string, string>[] = [{ purpose: 'prefetch' }, { 'next-router-prefetch': '1' }];
  for (const headers of prefetchHeaders) {
    const res = await other.request.get('/settings', { headers, maxRedirects: 0 });
    expect(res.status(), JSON.stringify(headers)).toBe(307);
    expect(res.headers()['location']).toContain('/sign-in');
  }
  await other.close();
});

test('an emailed link cannot silently swap a signed-in person into another account', async ({ page, browser }) => {
  // B requests a reset; A (signed in) is tricked into opening B's link.
  const victim = await createConfirmedUser();
  const attacker = await createConfirmedUser();
  const attackerContext = await browser.newContext();
  const attackerPage = await attackerContext.newPage();
  await attackerPage.goto('/forgot-password');
  await attackerPage.getByLabel('Email').fill(attacker);
  await attackerPage.getByRole('button', { name: 'Send reset link' }).click();
  await expect(attackerPage).toHaveURL(/check-email/);
  const link = await emailLink(attacker, 'Reset your password');
  await attackerContext.close();

  await signIn(page, victim);
  await expect(page).toHaveURL(/\/$/);
  await page.goto(link);
  await expect(page.getByText(/You are already signed in/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Continue to reset password/ })).toHaveCount(0);
  await page.goto('/settings');
  await expect(page.getByText(`Signed in as ${victim}`)).toBeVisible();
});
