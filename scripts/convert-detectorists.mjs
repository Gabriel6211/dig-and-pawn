// Turns the owner's Meshy AI detectorist sheets (art/sprites/detectorist-*-ai-sheet.png)
// into, for each of the two characters:
//
// - public/assets/sprites/char-player-<who>.png/json: the run's sprite sheet,
//   96x72 frames (72 is too narrow for the detector held out to one side).
// - public/assets/sprites/keeper-<who>.png: the shopkeeper, waist-up.
//
// The source is "fake" pixel art: soft edges, no real pixel grid, each row of
// figures at its own size. Each figure is:
//
// 1. Cut out: near-white joined to the picture's edge is background, and so
//    are the white gaps it encloses (between the legs, inside the coil).
// 2. Shrunk to true pixels, each row by its own amount, so the character is
//    equally tall in every row. Each pixel is the average of its block, left
//    out where the block is mostly background; blurry rim pixels don't count,
//    so there's no pale halo.
// 3. Recoloured: every pixel is sorted into a material (skin, jacket...) and
//    shaded in the shop customers' own colours, so they look like one game.
// 4. Placed in its frame: boots just above the bottom edge, head and shoulders lined
//    up with the row's first figure, as the AI doesn't space them evenly.
//
// Run: node scripts/convert-detectorists.mjs

import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { decodePng, encodePng } from './png.mjs';

const OUT = 'public/assets/sprites';
const FRAME_W = 96;
const FRAME_H = 72;
/** Frames per row of the sheet: one long row is too wide for some GPUs. */
const SHEET_COLS = 8;
/** Room under the boots: from the front the coil reaches lower than them. */
const GROUND = 2;
/** How tall a standing character is, in pixels. */
const HEIGHT = 66;
/** Darker than this (lowest channel) is never background. */
const WHITE = 190;

/**
 * Where everything is in the sources. A row: its box [x0, x1, y0, y1], the
 * height of a standing figure in image px, and (dig only) each figure's own
 * x range, since the laid-down detector isn't attached to the figure.
 */
const CHARACTERS = {
  female: {
    rows: {
      down: { box: [150, 1180, 34, 156], tall: 115 },
      'down-right': { box: [150, 1180, 158, 282], tall: 115 },
      right: { box: [150, 1180, 283, 406], tall: 118 },
      'up-right': { box: [150, 1180, 408, 535], tall: 120 },
      up: { box: [150, 1180, 537, 666], tall: 123 },
      idle: { box: [845, 1520, 706, 846], tall: 125 },
      dig: {
        box: [5, 815, 706, 846],
        tall: 128,
        cells: [
          [10, 115],
          [135, 272],
          [275, 420],
          [422, 550],
          [560, 680],
          [690, 800],
        ],
        // The laid-down detector, drawn somewhere else each time: figure 4's
        // touches the sand. The others are loose shapes (see findFigures).
        erase: [[428, 466, 806, 850]],
      },
    },
    keeper: { box: [1225, 1520, 45, 395], belt: 355 },
  },
  male: {
    rows: {
      down: { box: [150, 1100, 34, 142], tall: 101 },
      'down-right': { box: [150, 1100, 143, 247], tall: 101 },
      right: { box: [150, 1100, 249, 356], tall: 102 },
      'up-right': { box: [150, 1100, 358, 468], tall: 105 },
      up: { box: [150, 1100, 470, 581], tall: 106 },
      idle: { box: [135, 1100, 722, 850], tall: 122 },
      dig: {
        box: [135, 1100, 604, 719],
        tall: 110,
        cells: [
          [140, 245],
          [290, 410],
          [445, 575],
          [605, 725],
          [770, 895],
          [940, 1055],
        ],
      },
    },
    keeper: { box: [1155, 1520, 222, 690], belt: 637 },
  },
};
/** The shopkeeper's height from hair to belt, in pixels. */
const KEEPER_HEIGHT = 88;

/**
 * Each direction's loops are built from one steady upper body (figure `base`)
 * and other figures' legs: the AI redraws everything in every figure, so
 * playing them as drawn jitters. `split` is the row the legs start at; hand and
 * coil say where the detector is, as it stays with the upper body. 'm' legs are
 * mirrored, which gives the other foot's step where the AI drew only one.
 */
const POSES = {
  female: {
    down: {
      base: 1,
      split: 48,
      hand: [33, 45],
      coil: [23, 65],
      legs: ['1', '0', '1m', '0'],
    },
    'down-right': {
      base: 3,
      split: 52,
      hand: [58, 51],
      coil: [77, 68],
      legs: ['4', '5', '3', '2'],
    },
    right: {
      base: 1,
      split: 52,
      hand: [58, 47],
      coil: [76, 67],
      legs: ['5', '1', '3', '2'],
    },
    'up-right': {
      base: 0,
      split: 50,
      hand: [63, 45],
      coil: [80, 63],
      legs: ['3', '0', '4', '2'],
    },
    up: {
      base: 0,
      split: 48,
      hand: [63, 42],
      coil: [73, 58],
      legs: ['1', '3', '1m', '3'],
    },
  },
  male: {
    down: {
      base: 1,
      split: 48,
      hand: [30, 43],
      coil: [22, 65],
      legs: ['1', '0', '1m', '0'],
    },
    'down-right': {
      base: 3,
      split: 50,
      hand: [55, 49],
      coil: [75, 66],
      legs: ['4', '5', '3', '5'],
    },
    right: {
      base: 1,
      split: 50,
      hand: [57, 46],
      coil: [75, 65],
      legs: ['5', '1', '3', '2'],
    },
    'up-right': {
      base: 0,
      split: 49,
      hand: [64, 44],
      coil: [79, 60],
      legs: ['1', '0', '4', '2'],
    },
    up: {
      base: 0,
      split: 49,
      hand: [63, 45],
      coil: [69, 59],
      legs: ['1', '2', '1m', '2'],
    },
  },
};
const IDLE_HAND = { female: [35, 46], male: [34, 45] };
const WALK_MS = 110;
const SWEEP_MS = 160;
const SWEEP = [0, 1, 2, 3, 2, 1];

/**
 * Each material's shades, darkest first, in the customers' own colours
 * (char-tourist and the rest): black outline, peach skin, soft shading.
 */
const hex = (list) =>
  list
    .split(' ')
    .map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)));
const INK = hex('080808')[0];
const RAMPS = {
  skin: hex('8a4a30 d08455 f8a878 fcbe90'),
  leather: hex('482818 784830 a86a42'),
  hair: hex('180c0a 3a2620 684432'),
  jeans: hex('283c58 486c90 7898b4'),
  metal: hex('181818 505458 a8acb0 e0e4e4'),
  shirt: hex('34363c 585c64 7c8088'),
  jacket: {
    female: hex('602020 a83028 d85040'),
    male: hex('1c2c48 34547c 5c80a4'),
  },
};
const KEEPER_RAMPS = {
  skin: { ramp: RAMPS.skin },
  gold: { ramp: hex('885820 e8b040 f8e080') },
  knit: { ramp: hex('481818 882828 b84038') },
  cloth: { ramp: hex('a89078 e8d8b8 f8f4e8') },
  blue: { ramp: hex('283448 4c5c78 8494a8') },
  brown: { ramp: hex('201410 483028 785038') },
};
/** How many steps a material's shading has. */
const LEVELS = 7;

/** A shade for light `l` within the sorted lights of the same material. */
function shade(ramp, l, sorted) {
  const lo = sorted[Math.floor(0.04 * (sorted.length - 1))];
  const hi = sorted[Math.floor(0.97 * (sorted.length - 1))];
  const t = Math.min(1, Math.max(0, (l - lo) / Math.max(1, hi - lo)));
  const at = (Math.round(t * (LEVELS - 1)) / (LEVELS - 1)) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(at));
  return ramp[i].map((c, n) => Math.round(c + (ramp[i + 1][n] - c) * (at - i)));
}

const lum = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;

/** True for the rows that show the front of the jacket. */
const front = (name) => ['down', 'down-right', 'idle', 'dig'].includes(name);

/** Guesses what a pixel is made of, from its colour and its place. */
function material(p, who, top, waist, name) {
  const [r, g, b] = p.rgb;
  const max = Math.max(r, g, b);
  const sat = max ? (max - Math.min(r, g, b)) / max : 0;
  const row = p.y - top;
  const l = lum(p.rgb);
  if (l < 24) return 'ink';
  const side = Math.abs(p.x - FRAME_W / 2);
  // The detector's neutral black, where it passes close to the body.
  if (row > waist && side > 9 && Math.abs(r - b) < 8 && l < 70) return 'metal';
  if (
    name === 'dig' &&
    p.x < 49 &&
    p.y > 65 &&
    l < 80 &&
    Math.abs(r - b) < 18
  ) {
    return 'metal';
  }
  if (who === 'female' && row >= 15 && row < waist + 5) {
    const olive = r - b >= 15 && r < 1.35 * g && l < 150;
    const belt = row >= (name.startsWith('up') ? waist - 3 : waist - 1);
    const face = name === 'dig' && row < 25 && p.x > 47;
    const overHead = row < 21;
    if (belt && side < 9 && name !== 'dig') {
      if (l > 105 && sat < 0.45) return 'metal'; // the buckle
      if ((name.startsWith('up') || row > waist) && r > b + 6) return 'leather';
    }
    const sand = name === 'dig' && row > 37;
    if (
      olive &&
      !face &&
      !sand &&
      r - b > 18 &&
      l > 48 &&
      (!overHead || name === 'dig')
    ) {
      return 'jacket';
    }
    if (!overHead && front(name) && side < 7) {
      if (row < 31 && r > 1.3 * g && r - b > 14) return 'skin'; // the shadow of her chin
      if (row > 34 && l > 110 && sat < 0.5) return 'metal'; // the buckle
      if (r > 1.55 * g) return l > 88 ? 'skin' : 'leather';
      if (r - b < 15 && row < waist + 1) return 'shirt';
    }
  }
  const warm = r > g && g >= b && sat > 0.42 && r - b > 26;
  if (warm) {
    if (row < waist + 14 && l > 88 && r - b > 55) return 'skin';
    if (row < 21) return 'hair';
    // A sleeve reaching down to dig.
    if (name === 'dig' && who === 'female' && r - b < 48 && p.x > 44)
      return 'jacket';
    // The beard and chin, from the front, reach below the rest of the head.
    if (who === 'male' && row < 28 && Math.abs(p.x - FRAME_W / 2) < 8)
      return 'skin';
    return row < waist - 3 ? 'jacket' : 'leather';
  }
  if (row < 21) {
    return l < 66 ? 'hair' : r > b + 18 ? 'skin' : 'metal';
  }
  // Wider than the body: the detector.
  if (row > waist && Math.abs(p.x - FRAME_W / 2) > 13) return 'metal';
  // The shirt only shows in the middle, and not from behind or the side.
  if (row < waist && !(front(name) && Math.abs(p.x - FRAME_W / 2) < 8))
    return 'jacket';
  if (row < waist) {
    if (who === 'female') return r >= b ? 'jacket' : 'shirt';
    return sat > 0.24 || l < 70 ? 'jacket' : 'shirt';
  }
  if (name === 'dig' && l > 125) return 'metal';
  return b >= r - 4 ? 'jeans' : 'leather';
}

/** Pixels with no neighbour of their material take the most common one's. */
function joinLone(figure) {
  const at = new Map(figure.map((p) => [p.x + p.y * 1000, p]));
  const next = figure.map((p) => {
    if (p.mat === 'ink') return p.mat;
    const count = {};
    for (const d of [1, -1, 1000, -1000, 999, 1001, -999, -1001]) {
      const mat = at.get(p.x + p.y * 1000 + d)?.mat;
      if (mat && mat !== 'ink') count[mat] = (count[mat] ?? 0) + 1;
    }
    if ((count[p.mat] ?? 0) > 1) return p.mat;
    const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    return best?.[0] ?? p.mat;
  });
  figure.forEach((p, i) => (p.mat = next[i]));
}

/** Recolours every figure of a character with the game's palette. */
function recolor(placed, who) {
  const groups = {};
  for (const [name, figures] of Object.entries(placed)) {
    for (const figure of figures) {
      const top = Math.min(...figure.map((p) => p.y));
      const waist = name === 'dig' ? 34 : 40;
      for (const p of figure) {
        p.mat = material(p, who, top, waist, name);
        p.l = lum(p.rgb);
      }
      joinLone(figure);
      for (const p of figure) (groups[p.mat] ??= []).push(p.l);
    }
  }
  for (const list of Object.values(groups)) list.sort((a, b) => a - b);
  const pick = (p) => {
    if (p.mat === 'ink') return INK;
    const ramp = p.mat === 'jacket' ? RAMPS.jacket[who] : RAMPS[p.mat];
    const list = groups[p.mat];
    return shade(ramp, p.l, list);
  };
  for (const figures of Object.values(placed)) {
    for (const figure of figures) {
      for (const p of figure) p.rgb = pick(p);
      outline(figure);
    }
  }
}

/** Draws the outer edge in the outline colour. */
function outline(figure) {
  const at = new Map(figure.map((p) => [p.x + p.y * 1000, p]));
  const around = (p) =>
    [1, -1, 1000, -1000].map((d) => at.get(p.x + p.y * 1000 + d));
  const next = figure.map((p) => {
    const near = around(p).filter(Boolean);
    if (near.length < 4)
      return p.y < FRAME_H - 3 || near.length < 3 ? INK : p.rgb;
    return p.rgb;
  });
  figure.forEach((p, i) => (p.rgb = next[i]));
}

/** Splits a figure into its legs, its detector and the rest. */
function parts(figure, { split, hand, coil }) {
  const side = Math.sign(coil[0] - hand[0]);
  const slope = (coil[0] - hand[0]) / (coil[1] - hand[1]);
  const isDetector = (p) => {
    if (p.y < hand[1] - 1) return false;
    if (Math.abs(p.x - coil[0]) < 11 && Math.abs(p.y - coil[1]) < 6)
      return true;
    const line = hand[0] + (p.y - hand[1]) * slope;
    return side * (p.x - line) > -3;
  };
  const detector = figure.filter(isDetector);
  const body = figure.filter((p) => !isDetector(p));
  // Arms hang beside the legs: only the middle is legs until the hands end.
  const isLegs = (p) =>
    p.y >= split && (p.y > split + 6 || Math.abs(p.x - FRAME_W / 2) < 12);
  return {
    detector,
    legs: biggest(body.filter(isLegs)),
    upper: biggest(body.filter((p) => !isLegs(p))),
  };
}

/** The biggest joined-up group of pixels, without loose bits. */
function biggest(pixels) {
  const left = new Map(pixels.map((p) => [p.x + p.y * 1000, p]));
  let best = [];
  while (left.size) {
    const group = [left.values().next().value];
    left.delete(group[0].x + group[0].y * 1000);
    for (let i = 0; i < group.length; i++) {
      const at = group[i].x + group[i].y * 1000;
      for (const d of [1, -1, 1000, -1000, 999, 1001, -999, -1001]) {
        const p = left.get(at + d);
        if (!p) continue;
        left.delete(at + d);
        group.push(p);
      }
    }
    if (group.length > best.length) best = group;
  }
  return best;
}

const moved = (pixels, dx, dy) =>
  pixels.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));

function mirrored(pixels) {
  // Around the hips, so they stay under the jacket.
  const hips = Math.min(...pixels.map((p) => p.y)) + 4;
  const xs = pixels.filter((p) => p.y <= hips).map((p) => p.x);
  const sum = Math.min(...xs) + Math.max(...xs);
  return pixels.map((p) => ({ ...p, x: sum - p.x }));
}

/** The detector leaning by `by` px at the coil, the hand staying put. */
function swung(detector, { hand, coil }, by) {
  const across = Math.abs(coil[0] - hand[0]) < 13;
  return detector.map((p) => {
    const t = Math.min(1, Math.max(0, (p.y - hand[1]) / (coil[1] - hand[1])));
    const d = Math.round(by * t);
    return across ? { ...p, x: p.x + d } : { ...p, y: p.y - d };
  });
}

/** The dig with the laid-down detector of its first figure in all of them. */
function steadyDetector(digs) {
  const loose = (figure) => {
    const body = new Set(biggest(figure).map((p) => p.x + p.y * 1000));
    return figure.filter((p) => !body.has(p.x + p.y * 1000) && p.x < 44);
  };
  const detector = loose(digs[1]);
  return digs.map((figure, i) => (i < 2 ? figure : [...detector, ...figure]));
}

/** Every tag's frames: [tag, [pixels, ms][]]. Later pixels cover earlier. */
function buildTags(placed, who) {
  const tags = [];
  const idle = placed.idle[0];
  const top = (p) => p.y < IDLE_HAND[who][1] - 2;
  const breath = [
    ...idle.filter((p) => !top(p)),
    ...moved(idle.filter(top), 0, 1),
  ];
  tags.push([
    'idle-down',
    [
      [idle, 700],
      [breath, 700],
    ],
  ]);
  for (const [dir, pose] of Object.entries(POSES[who])) {
    const figures = placed[dir];
    const { upper, detector } = parts(figures[pose.base], pose);
    // Standing: the passing pose, where the feet are closest together.
    const standLegs = parts(figures[+pose.legs[1][0]], pose).legs;
    const stand = [...standLegs, ...upper, ...detector];
    if (dir !== 'down') tags.push([`idle-${dir}`, [[stand, 1000]]]);
    tags.push([
      `walk-${dir}`,
      pose.legs.map((code, i) => {
        const own = parts(figures[+code[0]], pose).legs;
        const step = code.endsWith('m') ? mirrored(own) : own;
        const dy = i % 2 === 0 ? 1 : 0; // low on the step, up as feet pass
        return [
          [...step, ...moved(upper, 0, dy), ...moved(detector, 0, dy)],
          WALK_MS,
        ];
      }),
    ]);
    tags.push([
      `sweep-${dir}`,
      SWEEP.map((by) => [
        [...standLegs, ...upper, ...swung(detector, pose, by * 1.5)],
        SWEEP_MS,
      ]),
    ]);
  }
  const digs = who === 'female' ? steadyDetector(placed.dig) : placed.dig;
  tags.push(['dig-right', digs.slice(1, 5).map((f) => [f, 200])]);
  return tags;
}

/** True background pixels: white joined to the edge, plus enclosed gaps. */
function findBackground({ width: W, height: H, rgba }) {
  const bg = new Uint8Array(W * H);
  const seen = new Uint8Array(W * H);
  const low = (i) => Math.min(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  for (let start = 0; start < W * H; start++) {
    if (seen[start] || low(start) < WHITE) continue;
    const area = [start];
    seen[start] = 1;
    let sum = 0;
    for (let at = 0; at < area.length; at++) {
      const i = area[at];
      sum += low(i);
      const x = i % W;
      for (const [q, ok] of [
        [i + 1, x < W - 1],
        [i - 1, x > 0],
        [i + W, i + W < W * H],
        [i - W, i >= W],
      ]) {
        if (!ok || seen[q] || low(q) < WHITE) continue;
        seen[q] = 1;
        area.push(q);
      }
    }
    // Small or creamy bright spots are highlights (buckle, eyes, metal).
    if (area.length > 5000 || (area.length >= 8 && sum / area.length > 224)) {
      for (const i of area) bg[i] = 1;
    }
  }
  return bg;
}

/** Figures in a row, each a list of source pixel indexes, left to right. */
function findFigures(src, bg, { box, cells, erase = [] }) {
  const { width: W } = src;
  const [x0, x1, y0, y1] = box;
  const seen = new Set();
  const blobs = [];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const start = y * W + x;
      if (bg[start] || seen.has(start)) continue;
      const blob = [start];
      seen.add(start);
      for (let at = 0; at < blob.length; at++) {
        const i = blob[at];
        for (const d of [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1]) {
          const q = i + d;
          const qx = q % W;
          const qy = Math.floor(q / W);
          if (qx < x0 || qx >= x1 || qy < y0 || qy >= y1) continue;
          if (bg[q] || seen.has(q)) continue;
          seen.add(q);
          blob.push(q);
        }
      }
      blobs.push(blob);
    }
  }
  if (!cells) {
    const figures = blobs.filter((b) => b.length > 1000);
    if (figures.length !== 6) throw new Error(`${figures.length} figures`);
    return figures.sort((a, b) => minX(a, W) - minX(b, W));
  }
  // Every blob in the cell: the detector on the ground, flying sand.
  return cells.map(([a, b], n) =>
    blobs
      .filter(
        (blob) =>
          blob.length > 2 &&
          // A loose detector after the first kneeling figure.
          !(n > 1 && blob.length > 500 && blob.length < 1000) &&
          minX(blob, W) >= a &&
          minX(blob, W) < b,
      )
      .flat()
      .filter((i) => {
        const x = i % W;
        const y = Math.floor(i / W);
        return !erase.some(
          ([x0, x1, y0, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1,
        );
      }),
  );
}

function minX(pixels, W) {
  return pixels.reduce((least, i) => Math.min(least, i % W), W);
}

/** Shrinks a figure: a Map "x,y" -> [r,g,b], from its own top-left corner. */
function shrink(src, bg, pixels, block) {
  const { width: W, rgba } = src;
  const mine = new Set(pixels);
  const left = minX(pixels, W);
  const top = pixels.reduce((t, i) => Math.min(t, Math.floor(i / W)), 1e9);
  const right = pixels.reduce((r, i) => Math.max(r, i % W), 0);
  const bottom = pixels.reduce((b, i) => Math.max(b, Math.floor(i / W)), 0);
  const out = [];
  // Counted up from the boots, so they always fill the bottom row.
  const rows = Math.ceil((bottom + 1 - top) / block);
  const cols = Math.ceil((right + 1 - left) / block);
  for (let j = 0; j < rows; j++) {
    const ya = bottom + 1 - (rows - j) * block;
    for (let i = 0; i < cols; i++) {
      const xa = left + i * block;
      let cover = 0;
      let weight = 0;
      const sum = [0, 0, 0];
      const spare = [0, 0, 0, 0];
      for (let y = Math.floor(ya); y < ya + block; y++) {
        const wy = Math.min(y + 1, ya + block) - Math.max(y, ya);
        for (let x = Math.floor(xa); x < xa + block; x++) {
          const w = wy * (Math.min(x + 1, xa + block) - Math.max(x, xa));
          const q = y * W + x;
          if (w <= 0 || !mine.has(q)) continue;
          cover += w;
          const rim =
            (bg[q + 1] || bg[q - 1] || bg[q + W] || bg[q - W]) &&
            Math.max(rgba[q * 4], rgba[q * 4 + 1], rgba[q * 4 + 2]) > 60;
          if (rim) {
            spare[3] += w;
            for (let c = 0; c < 3; c++) spare[c] += w * rgba[q * 4 + c];
            continue;
          }
          weight += w;
          for (let c = 0; c < 3; c++) sum[c] += w * rgba[q * 4 + c];
        }
      }
      if (cover < 0.5 * block * block) continue;
      out.push({
        x: i,
        y: j,
        rgb:
          weight > 0
            ? sum.map((v) => v / weight)
            : // Only rim: it's the outline, blurred.
              spare.slice(0, 3).map((v) => (v / spare[3]) * 0.3),
      });
    }
  }
  return { pixels: out, width: cols, height: rows };
}

/** Recolours the shopkeeper with the palette, by kind of colour. */
function recolorKeeper(pixels, who) {
  const at = new Map(pixels.map((p) => [p.x + p.y * 1000, p]));
  const kind = ({ x, y, rgb: [r, g, b] }) => {
    const l = lum([r, g, b]);
    const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, r, g, b);
    if (l < 22) return 'ink';
    const inCardigan = who === 'female' && y > 38 && (y < 82 || x < 27);
    const inShirt = who === 'female' && y > 44 && y < 84 && x > 29 && x < 49;
    if (inShirt && l > 105 && g > r * 0.74) return 'cloth';
    if (r - b > 60 && r > 125)
      return g > r * 0.68 && b < r * 0.45 ? 'gold' : 'skin';
    if (inCardigan && r > 1.35 * g && b > 0.7 * g && l < 75) return 'knit';
    if (inCardigan && y > 48 && y < 82 && x > 27 && !inShirt && l < 80)
      return 'knit';
    if (sat < 0.3 && l > 130) return 'cloth';
    if (b > r + 4) return 'blue';
    if (who === 'male' && y > 35 && sat < 0.22) return 'blue';
    return 'brown';
  };
  for (const p of pixels) p.kind = kind(p);
  // Lone pixels of another kind join the ones around them.
  const around = (p) =>
    [1, -1, 1000, -1000]
      .map((d) => at.get(p.x + p.y * 1000 + d))
      .filter(Boolean);
  const kinds = pixels.map((p) => {
    const near = around(p);
    if (p.kind === 'ink' || near.some((n) => n.kind === p.kind)) return p.kind;
    return near.find((n) => n.kind !== 'ink')?.kind ?? p.kind;
  });
  pixels.forEach((p, i) => (p.kind = kinds[i]));
  // Wool is drawn as a fine pattern: its light is smoothed into folds.
  const light = (p) => {
    if (p.kind !== 'knit') return lum(p.rgb);
    let sum = 0;
    let n = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const q = at.get(p.x + dx + (p.y + dy) * 1000);
        if (q?.kind !== 'knit') continue;
        sum += lum(q.rgb);
        n++;
      }
    }
    return sum / n;
  };
  for (const p of pixels) p.l = light(p);
  for (const [name, { ramp }] of Object.entries(KEEPER_RAMPS)) {
    const mine = pixels.filter((p) => p.kind === name);
    const sorted = mine.map((p) => p.l).sort((a, b) => a - b);
    for (const p of mine) {
      p.out = shade(ramp, p.l, sorted);
    }
  }
  for (const p of pixels) p.rgb = around(p).length < 4 ? INK : (p.out ?? INK);
}

/** How far to move `figure` sideways so its top half best covers `base`'s. */
function lineUp(figure, base) {
  const luma = ({ rgb }) => rgb[0] + rgb[1] + rgb[2];
  const grid = new Map(
    base.pixels.map((p) => [`${p.x},${base.height - p.y}`, luma(p)]),
  );
  const top = figure.pixels.filter((p) => p.y < HEIGHT * 0.45);
  let best = { dx: 0, score: Infinity };
  for (let dx = -40; dx <= 40; dx++) {
    for (const dy of [-2, -1, 0, 1, 2]) {
      let score = 0;
      for (const p of top) {
        const other = grid.get(`${p.x + dx},${figure.height - p.y + dy}`);
        score += other === undefined ? 400 : Math.abs(other - luma(p));
      }
      if (score < best.score) best = { dx, score };
    }
  }
  return best.dx;
}

/** The middle of a figure's head and shoulders. */
function middle(figure) {
  const xs = figure.pixels.filter((p) => p.y < HEIGHT * 0.5).map((p) => p.x);
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Where the boots end: below the body, not the coil beside it. */
function bootsBottom(figure, centre) {
  return (
    1 +
    Math.max(
      ...figure.pixels
        .filter((p) => Math.abs(p.x - centre) < 9)
        .map((p) => p.y),
    )
  );
}

for (const [who, { rows, keeper }] of Object.entries(CHARACTERS)) {
  const src = decodePng(`art/sprites/detectorist-${who}-ai-sheet.png`);
  const bg = findBackground(src);
  const placed = {}; // row -> figures as [{x, y, rgb}] in frame coordinates
  for (const [name, row] of Object.entries(rows)) {
    const figures = findFigures(src, bg, row).map((pixels) =>
      shrink(src, bg, pixels, row.tall / HEIGHT),
    );
    const base = figures[0];
    const centre = middle(base);
    placed[name] = figures.map((figure) => {
      // Kneeling looks nothing like standing: line the dig up by its middle.
      const shift =
        name === 'dig'
          ? 0
          : Math.round(FRAME_W / 2 - centre + lineUp(figure, base));
      const dx = shift || Math.round(FRAME_W / 2 - digMiddle(figure));
      const drop =
        FRAME_H -
        (name === 'dig'
          ? figure.height
          : bootsBottom(figure, FRAME_W / 2 - dx) + GROUND);
      return figure.pixels
        .map((p) => ({ x: p.x + dx, y: p.y + drop, rgb: p.rgb }))
        .filter((p) => {
          const inside = p.x >= 0 && p.x < FRAME_W && p.y >= 0;
          if (!inside) console.warn(`${who} ${name}: cut pixel ${p.x},${p.y}`);
          return inside && p.y < FRAME_H;
        });
    });
  }
  recolor(placed, who);
  const frames = [];
  const frameTags = [];
  for (const [name, list] of buildTags(placed, who)) {
    const from = frames.length;
    for (const [pixels, ms] of list) frames.push({ pixels, ms });
    frameTags.push({ name, from, to: frames.length - 1, direction: 'forward' });
  }
  const width = SHEET_COLS * FRAME_W;
  const height = Math.ceil(frames.length / SHEET_COLS) * FRAME_H;
  const frameX = (f) => (f % SHEET_COLS) * FRAME_W;
  const frameY = (f) => Math.floor(f / SHEET_COLS) * FRAME_H;
  const rgba = Buffer.alloc(width * height * 4);
  frames.forEach(({ pixels }, f) => {
    for (const { x, y, rgb } of pixels) {
      const at = ((frameY(f) + y) * width + frameX(f) + x) * 4;
      if (x >= 0 && x < FRAME_W && y >= 0 && y < FRAME_H)
        rgba.set([...rgb, 255], at);
    }
  });
  const key = `char-player-${who}`;
  writeFileSync(`${OUT}/${key}.png`, encodePng(width, height, rgba));
  const box = { x: 0, y: 0, w: FRAME_W, h: FRAME_H };
  const json = {
    frames: Object.fromEntries(
      frames.map(({ ms }, f) => [
        String(f),
        {
          frame: { ...box, x: frameX(f), y: frameY(f) },
          rotated: false,
          trimmed: false,
          spriteSourceSize: box,
          sourceSize: { w: FRAME_W, h: FRAME_H },
          duration: ms,
        },
      ]),
    ),
    meta: {
      app: 'scripts/convert-detectorists.mjs',
      version: '1',
      image: `${key}.png`,
      format: 'RGBA8888',
      size: { w: width, h: height },
      scale: '1',
      frameTags,
      layers: [],
      slices: [],
    },
  };
  writeFileSync(`${OUT}/${key}.json`, JSON.stringify(json, null, 1) + '\n');

  // The shopkeeper: one big figure, cut off below the belt.
  const [kx0, kx1, ky0, ky1] = keeper.box;
  const inBox = [];
  for (let y = ky0; y < ky1; y++) {
    for (let x = kx0; x < kx1; x++) {
      if (!bg[y * src.width + x]) inBox.push(y * src.width + x);
    }
  }
  const top = Math.floor(inBox[0] / src.width);
  const figure = shrink(src, bg, inBox, (keeper.belt - top) / KEEPER_HEIGHT);
  recolorKeeper(figure.pixels, who);
  const big = Buffer.alloc(figure.width * figure.height * 4);
  for (const { x, y, rgb } of figure.pixels) {
    big.set([...rgb, 255], (y * figure.width + x) * 4);
  }
  writeFileSync(
    `${OUT}/keeper-${who}.png`,
    encodePng(figure.width, figure.height, big),
  );
  console.log(
    who,
    `${frames.length} frames, keeper ${figure.width}x${figure.height}`,
  );
}

/** A digging figure's middle: its head's, where the laid-down detector isn't. */
function digMiddle(figure) {
  const rows = figure.pixels.map((p) => p.y);
  const head = Math.min(...rows) + 16;
  const xs = figure.pixels.filter((p) => p.y < head).map((p) => p.x);
  return (Math.min(...xs) + Math.max(...xs)) / 2;
}
