import { Timer } from 'lucide-react';
import type { HelperCard } from '@cockpit-app/meeple-ui';

/**
 * The helpers on the home screen, in order. Adding a helper means adding one entry here
 * (and its route in the App's router). A helper that isn't built isn't listed.
 */
export const helpers: HelperCard[] = [
  {
    to: '/timer',
    title: 'Turn timer',
    description: 'A clock per player',
    icon: <Timer className="h-6 w-6" aria-hidden />,
  },
];
