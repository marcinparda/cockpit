import {
  sumOf,
  type DiceRoll,
  type DiceSetup,
  type EventFace,
} from '@cockpit-app/meeple-ui';

/**
 * The Dice helper's rolls, as plain data. Fair dice draw from a bag of the 36 ordered
 * combinations of both dice, without putting them back; ordinary dice are independent.
 */

export interface DiceGame {
  setup: DiceSetup;
  /** Indices 0..35 left in the bag: yellow = floor(i / 6) + 1, red = i % 6 + 1. */
  bag: number[];
  /** Indices 0..11 left in the event bag: face = EVENT_FACES[i % 6], so each face twice. */
  eventBag: number[];
  /** Newest first. */
  history: DiceRoll[];
  /** Times each sum came up: index 0 is a 2, index 10 is a 12. */
  counts: number[];
}

export const DEFAULT_SETUP: DiceSetup = {
  game: 'catan',
  citiesKnights: false,
  fair: true,
};

/** The sums 2 to 12. */
export const SUM_COUNT = 11;
export const BAG_SIZE = 36;
const BAG_RESET_AT = 12;
export const EVENT_BAG_SIZE = 12;
const EVENT_BAG_RESET_AT = 4;
const HISTORY_SIZE = 10;
const EVENT_FACES: EventFace[] = [
  'ship',
  'ship',
  'ship',
  'yellow',
  'blue',
  'green',
];

export function hasEventDie(setup: DiceSetup): boolean {
  return setup.game === 'catan' && setup.citiesKnights;
}

const fullBag = (size: number) => Array.from({ length: size }, (_, i) => i);

export function startDice(setup: DiceSetup): DiceGame {
  return {
    setup,
    bag: fullBag(BAG_SIZE),
    eventBag: fullBag(EVENT_BAG_SIZE),
    history: [],
    counts: Array(SUM_COUNT).fill(0),
  };
}

/** Takes one entry out of a bag; refills it when `resetAt` are left. */
function draw(
  bag: number[],
  size: number,
  resetAt: number,
  random: () => number,
): { value: number; bag: number[] } {
  const at = Math.min(bag.length - 1, Math.floor(random() * bag.length));
  const value = bag[at];
  const rest = bag.filter((_, i) => i !== at);
  return { value, bag: rest.length <= resetAt ? fullBag(size) : rest };
}

const die = (random: () => number) => Math.min(6, Math.floor(random() * 6) + 1);

/** The public roll: `random` returns a number in [0, 1), `Math.random` in the App. */
export function roll(game: DiceGame, random: () => number): DiceGame {
  const { setup } = game;
  let { bag, eventBag } = game;
  let yellow: number;
  let red: number;
  if (setup.fair) {
    const drawn = draw(bag, BAG_SIZE, BAG_RESET_AT, random);
    bag = drawn.bag;
    yellow = Math.floor(drawn.value / 6) + 1;
    red = (drawn.value % 6) + 1;
  } else {
    yellow = die(random);
    red = die(random);
  }
  let event: EventFace | null = null;
  if (hasEventDie(setup)) {
    if (setup.fair) {
      const drawn = draw(eventBag, EVENT_BAG_SIZE, EVENT_BAG_RESET_AT, random);
      eventBag = drawn.bag;
      event = EVENT_FACES[drawn.value % 6];
    } else {
      event = EVENT_FACES[Math.min(5, Math.floor(random() * 6))];
    }
  }
  const result: DiceRoll = { yellow, red, event };
  return {
    ...game,
    bag,
    eventBag,
    history: [result, ...game.history].slice(0, HISTORY_SIZE),
    counts: game.counts.map((c, i) => (i === sumOf(result) - 2 ? c + 1 : c)),
  };
}
