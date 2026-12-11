import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'More' };

const SECTIONS = [
  { label: 'Accounts', href: '/accounts', note: 'What you have and what you owe' },
  { label: 'Profile and preferences', note: 'Name, time zone, budget month' },
  { label: 'Security', note: 'Password, two-step sign-in, active sessions' },
  { label: 'Export my data', note: 'Download everything as CSV files' },
  { label: 'Delete my data', note: 'Permanently remove your account' },
  { label: 'Help and glossary', note: 'APR, APY, minimum payment and more' },
] as const;

export default function SettingsPage() {
  return (
    <section aria-labelledby="page-title">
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
              {'href' in s ? '' : ' (coming with sign-in)'}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-ink-muted">
        This app is an educational planning tool, not a financial, tax, legal or investment adviser.
      </p>
    </section>
  );
}
