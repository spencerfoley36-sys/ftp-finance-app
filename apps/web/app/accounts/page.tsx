import type { Metadata } from 'next';
import { EmptyState } from '../empty-state';

export const metadata: Metadata = { title: 'Accounts' };

export default function AccountsPage() {
  return (
    <EmptyState
      title="Accounts"
      purpose="Keep track of what you have and what you owe. No bank login needed: you enter and update balances yourself."
      action="Add an account"
    />
  );
}
