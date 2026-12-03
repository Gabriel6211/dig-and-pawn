import type { PaletteKey } from '../art/palette';
import { paletteColor } from './colors';
import type { PixelIcon } from './shopTheme';

/** A detector on a 16x16 grid: handle top right, control box, coil bottom left. */
function detectorIcon(
  coilWidth: number,
  shaft: PaletteKey,
  coil: PaletteKey,
  light: PaletteKey,
): PixelIcon {
  const C = paletteColor;
  const rects: PixelIcon['rects'] = [];
  const add = (x: number, y: number, w: number, h: number, key: PaletteKey) =>
    rects.push([x, y, w, h, C(key)]);
  // Shaft: two wide, one step left for each row down.
  for (let i = 0; i < 10; i++) add(13 - i, 1 + i, 2, 1, i < 3 ? 'o' : shaft);
  add(4, 11, 2, 1, shaft);
  // Grip and control box.
  add(9, 4, 5, 3, 'o');
  add(10, 5, 3, 1, light);
  // Coil: a flat ring.
  const left = 5 - Math.floor(coilWidth / 2);
  add(left + 1, 11, coilWidth - 2, 1, 'o');
  add(left, 12, coilWidth, 2, 'o');
  add(left + 1, 14, coilWidth - 2, 1, 'o');
  add(left + 1, 12, coilWidth - 2, 1, light);
  add(left + 1, 13, coilWidth - 2, 1, coil);
  return { size: 16, rects };
}

/** By detector id (src/data/detectors.ts): the coil's width shows its range. */
export const DETECTOR_ICONS: Readonly<Record<string, PixelIcon>> = {
  rusty: detectorIcon(8, 'd', 'r', 'c'),
  wide: detectorIcon(11, '3', 'B', 'L'),
  deep: detectorIcon(6, '2', 'f', 'G'),
  pro: detectorIcon(10, '3', 'O', 'y'),
};
