import { EmptyState } from './empty-state';

export default function HomePage() {
  return (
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
  );
}
