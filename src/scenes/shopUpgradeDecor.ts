import type Phaser from 'phaser';
import type { PaletteKey } from '../art/palette';
import type { GameState } from '../systems/state';
import { trackLevel } from '../systems/upgrades';
import { paletteColor } from '../ui/colors';

/**
 * The shop upgrades (P3) on the shop floor, so the shop visibly grows as you
 * buy them: a lamp per Bright Lights level, red velvet on the tables, a glass
 * cabinet by the door and a cleaning bucket in the corner. Placeholder
 * rectangles until A6's interior art draws them properly. (Extra Shelf
 * already shows: each level adds a table.)
 */

// Design pixels of the 960x540 safe area, scaled with `p` like the shop.
const LAMP_XS = [160, 440, 720];
const LAMP = { top: 40, cord: 12, width: 16, shade: 8, bulb: 4 };
const VELVET_HEIGHT = 4;
/** Between the last of 6 tables (ends at x 848) and the door (x 904). */
const CABINET = { x: 856, y: 96, width: 40, height: 48, base: 8 };
const BUCKET = { x: 24, y: 208, width: 24, height: 22 };

export interface DecorLayout {
  /** A design length at the shop's UI scale. */
  p: (length: number) => number;
  /** Each shelf's centre, in game pixels. */
  shelfXs: readonly number[];
  /** The tables' top edge and width, in design pixels. */
  tableY: number;
  tableWidth: number;
}

/** Draws every owned shop upgrade into `g` (cleared first). */
export function drawShopUpgrades(
  g: Phaser.GameObjects.Graphics,
  state: Readonly<GameState>,
  layout: DecorLayout,
): void {
  const { p } = layout;
  /** A rectangle in design pixels. */
  const box = (color: PaletteKey, x: number, y: number, w: number, h: number) =>
    g.fillStyle(paletteColor(color)).fillRect(p(x), p(y), p(w), p(h));
  g.clear();

  // Bright Lights: one hanging lamp per level.
  for (const x of LAMP_XS.slice(0, trackLevel(state, 'lights'))) {
    const shadeTop = LAMP.top + LAMP.cord;
    box('2', x - 1, LAMP.top, 2, LAMP.cord);
    box('O', x - LAMP.width / 2, shadeTop, LAMP.width, LAMP.shade);
    box('Y', x - LAMP.width / 2 + 2, shadeTop, LAMP.width - 4, LAMP.shade - 2);
    box('y', x - 4, shadeTop + LAMP.shade, 8, LAMP.bulb);
  }

  // Velvet Displays: a strip of red velvet along each table's top.
  if (trackLevel(state, 'velvet') > 0) {
    for (const centre of layout.shelfXs) {
      const left = centre - p(layout.tableWidth / 2);
      const top = p(layout.tableY);
      const width = p(layout.tableWidth);
      g.fillStyle(paletteColor('R')).fillRect(
        left,
        top,
        width,
        p(VELVET_HEIGHT),
      );
      g.fillStyle(paletteColor('E')).fillRect(left, top, width, p(1));
    }
  }

  // Glass Cabinet: a glass case on a wooden base, a gold coin inside.
  if (trackLevel(state, 'cabinet') > 0) {
    const { x, y, width, height, base } = CABINET;
    const glass = height - base;
    box('C', x, y, width, glass);
    box('L', x + 2, y + 2, width - 4, glass - 4);
    box('W', x + 5, y + 5, 2, 12);
    box('Y', x + width / 2 - 4, y + glass - 14, 8, 8);
    box('t', x - 2, y + glass, width + 4, base);
  }

  // Cleaning Station: a bucket of soapy water with a brush in it.
  if (trackLevel(state, 'cleaning') > 0) {
    const { x, y, width, height } = BUCKET;
    box('3', x, y, width, height);
    box('4', x + 2, y + 2, width - 4, height - 2);
    box('L', x + 2, y + 2, width - 4, 4);
    box('W', x + 4, y - 2, 4, 4);
    box('C', x + 12, y - 4, 4, 4);
    box('b', x + width - 6, y - 10, 2, 12);
  }
}
