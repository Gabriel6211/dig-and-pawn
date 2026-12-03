import type Phaser from 'phaser';
import type { Edges } from '../scenes/layout';
import { COLORS } from './colors';
import { PAPER } from './menuStyle';

/** The tutorial's drawings (R2), in game pixels; `u` is the size of one art pixel. */

const ARROW = 7;
/** How tall the arrow is, in art pixels. */
export const ARROW_HEIGHT = 8;

/** A pixel arrow whose tip is at (x, y), pointing up or down. */
export function drawArrow(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  dir: 'up' | 'down',
  u: number,
): void {
  const rows = [1, 3, 5, ARROW, 3, 3, 3];
  const row = (width: number, at: number, grow: number, color: number) => {
    const w = (width + grow) * u;
    const top = dir === 'up' ? y + at * u : y - (at + 1) * u;
    g.fillStyle(color).fillRect(Math.round(x - w / 2), top, w, u);
  };
  // Outline first: every row 1 px wider on both sides, plus one past the end.
  rows.forEach((w, i) => row(w, i, 2, PAPER.border));
  row(3, rows.length, 2, PAPER.border);
  rows.forEach((w, i) => row(w, i, 0, COLORS.gold));
}

/** An arrow going from (x, y) along the unit vector `way`. */
export function drawWay(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  way: { x: number; y: number },
  u: number,
): void {
  const shape = (color: number, grow: number) => {
    const g2 = grow * u;
    const parts: [number, number][] = [
      [-g2, -2 * u - g2],
      [11 * u - g2, -2 * u - g2],
      [11 * u - g2, -7 * u - 2 * g2],
      [20 * u + 1.6 * g2, 0],
      [11 * u - g2, 7 * u + 2 * g2],
      [11 * u - g2, 2 * u + g2],
      [-g2, 2 * u + g2],
    ];
    const points = parts.map(([along, across]) => ({
      x: x + way.x * along - way.y * across,
      y: y + way.y * along + way.x * across,
    }));
    g.fillStyle(color).fillPoints(points, true);
  };
  shape(PAPER.border, 1);
  shape(COLORS.gold, 0);
}

/** Darkens the screen except the holes. */
export function drawSpotlight(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  holes: readonly Edges[],
  alpha: number,
): void {
  // Cut into the cells the holes' edges make; cells in no hole are dark.
  const cuts = (max: number, edges: number[]) =>
    [...new Set([0, max, ...edges.filter((e) => e > 0 && e < max)])].sort(
      (one, other) => one - other,
    );
  const xs = cuts(
    width,
    holes.flatMap((h) => [h.left, h.right]),
  );
  const ys = cuts(
    height,
    holes.flatMap((h) => [h.top, h.bottom]),
  );
  g.fillStyle(COLORS.shade, alpha);
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < ys.length; j++) {
      const x = xs[i];
      const y = ys[j];
      const lit = holes.some(
        (h) => x >= h.left && x < h.right && y >= h.top && y < h.bottom,
      );
      if (!lit) g.fillRect(x, y, xs[i + 1] - x, ys[j + 1] - y);
    }
  }
}

/** A keyboard key; `down` = pressed. */
export function drawKey(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  size: number,
  u: number,
  down: boolean,
): void {
  const drop = down ? 0 : 2 * u;
  g.fillStyle(PAPER.border).fillRect(x, y, width, size + 2 * u);
  g.fillStyle(down ? COLORS.gold : PAPER.dashes);
  g.fillRect(x + u, y + u, width - 2 * u, size);
  g.fillStyle(down ? COLORS.gold : PAPER.face);
  g.fillRect(x + u, y + u, width - 2 * u, size - drop);
}

/** A ticked or empty box. */
export function drawTick(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  u: number,
  done: boolean,
): void {
  g.fillStyle(PAPER.value).fillRect(x, y, 8 * u, 8 * u);
  g.fillStyle(done ? 0x4f9a38 : PAPER.face);
  g.fillRect(x + u, y + u, 6 * u, 6 * u);
  if (!done) return;
  g.fillStyle(PAPER.face);
  for (const [tx, ty] of [
    [2, 4],
    [3, 5],
    [4, 4],
    [5, 3],
    [5, 2],
  ]) {
    g.fillRect(x + tx * u, y + ty * u, u, u);
  }
}

/** A pointing hand whose fingertip is at (x, y). */
export function drawHand(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  u: number,
): void {
  const rows = [
    '..x',
    '.xox',
    '.xox',
    '.xoxxx',
    '.xoxoxxx',
    'xxoooooox',
    'xoooooooox',
    'xxooooooox',
    '.xxooooox',
    '..xxxxxxx',
  ];
  rows.forEach((row, r) =>
    [...row].forEach((cell, c) => {
      if (cell === '.') return;
      g.fillStyle(cell === 'x' ? PAPER.border : 0xffffff);
      g.fillRect(Math.round(x) + (c - 2) * u, Math.round(y) + r * u, u, u);
    }),
  );
}
