import type { ReactNode } from 'react';

/** Calm, single-column frame for sign-in, sign-up and recovery pages. No app navigation. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <p className="mb-6 text-center text-base font-semibold">Money Command Center</p>
      <div className="rounded-lg border border-line bg-surface p-6">{children}</div>
      <p className="mt-6 text-center text-sm text-ink-muted">
        An educational planning tool, not a financial, tax, legal or investment adviser.
      </p>
    </main>
  );
}
