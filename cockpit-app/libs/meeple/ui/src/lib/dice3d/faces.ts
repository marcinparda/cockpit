import type { DieStyle, EventFace } from '../diceShared';
import { BLACK, DIE, GRAIN, INK, PAPER, WHITE } from '../palette';

export type DieKind = 'yellow' | 'red' | 'event';
type Mode = 'color' | 'bump';

const GATE: Record<Exclude<EventFace, 'ship'>, string> = {
  yellow: DIE.yellow,
  blue: DIE.blue,
  green: DIE.green,
};
/** The same colours as the 2D dice. */
const DIE_COLOR: Record<DieKind, string> = {
  yellow: DIE.yellow,
  red: DIE.red,
  event: PAPER,
};

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
};

type Ctx = CanvasRenderingContext2D;

function drawShip(g: Ctx) {
  g.lineJoin = g.lineCap = 'round';
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(46, 160);
  g.quadraticCurveTo(128, 186, 212, 150);
  g.quadraticCurveTo(204, 206, 172, 212);
  g.lineTo(86, 212);
  g.quadraticCurveTo(56, 204, 46, 160);
  g.fill();
  g.fillRect(122, 40, 9, 130);
  g.beginPath();
  g.moveTo(131, 38);
  g.lineTo(170, 50);
  g.lineTo(131, 62);
  g.fill();
  g.beginPath();
  g.moveTo(74, 74);
  g.quadraticCurveTo(128, 88, 184, 74);
  g.quadraticCurveTo(206, 112, 188, 150);
  g.quadraticCurveTo(128, 162, 66, 150);
  g.quadraticCurveTo(90, 112, 74, 74);
  g.fill();
  g.strokeStyle = DIE_COLOR.event;
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(102, 96);
  g.lineTo(104, 138);
  g.moveTo(156, 96);
  g.lineTo(160, 138);
  g.moveTo(74, 188);
  g.lineTo(184, 188);
  g.stroke();
}

/** A gatehouse; the badge over the arch tells the gates apart without colour. */
function drawGate(g: Ctx, kind: Exclude<EventFace, 'ship'>) {
  g.fillStyle = GATE[kind];
  g.strokeStyle = INK;
  g.lineWidth = 9;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(48, 214);
  for (const [x, y] of [
    [48, 50],
    [80, 50],
    [80, 72],
    [112, 72],
    [112, 50],
    [144, 50],
    [144, 72],
    [176, 72],
    [176, 50],
    [208, 50],
    [208, 214],
  ] as const)
    g.lineTo(x, y);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(94, 214);
  g.lineTo(94, 182);
  g.arc(128, 182, 34, Math.PI, 0);
  g.lineTo(162, 214);
  g.fill();
  g.fillStyle = WHITE;
  g.beginPath();
  g.arc(128, 112, 30, 0, 7);
  g.fill();
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  if (kind === 'yellow') {
    g.arc(128, 112, 15, 0, 7);
    g.moveTo(134, 112);
    g.arc(128, 112, 6, 0, 7, true);
  }
  if (kind === 'blue') {
    for (const [i, [x, y]] of [
      [111, 125],
      [108, 100],
      [119, 109],
      [128, 95],
      [137, 109],
      [148, 100],
      [145, 125],
    ].entries())
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  if (kind === 'green') {
    for (const [i, [x, y]] of [
      [122, 95],
      [134, 95],
      [134, 107],
      [146, 127],
      [110, 127],
      [122, 107],
    ].entries())
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.fill('evenodd');
}

/**
 * One side of a die on a 256px canvas. `value` is a number 1-6 for the yellow and red dice
 * or an event face. In `bump` mode only the marks are drawn, as a height map.
 */
export function faceCanvas(
  kind: DieKind,
  value: number | EventFace,
  style: DieStyle,
  mode: Mode,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d') as Ctx;
  const bump = mode === 'bump';
  if (bump) {
    g.fillStyle = WHITE;
    g.fillRect(0, 0, 256, 256);
  } else {
    g.globalAlpha = style === 'resin' ? (kind === 'event' ? 0.94 : 0.82) : 1;
    g.fillStyle = DIE_COLOR[kind];
    g.fillRect(0, 0, 256, 256);
    if (style === 'wood')
      for (let i = 0; i < 46; i++) {
        g.strokeStyle = i % 3 ? GRAIN.dark : GRAIN.light;
        g.lineWidth = 1 + (i % 4);
        const y = i * 5.8;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(
          80,
          y + Math.sin(i) * 9,
          170,
          y - Math.cos(i * 2) * 9,
          256,
          y + 3,
        );
        g.stroke();
      }
    g.globalAlpha = 1;
  }
  if (kind === 'event') {
    if (bump) return c;
    g.save();
    g.translate(128, 128);
    g.scale(0.86, 0.86);
    g.translate(-128, -130);
    if (value === 'ship') drawShip(g);
    else drawGate(g, value as Exclude<EventFace, 'ship'>);
    g.restore();
    return c;
  }
  const mark = bump ? BLACK : kind === 'yellow' ? INK : WHITE;
  g.fillStyle = mark;
  if (style === 'ink') {
    g.strokeStyle = mark;
    g.lineWidth = 9;
    g.beginPath();
    if (kind === 'yellow') g.arc(128, 128, 88, 0, 7);
    else {
      g.moveTo(128, 22);
      g.lineTo(234, 128);
      g.lineTo(128, 234);
      g.lineTo(22, 128);
      g.closePath();
    }
    g.stroke();
    g.font = '128px Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(value), 128, 134);
    if (value === 6) g.fillRect(100, 184, 56, 8);
    return c;
  }
  for (const [x, y] of PIPS[value as number] ?? []) {
    g.beginPath();
    g.arc(128 + x * 58, 128 + y * 58, kind === 'yellow' ? 23 : 28, 0, 7);
    g.fill();
  }
  return c;
}
