import type { ReactElement } from 'react';
import { useHasPermission } from '@cockpit-app/shared-react-data-access';
import { LoadingFallback } from '@cockpit-app/shared-react-ui';
import { EmptyState } from '@cockpit-app/year-goals-ui';

interface YearGoalsGateProps {
  children: ReactElement;
}

/**
 * Lets in only a User who holds the Year Goals Permission. Unlike `PermissionGuard` it
 * doesn't log the User out: a logged-in User without the Permission is told so.
 */
export function YearGoalsGate({ children }: YearGoalsGateProps) {
  const { hasPermission, isLoading } = useHasPermission('year_goals', 'read');

  if (isLoading) return <LoadingFallback />;
  if (!hasPermission) {
    return (
      <main className="container mx-auto max-w-md px-4 py-6">
        <EmptyState
          title="No access"
          description="You have no access to Year Goals. Ask the owner of Cockpit to give it to you."
        />
      </main>
    );
  }
  return children;
}
