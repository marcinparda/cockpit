import { EmptyState } from '@cockpit-app/year-goals-ui';

export function MonthPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Month</h1>
      <EmptyState
        title="Nothing to fill in"
        description="Once the year has goals, you can record a whole month here."
      />
    </div>
  );
}
