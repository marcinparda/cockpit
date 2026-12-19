import { useHasPermission } from '@cockpit-app/shared-react-data-access';
import { logoutAndRedirect } from '@cockpit-app/common-shared-data-access';

interface PermissionGuardProps {
  feature: string;
  action: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function PermissionGuard({
  feature,
  action,
  children,
  fallback = null,
}: PermissionGuardProps) {
  const { hasPermission, isLoading } = useHasPermission(feature, action);

  if (isLoading) return <>{fallback}</>;

  if (!hasPermission) {
    logoutAndRedirect();
    return null;
  }

  return <>{children}</>;
}
