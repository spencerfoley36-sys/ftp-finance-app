import type { Metadata } from 'next';
import { SignUpForm } from '../forms';

export const metadata: Metadata = { title: 'Create an account' };

export default function SignUpPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Create an account</h1>
      <p className="mt-2 text-sm text-ink-muted">
        No bank connection needed. You choose what to enter, and only you can see it.
      </p>
      <SignUpForm />
    </>
  );
}
