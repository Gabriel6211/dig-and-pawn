import type Phaser from 'phaser';
import { paletteColor } from '../ui/colors';
import { type ArtRect, DUSK_LANDMARKS, DUSK_SCATTER } from './duskBeachData';
import type { PaletteKey } from './palette';

const WIDTH = 960;
const HEIGHT = 540;

/** Full-width bands: top y, height, colour. */
const BANDS: readonly [number, number, PaletteKey][] = [
  [0, 120, 'e'],
  [120, 64, 'p'],
  [184, 48, 'P'],
  [232, 32, 'k'],
  [264, 28, 't'],
  [292, 84, 'd'],
  [292, 4, 'r'],
  [376, 164, 't'],
  [380, 12, 'w'],
  [508, 32, 'w'],
];

/**
 * Draws the menus' dusk beach over a whole `width` x `height` screen. The art
 * is drawn at the step of 0.5 nearest the UI scale (every length in it is an
 * even number, so edges stay on whole pixels) and centred; the sky, sea and
 * sand reach past it to the screen's edges.
 */
export function drawDuskBeach(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  k: number,
): void {
  const s = Math.max(1, Math.round(2 * k) / 2);
  const left = Math.floor((width - WIDTH * s) / 2);
  const top = Math.floor((height - HEIGHT * s) / 2);
  g.clear();
  g.fillStyle(paletteColor('e')).fillRect(0, 0, width, height);
  const bottom = top + HEIGHT * s;
  if (bottom < height) {
    g.fillStyle(paletteColor('w'));
    g.fillRect(0, bottom, width, height - bottom);
  }
  for (const [y, h, key] of BANDS) {
    g.fillStyle(paletteColor(key)).fillRect(0, top + y * s, width, h * s);
  }
  const draw = (rects: readonly ArtRect[], shift: number) => {
    for (const [x, y, w, h, key] of rects) {
      const at = left + (x + shift) * s;
      if (at + w * s < 0 || at > width) continue;
      g.fillStyle(paletteColor(key)).fillRect(at, top + y * s, w * s, h * s);
    }
  };
  // Small details repeat to fill windows wider than the art.
  const repeats = Math.ceil(Math.max(0, left) / (WIDTH * s));
  for (let i = -repeats; i <= repeats; i++) {
    draw(DUSK_SCATTER, i * WIDTH);
    for (let x = 0; x < WIDTH; x += 16) {
      // The foam's edge: two blocks up, one down.
      const y = (x / 16) % 3 === 0 ? 376 : 372;
      draw([[x, y, 16, 8, 's']], i * WIDTH);
    }
  }
  draw(DUSK_LANDMARKS, 0);
}
