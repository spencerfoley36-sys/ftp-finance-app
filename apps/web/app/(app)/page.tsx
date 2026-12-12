import { Notice } from '@/components/form';
import { EmptyState } from './empty-state';

const NOTICES: Record<string, string> = {
  welcome: 'Your email is confirmed. Welcome!',
  'password-updated': 'Your password is updated. You are signed out on your other devices.',
  'password-updated-others-failed':
    'Your password is updated, but we could not sign out your other devices. Use "Sign out on all devices" under More.',
};

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { notice } = await searchParams;
  const message = typeof notice === 'string' ? NOTICES[notice] : undefined;
  return (
    <>
      {message ? <Notice>{message}</Notice> : null}
      <EmptyState
        title="Home"
        purpose="See where you stand this month, what needs attention and your next useful step."
        action="Add your income"
        note={
          <p>
            This app is an educational planning tool, not financial advice. Projections are estimates based on the
            figures and assumptions you enter.
          </p>
        }
      />
    </>
  );
}
