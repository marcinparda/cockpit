import type { AppShellNavItem } from '@cockpit-app/shared-react-ui';
import { CalendarDays, ClipboardList, Target } from 'lucide-react';

export const navItems: AppShellNavItem[] = [
  { to: '/', label: 'Year', icon: <Target className="h-5 w-5" /> },
  { to: '/month', label: 'Month', icon: <CalendarDays className="h-5 w-5" /> },
  {
    to: '/plan',
    label: 'Plan the year',
    icon: <ClipboardList className="h-5 w-5" />,
  },
];
