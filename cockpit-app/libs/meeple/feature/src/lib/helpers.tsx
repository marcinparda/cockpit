import {
  DiceArt,
  HourglassArt,
  NarratorArt,
  SpyArt,
  type HelperObject,
} from '@cockpit-app/meeple-ui';

/**
 * The helpers lying on the mat of the home screen, in order. Adding a helper means adding
 * one entry here (its art and where it lies) and its route in the App's router. A helper
 * that isn't built isn't listed.
 */
export const helpers: HelperObject[] = [
  {
    to: '/timer',
    title: 'Turn timer',
    art: <HourglassArt />,
    x: 28,
    y: 30,
    size: 11,
    turn: -24,
  },
  {
    to: '/dice',
    title: 'Dice',
    art: <DiceArt />,
    x: 70,
    y: 52,
    size: 9,
    turn: 14,
  },
  {
    to: '/spy',
    title: 'Spy',
    art: <SpyArt />,
    x: 32,
    y: 68,
    size: 11,
    turn: 8,
  },
  {
    to: '/narrator',
    title: 'Narrator',
    art: <NarratorArt />,
    x: 68,
    y: 24,
    size: 9,
    turn: -8,
  },
];
