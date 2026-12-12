import type { Metadata } from 'next';
import Link from 'next/link';
import { Notice } from '@/components/form';
import { requireUser } from '@/lib/auth';
import { signOut, signOutEverywhere } from '../actions';

export const metadata: Metadata = { title: 'More' };

const SECTIONS = [
  { label: 'Accounts', href: '/accounts', note: 'What you have and what you owe' },
  { label: 'Profile and preferences', note: 'Name, time zone, budget month' },
  { label: 'Two-step sign-in', note: 'Add an authenticator app' },
  { label: 'Export my data', note: 'Download everything as CSV files' },
  { label: 'Delete my data', note: 'Permanently remove your account' },
  { label: 'Help and glossary', note: 'APR, APY, minimum payment and more' },
] as const;

const button = 'min-h-11 rounded-md border border-line px-4 text-sm font-medium';

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const { notice } = await searchParams;
  return (
    <section aria-labelledby="page-title">
      {notice === 'sign-out-failed' ? <Notice>We could not sign you out. Please try again.</Notice> : null}
      <h1 id="page-title" className="text-2xl font-semibold">
        More
      </h1>
      <ul className="mt-4 divide-y divide-line rounded-lg border border-line bg-surface">
        {SECTIONS.map((s) => (
          <li key={s.label} className="px-4 py-3">
            {'href' in s ? (
              <Link href={s.href} className="font-medium text-accent underline-offset-4 hover:underline">
                {s.label}
              </Link>
            ) : (
              <span className="font-medium">{s.label}</span>
            )}
            <p className="text-sm text-ink-muted">
              {s.note}
              {'href' in s ? '' : ' (coming soon)'}
            </p>
          </li>
        ))}
      </ul>

      <section aria-labelledby="session-title" className="mt-6 rounded-lg border border-line bg-surface p-4">
        <h2 id="session-title" className="text-lg font-semibold">
          Sign-in
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Signed in as <span className="font-medium text-ink">{user.email ?? 'your account'}</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <form action={signOut}>
            <button type="submit" className={button}>
              Sign out
            </button>
          </form>
          <form action={signOutEverywhere}>
            <button type="submit" className={button} aria-describedby="everywhere-note">
              Sign out on all devices
            </button>
          </form>
        </div>
        <p id="everywhere-note" className="mt-2 text-sm text-ink-muted">
          Use this if you signed in on a shared or lost device.
        </p>
      </section>

      <p className="mt-6 text-sm text-ink-muted">
        This app is an educational planning tool, not a financial, tax, legal or investment adviser.
      </p>
    </section>
  );
}
