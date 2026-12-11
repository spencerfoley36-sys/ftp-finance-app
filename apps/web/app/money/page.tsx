import type { Metadata } from 'next';
import { EmptyState } from '../empty-state';

export const metadata: Metadata = { title: 'Money' };

export default function MoneyPage() {
  return (
    <EmptyState
      title="Money"
      purpose="Plan this month's spending by category and compare it with what you actually spend."
      action="Add an expense"
    />
  );
}
