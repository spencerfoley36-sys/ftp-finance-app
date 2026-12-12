import type { Metadata } from 'next';
import { Notice } from '@/components/form';
import { safeNextPath } from '@/lib/safe-next';
import { SignInForm } from '../forms';

export const metadata: Metadata = { title: 'Sign in' };

const NOTICES: Record<string, string> = {
  'signed-out': 'You are signed out.',
  'signed-out-everywhere': 'You are signed out on every device.',
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const notice = typeof params.notice === 'string' ? NOTICES[params.notice] : undefined;
  return (
    <>
      {notice ? <Notice>{notice}</Notice> : null}
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <SignInForm next={safeNextPath(params.next)} />
    </>
  );
}
