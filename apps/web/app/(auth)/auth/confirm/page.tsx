import type { Metadata } from 'next';
import Link from 'next/link';
import { getCurrentUser } from '@/lib/auth';
import { ConfirmLinkForm } from '../../forms';

export const metadata: Metadata = { title: 'Confirm', referrer: 'no-referrer' };

/** Landing page for links in auth emails. The token is checked only when the button is pressed. */
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token_hash: tokenHash, type } = await searchParams;
  const valid = typeof tokenHash === 'string' && (type === 'email' || type === 'recovery');
  const signedIn = (await getCurrentUser()) !== null;
  return (
    <>
      <h1 className="text-2xl font-semibold">{type === 'recovery' ? 'Reset your password' : 'Confirm your email'}</h1>
      {signedIn ? (
        <p className="mt-2">
          You are already signed in. To use this link,{' '}
          <Link href="/settings" className="font-medium text-accent underline underline-offset-4">
            sign out under More
          </Link>{' '}
          and open the link from your email again.
        </p>
      ) : valid ? (
        <ConfirmLinkForm tokenHash={tokenHash} type={type} />
      ) : (
        <p className="mt-2">
          This link is incomplete. Open the link from your email again, or{' '}
          <Link href="/sign-in" className="font-medium text-accent underline underline-offset-4">
            go to sign in
          </Link>
          .
        </p>
      )}
    </>
  );
}
