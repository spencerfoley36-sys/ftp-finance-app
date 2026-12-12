'use client';

import { useFormStatus } from 'react-dom';

/** Result of an auth server action, shown inline without leaving the page. */
export interface FormState {
  readonly errors?: Partial<Record<string, string>>;
  /** A message for the whole form, such as "Email or password is incorrect." */
  readonly message?: string;
  /** Non-secret values to put back in the form after an error. Passwords are never echoed. */
  readonly values?: { readonly email?: string };
}

export const EMPTY_FORM_STATE: FormState = {};

export function Field({
  name,
  label,
  type,
  autoComplete,
  hint,
  error,
  defaultValue,
}: {
  name: string;
  label: string;
  type: 'email' | 'password' | 'text';
  autoComplete: string;
  hint?: string;
  error?: string;
  defaultValue?: string;
}) {
  const hintId = hint ? `${name}-hint` : undefined;
  const errorId = error ? `${name}-error` : undefined;
  return (
    <div className="mt-4">
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      {hint ? (
        <p id={hintId} className="mt-1 text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      <input
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
        className="mt-1 block min-h-11 w-full rounded-md border border-line bg-surface px-3 text-base aria-invalid:border-red-700"
      />
      {error ? (
        <p id={errorId} className="mt-1 text-sm text-red-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FormMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
      {message}
    </p>
  );
}

export function SubmitButton({ children, pendingLabel }: { children: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className="mt-6 min-h-11 w-full rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-70"
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function Notice({ children }: { children: string }) {
  return (
    <p role="status" className="mb-4 rounded-md border border-line bg-accent-soft px-3 py-2 text-sm">
      {children}
    </p>
  );
}
