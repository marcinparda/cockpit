import { Link } from 'react-router-dom';
import { EmptyState } from '@cockpit-app/year-goals-ui';

export function YearPage() {
  return (
    <div className="container mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">Year</h1>
      <EmptyState
        title="No goals yet"
        description="The goals of the year will show here as cards with their progress."
        action={
          <Link to="/plan" className="text-sm underline">
            Plan the year
          </Link>
        }
      />
    </div>
  );
}
