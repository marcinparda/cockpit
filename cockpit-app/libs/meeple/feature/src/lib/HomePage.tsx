import { Settings } from 'lucide-react';
import { HelperGrid, type HelperCard } from '@cockpit-app/meeple-ui';
import { helpers } from './helpers';

const settingsCard: HelperCard = {
  to: '/settings',
  title: 'Settings',
  description: 'Sound and version',
  icon: <Settings className="h-6 w-6" aria-hidden />,
};

export function HomePage() {
  return <HelperGrid helpers={[...helpers, settingsCard]} />;
}
