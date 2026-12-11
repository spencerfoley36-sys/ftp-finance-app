import type { ReactNode } from 'react';

/**
 * First-use state (IA §5): one sentence on what the screen is for and one primary action.
 * Never shows example numbers mixed with the user's data.
 */
export function EmptyState({
  title,
  purpose,
  action,
  note,
}: {
  title: string;
  purpose: string;
  action: string;
  note?: ReactNode;
}) {
  return (
    <section aria-labelledby="page-title" className="rounded-lg border border-line bg-surface p-6">
      <h1 id="page-title" className="text-2xl font-semibold">
        {title}
      </h1>
      <p className="mt-2 text-ink-muted">{purpose}</p>
      <button
        type="button"
        disabled
        aria-describedby="coming-soon"
        className="mt-4 min-h-11 rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-70"
      >
        {action}
      </button>
      <p id="coming-soon" className="mt-2 text-sm text-ink-muted">
        Available once sign-in is built.
      </p>
      {note ? <div className="mt-4 text-sm text-ink-muted">{note}</div> : null}
    </section>
  );
}
