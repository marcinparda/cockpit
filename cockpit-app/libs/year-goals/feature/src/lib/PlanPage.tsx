import { EmptyState } from '@cockpit-app/year-goals-ui';

export function PlanPage() {
  return (
    <div className="container mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">Plan the year</h1>
      <EmptyState
        title="No goals planned"
        description="Goals you write down for the year will be listed here."
      />
    </div>
  );
}
