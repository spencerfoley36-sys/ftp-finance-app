import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Check your email' };

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { sent } = await searchParams;
  const reset = sent === 'reset';
  return (
    <>
      <h1 className="text-2xl font-semibold">Check your email</h1>
      <p className="mt-2">
        {reset
          ? 'If an account uses that address, we have sent a link to choose a new password.'
          : 'We have sent a link to confirm your email address. Open it to finish creating your account.'}
      </p>
      <p className="mt-2 text-sm text-ink-muted">
        The link works once and expires in an hour. If nothing arrives in a few minutes, check your spam folder.
      </p>
      <p className="mt-4 text-sm">
        <Link href="/sign-in" className="font-medium text-accent underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
