import { EmptyState } from '@cockpit-app/year-goals-ui';

export function PlanPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Plan the year</h1>
      <EmptyState
        title="No goals planned"
        description="Goals you write down for the year will be listed here."
      />
    </div>
  );
}
