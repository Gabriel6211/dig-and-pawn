// Draws the beach tileset (A4) and writes public/assets/maps/tiles-beach.png.
//
//   node scripts/build-beach-tileset.mjs
//
// Every tile is 32x32 and uses only Endesga 32 colours (docs/ART.md). The tiles
// are drawn by the small functions below instead of by hand in an editor, so
// the same run always gives the same PNG. It also writes the tileset's
// definition (size, wave animations) into the beach map, so the map always
// matches the PNG. The map's layers are edited in Tiled and are left alone.
//
// Want to hand-paint a tile instead? Edit the PNG in Aseprite or LibreSprite
// and stop running this script, or it will paint over your change.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { encodePng } from './png.mjs';

const T = 32; // tile size in pixels
const COLS = 8;
const ROWS = 6;
const WIDTH = COLS * T;
const HEIGHT = ROWS * T;
const PNG_PATH = 'public/assets/maps/tiles-beach.png';
const MAP_PATH = 'public/assets/maps/beach.tmj';

/** Tile ids (position in the sheet, row by row from 0). Tiled's map data adds 1. */
export const TILE = {
  sand: [0, 1, 2, 3], // dry sand, four variations
  damp: 4, // dry sand above, wet sand below
  wet: [5, 6],
  shore: 8, // wet sand, foam, shallow water (animated: 8–11)
  shallow: 12, // animated: 12–15
  deep: 16, // animated: 16–19
  dropOff: 20, // shallow above, deep below (animated: 20–23)
  rockBig: [24, 25, 32, 33], // 2x2: top-left, top-right, bottom-left, bottom-right
  rockSmall: 26,
  log: [27, 28], // 2x1 driftwood
  shell: 29,
  starfish: 30,
  pebbles: 31,
  conch: 34,
  pier: [40, 41, 42], // left edge, middle, right edge (repeats downwards)
  pierEnd: [43, 44, 45], // last row: plank ends and posts into the water
};

/** Animated tiles: the first frame's id, and how long each of its 4 frames shows. */
const ANIMATED = [
  { id: TILE.shore, ms: 300 },
  { id: TILE.shallow, ms: 250 },
  { id: TILE.deep, ms: 300 },
  { id: TILE.dropOff, ms: 275 },
];
const FRAMES = 4;

// Endesga 32 colours used here (docs/ART.md has the full palette).
const C = {
  cream: 'ead4aa',
  sand: 'e4a672',
  tan: 'b86f50',
  brown: '733e39',
  dark: '3e2731',
  peach: 'e8b796',
  clay: 'c28569',
  white: 'ffffff',
  mist: 'c0cbdc',
  grey: '8b9bb4',
  slate: '5a6988',
  navy: '3a4466',
  cyan: '2ce8f5',
  blue: '0099db',
  deepBlue: '124e89',
  orange: 'f77622',
  yellow: 'feae34',
  rust: 'be4a2f',
  pink: 'f6757a',
  plum: 'b55088',
};

const pixels = new Uint8Array(WIDTH * HEIGHT * 4);

/** Seeded random numbers (mulberry32, like src/systems/rng.ts). */
function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gives `paint(x, y, colour)` for a block of tiles starting at tile `id`,
 * `w` tiles wide and `h` tall. Pixels outside the block are ignored.
 */
function region(id, w = 1, h = 1) {
  const ox = (id % COLS) * T;
  const oy = Math.floor(id / COLS) * T;
  return (x, y, colour) => {
    if (x < 0 || y < 0 || x >= w * T || y >= h * T) return;
    const i = ((oy + y) * WIDTH + ox + x) * 4;
    pixels[i] = parseInt(colour.slice(0, 2), 16);
    pixels[i + 1] = parseInt(colour.slice(2, 4), 16);
    pixels[i + 2] = parseInt(colour.slice(4, 6), 16);
    pixels[i + 3] = 255;
  };
}

/** A wavy line that repeats every 32 px, so neighbouring tiles join up. */
const wave = (x, amp, phase = 0) =>
  Math.round(amp * Math.sin((2 * Math.PI * x) / T + phase));

/** True if (x, y) is on the edge of a shape: inside, with a neighbour outside. */
const onEdge = (inside, x, y) =>
  !inside(x - 1, y) ||
  !inside(x + 1, y) ||
  !inside(x, y - 1) ||
  !inside(x, y + 1);

/**
 * Paints a cast shadow: where the shape, moved down-right by (dx, dy), covers
 * ground that the shape itself doesn't. Light comes from the top-left.
 */
function castShadow(paint, w, h, inside, dx, dy) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y) && inside(x - dx, y - dy)) paint(x, y, C.sand);
    }
  }
}

// ---------------------------------------------------------------- ground ---

/** A colour for sand at a pixel: the base with a sprinkle of darker grains. */
function grain(rand, base, specks) {
  const roll = rand();
  let sum = 0;
  for (const [colour, chance] of specks) {
    sum += chance;
    if (roll < sum) return colour;
  }
  return base;
}

const DRY = [
  [C.sand, 0.04],
  [C.clay, 0.008],
];
const WET = [
  [C.tan, 0.05],
  [C.cream, 0.01],
];

function drawSand(variant) {
  const paint = region(TILE.sand[variant]);
  const rand = rng(100 + variant);
  const specks =
    variant === 3
      ? [
          [C.sand, 0.07],
          [C.clay, 0.015],
        ]
      : DRY;
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) paint(x, y, grain(rand, C.cream, specks));
  }
  if (variant === 1) {
    // Wind ripples: short shallow arcs.
    for (const [x0, y0, len] of [
      [3, 6, 12],
      [14, 15, 14],
      [5, 24, 10],
    ]) {
      for (let i = 0; i < len; i++) {
        const lift = Math.round(Math.sin((i / (len - 1)) * Math.PI));
        paint(x0 + i, y0 - lift, C.sand);
      }
    }
  }
  if (variant === 2) {
    // A pebble, lit from the top-left, and a white shell chip.
    paint(20, 12, C.mist);
    paint(21, 12, C.grey);
    paint(20, 13, C.grey);
    paint(21, 13, C.slate);
    paint(22, 14, C.sand);
    paint(9, 23, C.white);
    paint(10, 23, C.mist);
  }
}

function drawDamp() {
  const paint = region(TILE.damp);
  const rand = rng(200);
  for (let x = 0; x < T; x++) {
    const edge = 16 + wave(x, 2) + wave(2 * x, 1, 1);
    for (let y = 0; y < T; y++) {
      const dry = grain(rand, C.cream, DRY);
      const wet = grain(rand, C.sand, WET);
      // A couple of dithered rows (a checkerboard) blend dry into wet.
      if (y < edge - 1) paint(x, y, dry);
      else if (y <= edge + 1) paint(x, y, (x + y) % 2 ? wet : dry);
      else paint(x, y, wet);
    }
  }
}

function drawWet(variant) {
  const paint = region(TILE.wet[variant]);
  const rand = rng(300 + variant);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) paint(x, y, grain(rand, C.sand, WET));
  }
  if (variant === 1) {
    // Little holes left by crabs and clams.
    for (const [x, y] of [
      [7, 9],
      [22, 20],
      [12, 26],
    ]) {
      paint(x, y, C.brown);
      paint(x + 1, y, C.tan);
      paint(x, y + 1, C.tan);
    }
  }
}

// ----------------------------------------------------------------- water ---

/**
 * Light streaks on the water for each frame. They sway 0, 2, 4, 2 px to the
 * right and back (wrapping round the tile edge), so the loop has no jump.
 */
function streaks(seed, count) {
  const rand = rng(seed);
  const list = Array.from({ length: count }, () => ({
    x: Math.floor(rand() * T),
    y: 2 + Math.floor(rand() * (T - 4)),
    len: 3 + Math.floor(rand() * 4),
  }));
  return Array.from({ length: FRAMES }, (_, f) => {
    const shift = [0, 2, 4, 2][f];
    const lit = new Set();
    for (const { x, y, len } of list) {
      for (let i = 0; i < len; i++) lit.add(`${(x + i + shift) % T},${y}`);
    }
    return lit;
  });
}

const SHALLOW_STREAKS = streaks(400, 7);
const DEEP_STREAKS = streaks(401, 5);

/** Shallow water: blue with cyan streaks and a sparkle that blinks. */
function shallowPx(x, y, f) {
  if (SHALLOW_STREAKS[f].has(`${x},${y}`)) return C.cyan;
  if (f % 2 === 0 && x === 24 && y === 7) return C.white;
  if (f % 2 === 1 && x === 9 && y === 21) return C.white;
  return C.blue;
}

function deepPx(x, y, f) {
  return DEEP_STREAKS[f].has(`${x},${y}`) ? C.blue : C.deepBlue;
}

function dropOffPx(x, y, f) {
  const edge = 16 + wave(x, 2, 2);
  if (y < edge - 1) return shallowPx(x, y, f);
  if (y <= edge) return (x + y) % 2 ? deepPx(x, y, f) : shallowPx(x, y, f);
  return deepPx(x, y, f);
}

function drawWater(firstId, px) {
  for (let f = 0; f < FRAMES; f++) {
    const paint = region(firstId + f);
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) paint(x, y, px(x, y, f));
    }
  }
}

/**
 * The water's edge: wet sand, a strip soaked dark by the last wave, the foam
 * line, then shallow water. Over four frames the surf runs up the sand and
 * back (the foam line moves 0, 2, 4, 2 px up).
 */
function drawShore() {
  const rand = rng(500);
  const sand = Array.from({ length: T * T }, () => grain(rand, C.sand, WET));
  for (let f = 0; f < FRAMES; f++) {
    const paint = region(TILE.shore + f);
    for (let x = 0; x < T; x++) {
      const line = 14 - [0, 2, 4, 2][f] + wave(x, 1.2, (f * Math.PI) / 2);
      for (let y = 0; y < T; y++) {
        let colour;
        if (y < 5) colour = sand[y * T + x];
        else if (y < line - 1) colour = C.clay;
        else if (y <= line) colour = C.white;
        else if (y === line + 1) colour = C.mist;
        else colour = shallowPx(x, y, f);
        // A broken second foam line further out, drifting sideways.
        if (y === line + 7 && (x + f * 4) % 12 < 5) colour = C.mist;
        paint(x, y, colour);
      }
    }
  }
}

// ----------------------------------------------------------------- props ---

const ROCK = { light: C.mist, base: C.grey, shade: C.slate, outline: C.navy };

/**
 * Draws a lumpy rock made of ellipses, lit from the top-left: each pixel's
 * shade comes from how the shape's "height" changes towards the light. The
 * edge gets a 1 px outline in the rock's darkest shade (a coloured outline,
 * docs/ART.md › Outlines) and a shadow falls down-right on the sand.
 */
function drawRock(paint, w, h, blobs) {
  const height = (x, y) =>
    Math.max(
      0,
      ...blobs.map(
        ({ cx, cy, rx, ry }) => 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2,
      ),
    );
  const inside = (x, y) => height(x, y) > 0;
  castShadow(paint, w, h, inside, 4, 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      // A face turned to the top-left rises towards the bottom-right.
      const light = height(x + 2, y + 2) - height(x - 2, y - 2);
      let colour = ROCK.base;
      if (onEdge(inside, x, y)) colour = ROCK.outline;
      else if (light > 0.12) colour = ROCK.light;
      else if (light < -0.14) colour = ROCK.shade;
      paint(x, y, colour);
    }
  }
}

function drawRocks() {
  const big = region(TILE.rockBig[0], 2, 2);
  drawRock(big, 64, 64, [
    { cx: 30, cy: 40, rx: 25, ry: 17 },
    { cx: 40, cy: 30, rx: 16, ry: 15 },
    { cx: 19, cy: 34, rx: 12, ry: 12 },
  ]);
  // A crack and a few lighter flecks so it doesn't look like plastic.
  for (const [x, y] of [
    [33, 27],
    [34, 28],
    [34, 29],
    [35, 30],
    [36, 31],
  ]) {
    big(x, y, C.slate);
  }
  for (const [x, y] of [
    [24, 38],
    [44, 24],
    [16, 33],
  ]) {
    big(x, y, C.mist);
  }

  drawRock(region(TILE.rockSmall), T, T, [
    { cx: 14, cy: 19, rx: 10, ry: 7 },
    { cx: 18, cy: 16, rx: 6, ry: 6 },
  ]);
}

/** Bleached driftwood, two tiles wide. */
function drawLog() {
  const paint = region(TILE.log[0], 2, 1);
  const radius = 5;
  const [x0, x1, cy] = [7, 55, 17];
  const dist = (x, y) => Math.hypot(x - Math.min(x1, Math.max(x0, x)), y - cy);
  const inside = (x, y) => dist(x, y) <= radius;
  castShadow(paint, 64, T, inside, 3, 3);
  const rand = rng(600);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < 64; x++) {
      if (!inside(x, y)) continue;
      let colour = C.clay;
      if (onEdge(inside, x, y)) colour = C.brown;
      else if (y < cy - 2) colour = C.peach;
      else if (y > cy + 2) colour = C.tan;
      else if (rand() < 0.15) colour = C.tan; // grain
      paint(x, y, colour);
    }
  }
  // The sawn end: rings.
  for (let y = cy - 3; y <= cy + 3; y++) {
    for (let x = x1 - 3; x <= x1 + 3; x++) {
      const r = Math.hypot(x - x1, y - cy);
      if (r <= 3.5) paint(x, y, r < 1.5 || r > 2.5 ? C.peach : C.clay);
    }
  }
  // A broken-off branch stub on top.
  paint(22, cy - radius - 1, C.brown);
  paint(22, cy - radius - 2, C.brown);
  paint(23, cy - radius - 2, C.brown);
}

/** Paints a small shape with a shadow; `colour(x, y, edge)` picks each pixel. */
function drawSmall(id, inside, colour) {
  const paint = region(id);
  castShadow(paint, T, T, inside, 1, 1);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      if (inside(x, y)) paint(x, y, colour(x, y, onEdge(inside, x, y)));
    }
  }
}

/** A scallop: a pink fan with ribs, on a little hinge. */
function drawShell() {
  const [hx, hy] = [16, 20];
  const fan = (x, y) => y <= hy && Math.hypot(x - hx, y - hy) <= 6.5;
  const hinge = (x, y) => y > hy && y <= hy + 2 && Math.abs(x - hx) <= 2;
  drawSmall(
    TILE.shell,
    (x, y) => fan(x, y) || hinge(x, y),
    (x, y, edge) => {
      if (edge) return C.plum;
      if (x < hx - 1 && y < hy - 3) return C.peach; // lit side
      const rib = Math.round(Math.atan2(y - hy, x - hx) * 2.5) % 2 === 0;
      return rib && fan(x, y) ? C.plum : C.pink;
    },
  );
}

function drawStarfish() {
  const [cx, cy] = [16, 16];
  drawSmall(
    TILE.starfish,
    (x, y) => {
      const r = Math.hypot(x - cx, y - cy);
      const a = Math.atan2(y - cy, x - cx) + Math.PI / 2;
      return r <= 2.2 + 5 * ((Math.cos(5 * a) + 1) / 2) ** 2;
    },
    (x, y, edge) => {
      if (edge || (x === cx && y === cy)) return C.rust;
      return x + y < cx + cy - 1 ? C.yellow : C.orange;
    },
  );
}

function drawPebbles() {
  const pebbles = [
    { cx: 11, cy: 13, rx: 3, ry: 2, ramp: [C.mist, C.grey, C.slate] },
    { cx: 20, cy: 19, rx: 2, ry: 2, ramp: [C.peach, C.clay, C.tan] },
    { cx: 13, cy: 22, rx: 2, ry: 1.5, ramp: [C.grey, C.slate, C.navy] },
  ];
  const which = (x, y) =>
    pebbles.find(
      ({ cx, cy, rx, ry }) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1,
    );
  drawSmall(
    TILE.pebbles,
    (x, y) => which(x, y) !== undefined,
    (x, y, edge) => {
      const { cx, cy, ramp } = which(x, y);
      if (edge) return ramp[2];
      return x < cx && y < cy ? ramp[0] : ramp[1];
    },
  );
}

/** A cone shell lying at 45°: white with peach stripes and a pink opening. */
function drawConch() {
  const [cx, cy] = [16, 16];
  const local = (x, y) => [
    (x - cx + (y - cy)) / Math.SQRT2,
    (y - cy - (x - cx)) / Math.SQRT2,
  ];
  drawSmall(
    TILE.conch,
    (x, y) => {
      const [u, v] = local(x, y);
      const taper = 3.6 - 0.18 * u; // thicker at the open end
      return (
        Math.abs(u) <= 7 &&
        Math.abs(v) <= taper * Math.sqrt(Math.max(0, 1 - (u / 7.5) ** 2))
      );
    },
    (x, y, edge) => {
      if (edge) return C.grey;
      const [u, v] = local(x, y);
      if (u < -4 && v > 0) return C.pink; // the opening
      if (Math.round(u) % 3 === 0) return C.peach;
      return v < 0 ? C.white : C.mist;
    },
  );
}

// ------------------------------------------------------------------ pier ---

const SIDES = ['left', 'mid', 'right'];

/**
 * Pier planks run across the pier: four 7 px boards per tile with a dark gap.
 * `side` is 'left', 'mid' or 'right'.
 */
function plankPx(x, y, side, rand) {
  const row = y % 8;
  if (row === 7) return C.dark;
  // Board ends (joints) fall at different places on each board.
  const board = Math.floor(y / 8) + SIDES.indexOf(side);
  if (x === [9, 23, 15, 4][board % 4]) return C.dark;
  // Nails over the beams underneath.
  if (row === 3 && x === { left: 7, mid: 16, right: 24 }[side]) return C.navy;
  if (row === 0) return C.sand;
  if (row === 6) return C.brown;
  return rand() < 0.06 ? C.brown : C.tan;
}

/** The pier's two outer tiles have an edge beam; null = a plank pixel. */
function beamPx(x, side) {
  if (side === 'left') {
    if (x === 0) return C.dark;
    if (x === 1) return C.tan;
    if (x <= 3) return C.brown;
  }
  if (side === 'right') {
    if (x === 31) return C.dark;
    if (x >= 28) return C.brown;
  }
  return null;
}

function drawPier() {
  SIDES.forEach((side, i) => {
    const rand = rng(700 + i);
    const paint = region(TILE.pier[i]);
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        paint(x, y, beamPx(x, side) ?? plankPx(x, y, side, rand));
      }
    }

    // The end: two boards, the end beam, then posts down into the water.
    // Below the beam the tile is see-through, so the water shows.
    const end = region(TILE.pierEnd[i]);
    for (let y = 0; y < 15; y++) {
      for (let x = 0; x < T; x++) {
        end(x, y, beamPx(x, side) ?? plankPx(x, y, side, rand));
      }
    }
    for (let x = 0; x < T; x++) {
      end(x, 15, C.brown);
      end(x, 16, C.dark);
    }
    const postX = { left: 3, mid: 13, right: 23 }[side];
    for (let y = 17; y <= 26; y++) {
      end(postX, y, C.dark);
      end(postX + 1, y, C.tan);
      for (let x = postX + 2; x <= postX + 4; x++) end(x, y, C.brown);
      end(postX + 5, y, C.dark);
    }
    // Foam where the post meets the water.
    for (let x = postX - 1; x <= postX + 6; x++) end(x, 27, C.white);
    end(postX - 2, 28, C.mist);
    end(postX + 7, 28, C.mist);
  });
}

// ------------------------------------------------------------------ main ---

/** The tileset as Tiled stores it inside a map (Phaser needs it embedded). */
export function tilesetJson() {
  return {
    firstgid: 1,
    name: 'tiles-beach',
    image: 'tiles-beach.png',
    imagewidth: WIDTH,
    imageheight: HEIGHT,
    tilewidth: T,
    tileheight: T,
    columns: COLS,
    tilecount: COLS * ROWS,
    margin: 0,
    spacing: 0,
    tiles: ANIMATED.map(({ id, ms }) => ({
      id,
      animation: Array.from({ length: FRAMES }, (_, f) => ({
        tileid: id + f,
        duration: ms,
      })),
    })),
  };
}

function main() {
  [0, 1, 2, 3].forEach(drawSand);
  drawDamp();
  [0, 1].forEach(drawWet);
  drawShore();
  drawWater(TILE.shallow, shallowPx);
  drawWater(TILE.deep, deepPx);
  drawWater(TILE.dropOff, dropOffPx);
  drawRocks();
  drawLog();
  drawShell();
  drawStarfish();
  drawPebbles();
  drawConch();
  drawPier();
  writeFileSync(PNG_PATH, encodePng(WIDTH, HEIGHT, pixels));
  console.log(`Wrote ${PNG_PATH} (${WIDTH}x${HEIGHT})`);

  if (existsSync(MAP_PATH)) {
    const map = JSON.parse(readFileSync(MAP_PATH, 'utf8'));
    map.tilesets = [tilesetJson()];
    writeFileSync(MAP_PATH, `${JSON.stringify(map, null, 1)}\n`);
    console.log(`Updated the tileset in ${MAP_PATH}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
