import type { AppShellNavItem } from '@cockpit-app/shared-react-ui';
import { Home, Settings } from 'lucide-react';

export const navItems: AppShellNavItem[] = [
  { to: '/', label: 'Home', icon: <Home className="h-5 w-5" /> },
  {
    to: '/settings',
    label: 'Settings',
    icon: <Settings className="h-5 w-5" />,
  },
];
