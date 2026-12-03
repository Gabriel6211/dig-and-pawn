import type Phaser from 'phaser';
import { paletteColor } from '../ui/colors';
import {
  type ArtRect,
  DUSK_CLOUDS,
  DUSK_LANDMARKS,
  DUSK_SCATTER,
} from './duskBeachData';
import {
  foamReach,
  reflectionSway,
  seaGlint,
  twinkle,
  wrapCloud,
} from './duskMotion';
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
 * sand reach past it to the screen's edges. With a `time` (ms) it's drawn as
 * it looks at that moment (duskMotion.ts); without one it stands still.
 */
export function drawDuskBeach(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  k: number,
  time: number | null = null,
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
    for (const rect of rects) {
      const moved = time === null ? rect : moveRect(rect, time);
      if (!moved) continue;
      const [x, y, w, h, key] = moved;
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
      // The foam's edge: two blocks up, one down. The sea follows it up the sand.
      const y = (x / 16) % 3 === 0 ? 376 : 372;
      const reach = time === null ? 0 : foamReach(x / 16, time);
      if (reach > 0) draw([[x, 372, 16, y + reach - 372, 'd']], i * WIDTH);
      draw([[x, y + reach, 16, 8, 's']], i * WIDTH);
    }
  }
  for (const { speed, rects } of DUSK_CLOUDS) {
    const [baseX, , baseWidth] = rects[0];
    const home = left + baseX * s;
    const drift = time === null ? 0 : Math.round((time / 1000) * speed * s);
    const at = wrapCloud(home + drift, baseWidth * s, width);
    for (const [x, y, w, h, key] of rects) {
      g.fillStyle(paletteColor(key));
      g.fillRect(at + (x - baseX) * s, top + y * s, w * s, h * s);
    }
  }
  draw(DUSK_LANDMARKS, 0);
}

/** Where one of the art's rectangles is at `time`; null while it's hidden. */
function moveRect(rect: ArtRect, time: number): ArtRect | null {
  const [x, y, w, h, key] = rect;
  if (y < 120) return twinkle(rect, time); // stars
  if (y > 292 && y < 372 && key === 'r') return seaGlint(rect, time);
  // Only the reflection: the shovel's grip is in these rows too.
  if (y >= 300 && y < 368 && (key === 'Y' || key === 'k')) {
    return [x + reflectionSway(y, time), y, w, h, key];
  }
  if (y > 380 && key === 'y') return twinkle(rect, time); // gold sparkles
  return rect;
}
