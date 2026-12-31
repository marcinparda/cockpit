/**
 * Colours that cannot come from a CSS class: the dice drawn on a canvas or in 3D, and the player colours,
 * which are data. Everything else in the "On the table" palette is a theme token in the App's stylesheet.
 */

export const INK = '#2b231a';
export const PAPER = '#f6efdf';
export const WHITE = '#fff';
export const BLACK = '#000';

/** The faces of the dice, shared by the 2D, canvas and 3D dice. */
export const DIE = {
  yellow: '#f2c230',
  red: '#d8402c',
  blue: '#3b7dd8',
  green: '#3f9a4d',
  ship: '#3b3b3b',
} as const;

/** The 3D dice scene. */
export const SCENE = {
  background: '#b9b4ac',
  sun: '#fff4e2',
  ambient: WHITE,
  dieBack: INK,
} as const;

/** The grain on a die face, drawn on its canvas. */
export const GRAIN = {
  dark: 'rgba(70,30,0,.07)',
  light: 'rgba(255,255,255,.09)',
} as const;

/** The colours a Turn timer player can pick. */
export const PLAYER_COLORS = [
  '#e11d48',
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#9333ea',
  '#0891b2',
  '#db2777',
  '#65a30d',
];
