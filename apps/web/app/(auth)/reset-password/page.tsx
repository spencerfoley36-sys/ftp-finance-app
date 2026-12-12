import type { Metadata } from 'next';
import Link from 'next/link';
import { getEmailLinkUser } from '@/lib/auth';
import { NewPasswordForm } from '../forms';

export const metadata: Metadata = { title: 'Choose a new password' };

export default async function ResetPasswordPage() {
  const user = await getEmailLinkUser();
  return (
    <>
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      {user ? (
        <>
          <p className="mt-2 text-sm text-ink-muted">Saving it signs you out on your other devices.</p>
          <NewPasswordForm />
        </>
      ) : (
        <p className="mt-2">
          Your reset link has expired or was not used here.{' '}
          <Link href="/forgot-password" className="font-medium text-accent underline underline-offset-4">
            Request a new one
          </Link>
          .
        </p>
      )}
    </>
  );
}
