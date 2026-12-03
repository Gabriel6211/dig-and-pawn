import type Phaser from 'phaser';
import { px } from '../scenes/layout';
import { paletteColor as C } from '../ui/colors';

/** How far the handle reaches above the bag, in design pixels. */
export const SATCHEL_HANDLE = 28;

/** Stitches: short dashes along a horizontal or vertical line. */
function stitches(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  length: number,
  unit: number,
  vertical = false,
): void {
  g.fillStyle(C('w'));
  for (let at = unit; at + 2 * unit < length; at += 5 * unit) {
    if (vertical) g.fillRect(x, y + at, unit, 3 * unit);
    else g.fillRect(x + at, y, 3 * unit, unit);
  }
}

/**
 * An open leather satchel (A15): a handle, a stitched flap with a brass clasp
 * across the top, and a dark lining below it for the pockets. The top-left of
 * the bag's body is (0, 0); the handle is above it. Sizes in game pixels.
 */
export function drawSatchel(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  flap: number,
  k: number,
): void {
  const line = px(4, k);
  const thin = px(2, k);
  const middle = Math.floor(width / 2);
  const rect = (
    color: Parameters<typeof C>[0],
    x: number,
    y: number,
    w: number,
    h: number,
  ) => g.fillStyle(C(color)).fillRect(x, y, w, h);
  /** A box with its corners cut off, so it looks soft. */
  const soft = (
    color: Parameters<typeof C>[0],
    x: number,
    y: number,
    w: number,
    h: number,
    cut: number,
  ) => {
    rect(color, x + cut, y, w - 2 * cut, h);
    rect(color, x, y + cut, w, h - 2 * cut);
  };

  // The handle: two posts and a bar.
  const rise = px(SATCHEL_HANDLE, k);
  const grip = px(110, k);
  const thick = px(16, k);
  const left = middle - grip;
  for (const [color, inset] of [
    ['o', 0],
    ['d', line],
  ] as const) {
    soft(
      color,
      left + inset,
      inset - rise,
      2 * grip - 2 * inset,
      thick - 2 * inset,
      inset ? 0 : line,
    );
    for (const x of [left, middle + grip - thick]) {
      rect(color, x + inset, inset - rise + line, thick - 2 * inset, rise);
    }
  }

  // Loops on the sides, the hard shadow and the body.
  const loopY = flap + px(36, k);
  for (const x of [-px(10, k), width - px(10, k)]) {
    soft('o', x, loopY, px(20, k), px(64, k), line);
    rect(
      'w',
      x + line,
      loopY + line,
      px(20, k) - 2 * line,
      px(64, k) - 2 * line,
    );
  }
  soft('o', px(8, k), px(8, k), width, height, 2 * line);
  soft('o', 0, 0, width, height, 2 * line);
  soft('d', line, line, width - 2 * line, height - 2 * line, 2 * line);
  rect('e', line, height - 4 * line, width - 2 * line, line);
  // The lining the pockets sit in.
  const rim = px(12, k);
  rect('o', rim, flap, width - 2 * rim, height - flap - rim - line);
  rect(
    'e',
    rim + thin,
    flap,
    width - 2 * rim - 2 * thin,
    height - flap - rim - line - thin,
  );

  // The flap, folded back across the top.
  rect('o', line, flap - thin, width - 2 * line, line + thin);
  rect('w', 2 * line + line, line, width - 6 * line, thin);
  stitches(g, rim, px(12, k), width - 2 * rim, thin);
  stitches(g, rim, flap - px(12, k), width - 2 * rim, thin);
  stitches(g, rim - thin * 2, px(16, k), flap - px(32, k), thin, true);
  stitches(g, width - rim + thin, px(16, k), flap - px(32, k), thin, true);

  // The brass clasp.
  const claspW = px(44, k);
  const claspH = px(28, k);
  const claspX = middle - Math.floor(claspW / 2);
  const claspY = flap - px(14, k);
  soft('o', claspX, claspY, claspW, claspH, thin);
  rect('O', claspX + thin, claspY + thin, claspW - 2 * thin, claspH - 2 * thin);
  rect('Y', claspX + thin, claspY + thin, claspW - 2 * thin, claspH - 4 * thin);
  rect('y', claspX + thin, claspY + thin, claspW - 2 * thin, thin);
  rect('o', middle - px(3, k), claspY + px(10, k), px(6, k), px(10, k));
}

/** One pocket in the lining; selected ones get a gold rim. */
export function drawPocket(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  filled: boolean,
  selected: boolean,
  k: number,
): void {
  const line = px(selected ? 4 : 2, k);
  const thin = px(2, k);
  g.fillStyle(C(selected ? 'Y' : 'o'));
  g.fillRect(x - line, y - line, size + 2 * line, size + 2 * line);
  g.fillStyle(C(filled ? 'o' : 'd')).fillRect(x, y, size, size);
  if (filled) return;
  // An empty pocket: its opening at the top and a stitched edge.
  g.fillStyle(C('o')).fillRect(x, y, size, px(8, k));
  g.fillStyle(C('w')).fillRect(x, y + px(8, k), size, thin);
  stitches(g, x, y + size - px(8, k), size, thin);
  stitches(g, x + px(6, k), y + px(14, k), size - px(22, k), thin, true);
  stitches(g, x + size - px(8, k), y + px(14, k), size - px(22, k), thin, true);
}
