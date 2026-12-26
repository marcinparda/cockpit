import {
  HelperTable,
  MeepleArt,
  type HelperObject,
} from '@cockpit-app/meeple-ui';
import { helpers } from './helpers';

const settingsObject: HelperObject = {
  to: '/settings',
  title: 'Settings',
  art: <MeepleArt />,
  x: 70,
  y: 86,
  size: 5,
  turn: -14,
};

export function HomePage() {
  return <HelperTable helpers={[...helpers, settingsObject]} />;
}
