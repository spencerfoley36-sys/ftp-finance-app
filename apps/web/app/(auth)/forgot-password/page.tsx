import type { Metadata } from 'next';
import { ForgotPasswordForm } from '../forms';

export const metadata: Metadata = { title: 'Reset your password' };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Reset your password</h1>
      <p className="mt-2 text-sm text-ink-muted">Enter the email you signed up with and we will send you a link.</p>
      <ForgotPasswordForm />
    </>
  );
}
