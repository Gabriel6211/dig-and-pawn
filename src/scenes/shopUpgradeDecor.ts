import type Phaser from 'phaser';
import {
  CLEANING_STATION,
  CLEANING_STATION_SIZE,
} from '../art/cleaningStation';
import type { PaletteKey } from '../art/palette';
import { hasShopDecor } from '../systems/collection';
import type { GameState } from '../systems/state';
import { trackLevel } from '../systems/upgrades';
import { paletteColor } from '../ui/colors';

/**
 * The shop upgrades (P3) on the shop floor, so the shop visibly grows as you
 * buy them: an extra hanging lamp per Bright Lights level, red velvet on the
 * display cases and a cleaning station by the counter. The lamps and velvet
 * are placeholder rectangles until real art draws them. (Extra Shelf already shows: each level adds a
 * display case. The Glass Cabinet is drawn by GlassCabinet.ts.) Since P10
 * the velvet and the cabinet come from collection sets, not upgrades.
 */

// Design pixels of the 960x540 safe area (ShopRoom.ts's numbers), scaled
// with `p` like the rest of the shop.
/** Outside the room's own two lamps (x 362, 598); the third hangs low under the sign. */
const LAMP_XS = [250, 710, 480];
const LAMP = { top: 6, cordBottom: 70, low: 84, width: 18, shade: 8, bulb: 3 };
const VELVET_HEIGHT = 4;
/**
 * The cleaning station's base centre: in front of the counter (its front
 * ends at y 245), at its left end.
 */
const STATION_BASE = { x: 78, y: 256 };

export interface DecorLayout {
  /** A design length at the shop's UI scale. */
  p: (length: number) => number;
  /** Game pixels per art pixel: the customers' and the desk's pixel size. */
  unit: number;
  /** Each owned shelf's case centre, in game pixels. */
  shelfXs: readonly number[];
  /** The cases' top edge and width, in design pixels. */
  caseTop: number;
  caseWidth: number;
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

  // Bright Lights: one more hanging lamp per level.
  LAMP_XS.slice(0, trackLevel(state, 'lights')).forEach((x, i) => {
    const shadeTop = i === 2 ? LAMP.low : LAMP.cordBottom;
    box('o', x - 1, LAMP.top, 2, shadeTop - LAMP.top);
    box('t', x - LAMP.width / 2, shadeTop, LAMP.width, LAMP.shade);
    box('O', x - LAMP.width / 2, shadeTop, LAMP.width, 2);
    box('y', x - 4, shadeTop + LAMP.shade, 8, LAMP.bulb);
  });

  // Velvet Displays (Dress Uniform's set reward, P10): red velvet along each
  // owned case's top.
  if (hasShopDecor(state, 'velvet')) {
    for (const centre of layout.shelfXs) {
      const left = centre - p(layout.caseWidth / 2);
      const top = p(layout.caseTop);
      const width = p(layout.caseWidth);
      g.fillStyle(paletteColor('R')).fillRect(
        left,
        top,
        width,
        p(VELVET_HEIGHT),
      );
      g.fillStyle(paletteColor('E')).fillRect(left, top, width, p(1));
    }
  }

  // Cleaning Station: a bucket of suds with a brush, a rag and a sponge, in
  // the desk's pixel size, standing on the floor with a shadow under it.
  if (trackLevel(state, 'cleaning') > 0) {
    const { unit } = layout;
    const left = p(STATION_BASE.x) - (CLEANING_STATION_SIZE.width / 2) * unit;
    const top = p(STATION_BASE.y) - CLEANING_STATION_SIZE.height * unit;
    g.fillStyle(0x000000, 0.35).fillRect(
      left + 2 * unit,
      top + (CLEANING_STATION_SIZE.height - 1) * unit,
      (CLEANING_STATION_SIZE.width - 2) * unit,
      2 * unit,
    );
    for (const [x, y, w, h, color] of CLEANING_STATION) {
      g.fillStyle(color).fillRect(
        left + x * unit,
        top + y * unit,
        w * unit,
        h * unit,
      );
    }
  }
}
