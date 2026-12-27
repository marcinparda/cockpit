export type DiceGameKind = 'catan' | 'two-dice';

/** What the players chose before the game. */
export interface DiceSetup {
  game: DiceGameKind;
  /** Cities & Knights: adds the event die (Catan only). */
  citiesKnights: boolean;
  /** Fair dice are the default; off means ordinary random dice. */
  fair: boolean;
}

/** The event die's faces: a ship, or a gate in one of three colours. */
export type EventFace = 'ship' | 'yellow' | 'blue' | 'green';

export interface DiceRoll {
  yellow: number;
  red: number;
  event: EventFace | null;
}

export const EVENT_LABELS: Record<EventFace, string> = {
  ship: 'Ship',
  yellow: 'Yellow gate',
  blue: 'Blue gate',
  green: 'Green gate',
};

export const sumOf = (roll: DiceRoll) => roll.yellow + roll.red;

/** How the dice are drawn when thrown in 3D. */
export type DieStyle = 'wood' | 'resin' | 'ink';

export const DIE_STYLES: { id: DieStyle; label: string }[] = [
  { id: 'wood', label: 'Wood' },
  { id: 'resin', label: 'Resin' },
  { id: 'ink', label: 'Ink' },
];

export const DEFAULT_DIE_STYLE: DieStyle = 'wood';
