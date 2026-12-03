// Draws the browser-tab icon, public/favicon.png: a gold coin half buried in
// sand ("dig" and "pawn"). Drawn at 16x16, the size of a tab icon, and saved at
// exactly 2x so it stays crisp on both normal (16 px) and Retina (32 px) screens.
//
// Run: npx tsx scripts/build-favicon.mjs (tsx, because the palette is TypeScript)

import { writeFileSync } from 'node:fs';
import { CLEAR, PALETTE } from '../src/art/palette.ts';
import { encodePng } from './png.mjs';

const OUT = 'public/favicon.png';
const SCALE = 2;
const ICON = [
  '.....oooooo.....',
  '...ooyyyyyyoo...',
  '..oWyyyddyyyYo..',
  '..oyyyddddyyYo..',
  '.oyyyYddYYYYYOo.',
  '.oyyYYddddYYYOo.',
  '.oyyYYYYddYYYOo.',
  '.oyyYYddddYYYOo.',
  '.oyYYYYddYYYYOo.',
  '.oyYYooooooYYOo.',
  '.ooossssssssooo.',
  'oossssssssssttoo',
  'osssstssssssttto',
  'ostsssssstssttbo',
  'otttttttttttbbbo',
  '.oooooooooooooo.',
];

const size = ICON.length * SCALE;
const rgba = new Uint8Array(size * size * 4);
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const key = ICON[Math.floor(y / SCALE)][Math.floor(x / SCALE)];
    if (key === CLEAR) continue;
    const rgb = parseInt(PALETTE[key].slice(1), 16);
    rgba.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], (y * size + x) * 4);
  }
}
writeFileSync(OUT, encodePng(size, size, rgba));
