import type Phaser from 'phaser';
import type { PaletteKey } from '../art/palette';
import type { GameState } from '../systems/state';
import { trackLevel } from '../systems/upgrades';
import { paletteColor } from '../ui/colors';

/**
 * The shop upgrades (P3) on the shop floor, so the shop visibly grows as you
 * buy them: an extra hanging lamp per Bright Lights level, red velvet on the
 * display cases, a glass cabinet right of the door and a cleaning bucket by
 * the counter. Placeholder rectangles until real art draws them. (Extra
 * Shelf already shows: each level adds a display case.)
 */

// Design pixels of the 960x540 safe area (ShopRoom.ts's numbers), scaled
// with `p` like the rest of the shop.
/** Outside the room's own two lamps (x 362, 598); the third hangs low under the sign. */
const LAMP_XS = [250, 710, 480];
const LAMP = { top: 6, cordBottom: 70, low: 84, width: 18, shade: 8, bulb: 3 };
const VELVET_HEIGHT = 4;
/** Right of the door (ends at x 860), standing on the floor (y 218). */
const CABINET = { x: 880, y: 150, width: 44, height: 68, base: 10 };
/** Right of the counter (ends at x 211), in front of the cases' feet. */
const BUCKET = { x: 216, y: 244, width: 24, height: 22 };

export interface DecorLayout {
  /** A design length at the shop's UI scale. */
  p: (length: number) => number;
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

  // Velvet Displays: red velvet along each owned case's top.
  if (trackLevel(state, 'velvet') > 0) {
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

  // Glass Cabinet: a glass case on a wooden base, a gold coin inside.
  if (trackLevel(state, 'cabinet') > 0) {
    const { x, y, width, height, base } = CABINET;
    const glass = height - base;
    box('C', x, y, width, glass);
    box('L', x + 2, y + 2, width - 4, glass - 4);
    box('W', x + 5, y + 5, 2, 14);
    box('Y', x + width / 2 - 5, y + glass / 2 - 5, 10, 10);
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
