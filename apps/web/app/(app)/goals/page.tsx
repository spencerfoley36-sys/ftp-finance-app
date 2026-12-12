import type { Metadata } from 'next';
import { EmptyState } from '../empty-state';

export const metadata: Metadata = { title: 'Goals' };

export default function GoalsPage() {
  return (
    <EmptyState
      title="Goals"
      purpose="Save for an emergency fund, a planned expense or anything else, and see how much to set aside each month."
      action="Create a goal"
    />
  );
}
