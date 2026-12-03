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

/** A pixel arrow head going from (x, y) along the unit vector `way`. */
export function drawWay(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  way: { x: number; y: number },
  u: number,
): void {
  const dot = (along: number, across: number, size: number, color: number) => {
    const px = Math.round(x + way.x * along - way.y * across);
    const py = Math.round(y + way.y * along + way.x * across);
    const half = Math.floor(size / 2);
    g.fillStyle(color).fillRect(px - half, py - half, size, size);
  };
  const parts: [number, number][] = [
    [0, 0],
    [4, 0],
    [8, 0],
    [12, 0],
    [16, 0],
    [20, 0],
    [17, 3],
    [17, -3],
    [14, 6],
    [14, -6],
    [11, 9],
    [11, -9],
  ];
  for (const [a, c] of parts) dot(a * u, c * u, 5 * u, PAPER.border);
  for (const [a, c] of parts) dot(a * u, c * u, 3 * u, COLORS.gold);
}

/** Darkens the screen except `hole`. */
export function drawSpotlight(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  hole: Edges | null,
  alpha: number,
): void {
  g.fillStyle(COLORS.shade, alpha);
  if (!hole) {
    g.fillRect(0, 0, width, height);
    return;
  }
  g.fillRect(0, 0, width, hole.top);
  g.fillRect(0, hole.bottom, width, height - hole.bottom);
  g.fillRect(0, hole.top, hole.left, hole.bottom - hole.top);
  g.fillRect(hole.right, hole.top, width - hole.right, hole.bottom - hole.top);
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
