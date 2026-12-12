import type { Metadata } from 'next';
import { EmptyState } from '../empty-state';

export const metadata: Metadata = { title: 'Debt' };

export default function DebtPage() {
  return (
    <EmptyState
      title="Debt"
      purpose="No debts added. If you have any, adding them lets you compare payoff plans side by side."
      action="Add a debt"
    />
  );
}
