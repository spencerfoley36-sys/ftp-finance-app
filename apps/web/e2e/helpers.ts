import AxeBuilder from '@axe-core/playwright';
import { createClient } from '@supabase/supabase-js';
import { expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export async function expectAccessible(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious, JSON.stringify(serious.map((v) => v.id))).toEqual([]);
}

export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

/* ---------- Signed-in tests: synthetic users on a local Supabase only ---------- */

export const AUTH_ENABLED = process.env.E2E_AUTH === '1';
export const PASSWORD = 'synthetic test passphrase one';

export function newEmail(): string {
  return `e2e-${randomUUID()}@example.test`;
}

function admin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_TEST_ADMIN_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_TEST_ADMIN_KEY are required for signed-in e2e tests');
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error('Signed-in e2e tests only run against a local Supabase');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** A confirmed user created directly, for tests that are not about sign-up itself. */
export async function createConfirmedUser(password = PASSWORD): Promise<string> {
  const email = newEmail();
  const { error } = await admin().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  return email;
}

export async function signIn(page: Page, email: string, password = PASSWORD, path = '/sign-in') {
  await page.goto(path);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

/** The link from the newest email to this address with this subject, read from the local test mailbox. */
export async function emailLink(to: string, subject: string): Promise<string> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const search = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`);
    const { messages } = (await search.json()) as { messages?: { ID: string }[] };
    const id = messages?.[0]?.ID;
    if (id) {
      const message = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as { HTML: string };
      const href = /href="([^"]+)"/.exec(message.HTML)?.[1];
      if (!href) throw new Error('Email has no link');
      return href.replaceAll('&amp;', '&');
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No "${subject}" email arrived`);
}
