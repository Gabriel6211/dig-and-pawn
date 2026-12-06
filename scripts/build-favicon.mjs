// Draws the browser-tab icon, public/favicon.png: a digging shovel, and the
// same shovel as the phone Home Screen icons (bottom of the file).
// Drawn at 16x16, the size of a tab icon, and saved at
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
  '....orrrrrro....',
  '....orrrrrro....',
  '.....ootboo.....',
  '......otbo......',
  '......otbo......',
  '......otbo......',
  '....oootbooo....',
  '...o55555444o...',
  '...o5W554443o...',
  '...o5W554443o...',
  '...o55554433o...',
  '....o555443o....',
  '.....o5543o.....',
  '......o43o......',
  '.......oo.......',
];

// Draws the icon at `scale` game pixels per icon pixel, with `pad` pixels of
// `background` around it (null = see-through). Home Screen icons must be
// opaque: iOS fills see-through pixels with black.
function drawIcon(scale, pad, background) {
  const size = ICON.length * scale + pad * 2;
  const rgba = new Uint8Array(size * size * 4);
  if (background) {
    const rgb = parseInt(background.slice(1), 16);
    for (let i = 0; i < size * size; i++) {
      rgba.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], i * 4);
    }
  }
  for (let y = 0; y < ICON.length * scale; y++) {
    for (let x = 0; x < ICON.length * scale; x++) {
      const key = ICON[Math.floor(y / scale)][Math.floor(x / scale)];
      if (key === CLEAR) continue;
      const rgb = parseInt(PALETTE[key].slice(1), 16);
      const at = ((y + pad) * size + x + pad) * 4;
      rgba.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], at);
    }
  }
  return encodePng(size, size, rgba);
}

writeFileSync(OUT, drawIcon(SCALE, 0, null));

// Home Screen icons (phones: Add to Home Screen opens the game fullscreen,
// see index.html and public/manifest.webmanifest). Whole-number scales keep
// the pixels square; the game's background colour fills the rest.
const BACKGROUND = '#14181c';
writeFileSync('public/apple-touch-icon.png', drawIcon(10, 10, BACKGROUND)); // 180
writeFileSync('public/icon-192.png', drawIcon(11, 8, BACKGROUND)); // 192
writeFileSync('public/icon-512.png', drawIcon(28, 32, BACKGROUND)); // 512
