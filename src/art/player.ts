import type { PixelMap } from './palette';
import {
  type Material,
  mirror,
  PartCanvas,
  type Rows,
  run,
} from './pixelCanvas';

/**
 * The player: a scruffy scavenger with messy hair, stubble and a frown, a
 * loose light shirt with rolled sleeves, a red scarf, dark baggy trousers
 * and worn boots. Drawn in code from hand-shaped parts (docs/ART.md ›
 * Characters in code): every part below is a list of rows, so a walk is the
 * same parts at moved positions.
 *
 * Frames are 128x128 with the feet on the bottom row; the body is about
 * 48 wide and 97 tall, in three views: front three-quarters (facing down),
 * back (facing up) and profile (facing right; left is mirrored).
 */

export const PLAYER_FRAME = 128;
/**
 * The parts below are drawn small and blown up by this much: more across
 * than down, so he's stocky rather than thin (owner's review).
 */
const SCALE = { x: 1.6, y: 1.35 };

/** One animation: its frames and speed (frames per second). It loops. */
export interface PlayerAnim {
  frames: PixelMap[];
  fps: number;
}

// Muted Endesga ramps, dark → light. A part's edge uses its darkest colour.
// The far arm and leg use a darker ramp, since they're turned away.
const SHIRT: Material = { ramp: '3455' };
const SHIRT_FAR: Material = { ramp: '3445' };
const SKIN: Material = { ramp: 'dwuu' };
const SKIN_FAR: Material = { ramp: 'dwwu' };
const TROUSERS: Material = { ramp: '1122' };
const TROUSERS_FAR: Material = { ramp: '1112' };
const BOOTS: Material = { ramp: 'eedd' };
const BOOTS_FAR: Material = { ramp: 'eeed' };
const SCARF: Material = { ramp: 'RRrc' };
const HAIR: Material = { ramp: 'eddb' };
const COIL: Material = { ramp: '2334' };
const STEEL: Material = { ramp: '2345' };
const WOOD: Material = { ramp: 'eddb' };
const DIRT: Material = { ramp: 'edbb' };

/** Detail colours: brows and eyes, mouth, stubble. */
const BROW = 'e';
const MOUTH = 'd';
const STUBBLE = 'w';

/** Every colour that can sit on the edge of the sprite (for the tests). */
export const EDGE_COLOURS = new Set(
  [
    SHIRT,
    SHIRT_FAR,
    SKIN,
    SKIN_FAR,
    TROUSERS,
    TROUSERS_FAR,
    BOOTS,
    BOOTS_FAR,
    SCARF,
    HAIR,
    COIL,
    STEEL,
    WOOD,
    DIRT,
  ]
    .map((m) => m.ramp[0])
    // Face details can sit on the jaw's edge.
    .concat([BROW, MOUTH, STUBBLE]),
);

/**
 * Where the character's own coordinates start, in drawing pixels: centred
 * across the frame, feet on its bottom row.
 */
const OX = 25;
const OY = 23;

/** The rows moved by (dx, dy). */
function shift(rows: Rows, dx: number, dy: number): Rows {
  return rows.map(([y, a, b]) => [y + dy, a + dx, b + dx] as const);
}

/** A part drawn in the character's coordinates. */
function part(c: PartCanvas, m: Material, rows: Rows, dx = 0, dy = 0): void {
  c.fill(m, rows, OX + dx, OY + dy);
}

function bar(
  c: PartCanvas,
  m: Material,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
): void {
  c.bar(m, OX + x0, OY + y0, OX + x1, OY + y1, thickness);
}

/** The detector's coil lying on the ground, centred on (cx, cy). */
function coil(c: PartCanvas, cx: number, cy: number, rx = 7): void {
  part(c, COIL, [
    [cy - 2, cx - rx + 3, cx + rx - 3],
    [cy - 1, cx - rx + 1, cx + rx - 1],
    [cy, cx - rx, cx + rx],
    [cy + 1, cx - rx + 1, cx + rx - 1],
    [cy + 2, cx - rx + 3, cx + rx - 3],
  ]);
}

interface Leg {
  dx: number;
  /** Pixels lifted off the ground. */
  lift: number;
}

const STILL: Leg = { dx: 0, lift: 0 };

// --- Front three-quarters (facing down) ------------------------------------

const FRONT = {
  farArm: [[19, 23, 26], ...run(20, 25, 24, 27), ...run(26, 33, 25, 28)],
  farHand: run(34, 37, 25, 28),
  farLeg: [
    ...run(40, 49, 16, 22),
    ...run(50, 56, 17, 23),
    ...run(57, 60, 18, 23),
  ],
  farBoot: [...run(60, 65, 17, 24), [66, 17, 26], [67, 17, 26], [68, 18, 25]],
  hips: run(37, 44, 7, 21),
  nearLeg: [
    ...run(45, 55, 7, 15),
    ...run(56, 57, 8, 15),
    ...run(58, 62, 7, 16),
  ],
  nearBoot: [...run(63, 68, 7, 15), [69, 5, 15], [70, 5, 15], [71, 6, 14]],
  shirt: [
    [17, 9, 21],
    [18, 6, 24],
    ...run(19, 24, 5, 25),
    ...run(25, 35, 6, 24),
    [36, 5, 24],
    [37, 5, 23],
    [38, 6, 12],
    [38, 15, 22],
  ],
  scarf: [
    [15, 11, 19],
    [16, 9, 21],
    [17, 9, 21],
    ...run(18, 19, 15, 17),
    ...run(20, 22, 16, 18),
    ...run(23, 24, 17, 19),
    ...run(25, 26, 17, 18),
    [27, 18, 18],
  ],
  nearArm: [
    [18, 4, 8],
    [19, 3, 8],
    ...run(20, 28, 3, 7),
    ...run(29, 31, 2, 6),
    ...run(32, 33, 2, 7),
  ],
  nearHand: [...run(34, 42, 2, 6), ...run(43, 46, 1, 6), [47, 2, 5]],
  head: [
    [4, 13, 19],
    [5, 11, 21],
    ...run(6, 11, 10, 22),
    [10, 23, 23],
    [12, 11, 21],
    [13, 12, 20],
    [14, 13, 19],
    [15, 13, 18],
  ],
  hair: [
    [-1, 14, 16],
    [0, 12, 18],
    [1, 10, 20],
    [2, 9, 21],
    [3, 8, 22],
    [4, 8, 22],
    [5, 8, 19],
    [6, 8, 12],
    [6, 16, 18],
    [7, 8, 11],
    [7, 17, 17],
    ...run(8, 10, 8, 11),
    ...run(11, 12, 9, 11),
    [13, 10, 11],
  ],
  ear: [
    [8, 11, 11],
    [9, 11, 11],
  ],
} satisfies Record<string, Rows>;

interface FrontPose {
  bob: number;
  near: Leg;
  far: Leg;
  /** The far arm's swing, in pixels down. */
  swing: number;
  coil: [number, number];
}

/** The parts every front or back frame shares, from the legs up. */
function frontBody(c: PartCanvas, p: FrontPose): void {
  const b = p.bob;
  part(c, SHIRT_FAR, FRONT.farArm, 0, b + p.swing);
  part(c, SKIN_FAR, FRONT.farHand, 0, b + p.swing);
  part(c, TROUSERS_FAR, FRONT.farLeg, p.far.dx, -p.far.lift);
  part(c, BOOTS_FAR, FRONT.farBoot, p.far.dx, -p.far.lift);
  // Hips and the near leg are one piece of cloth, so no seam between them.
  part(c, TROUSERS, [
    ...shift(FRONT.hips, 0, b),
    ...shift(FRONT.nearLeg, p.near.dx, -p.near.lift),
  ]);
  part(c, BOOTS, FRONT.nearBoot, p.near.dx, -p.near.lift);
}

function frontFrame(p: FrontPose): PixelMap {
  const c = new PartCanvas(PLAYER_FRAME, PLAYER_FRAME, SCALE);
  const b = p.bob;
  frontBody(c, p);
  // The coil lies ahead, in front of the feet.
  const [cx, cy] = p.coil;
  coil(c, cx, cy);
  bar(c, STEEL, 2, 46 + b, cx + 3, cy - 2, 2);
  part(c, SHIRT, FRONT.shirt, 0, b);
  part(c, SCARF, FRONT.scarf, 0, b);
  part(c, SHIRT, FRONT.nearArm, 0, b);
  part(c, SKIN, FRONT.nearHand, 0, b);
  part(c, SKIN, FRONT.head, 0, b);
  part(c, HAIR, FRONT.hair, 0, b);
  part(c, SKIN, FRONT.ear, 0, b);
  // Face: a heavy frowning brow, eyes, a tight mouth, stubble.
  const face = (colour: string, rows: Rows) =>
    c.detail(colour, rows, OX, OY + b);
  face(BROW, [
    [7, 13, 15],
    [8, 15, 16],
    [7, 19, 21],
    [8, 18, 19],
    [9, 15, 15],
    [9, 20, 20],
  ]);
  face(MOUTH, [[12, 17, 19]]);
  face(STUBBLE, [
    [11, 14, 14],
    [12, 13, 13],
    [13, 15, 15],
    [13, 20, 20],
    [11, 21, 21],
    [12, 21, 21],
  ]);
  return c.finish();
}

// --- Back (facing up) -------------------------------------------------------

const BACK = {
  neck: run(13, 16, 13, 18),
  hair: [
    [-1, 14, 16],
    [0, 12, 18],
    [1, 10, 20],
    [2, 9, 21],
    ...run(3, 11, 8, 22),
    [12, 9, 21],
    [13, 10, 20],
  ],
  ear: [
    [8, 22, 23],
    [9, 22, 23],
  ],
  scarf: [
    [15, 11, 19],
    [16, 9, 21],
    [17, 9, 21],
    [18, 10, 12],
    ...run(19, 20, 9, 11),
    [21, 8, 10],
    [22, 8, 9],
  ],
} satisfies Record<string, Rows>;

function backFrame(p: FrontPose): PixelMap {
  const c = new PartCanvas(PLAYER_FRAME, PLAYER_FRAME, SCALE);
  const b = p.bob;
  // Walking away, the coil is ahead: higher up the screen, behind him.
  const [cx, cy] = p.coil;
  coil(c, cx, cy);
  bar(c, STEEL, 2, 46 + b, cx + 3, cy - 2, 2);
  frontBody(c, p);
  part(c, SHIRT, FRONT.shirt, 0, b);
  part(c, SHIRT, FRONT.nearArm, 0, b);
  part(c, SKIN, FRONT.nearHand, 0, b);
  part(c, SKIN, BACK.neck, 0, b);
  part(c, HAIR, BACK.hair, 0, b);
  part(c, SKIN, BACK.ear, 0, b);
  part(c, SCARF, BACK.scarf, 0, b);
  return c.finish();
}

// --- Profile (facing right) -------------------------------------------------

const SIDE = {
  hips: run(37, 43, 11, 21),
  leg: [...run(44, 52, 12, 19), ...run(53, 55, 13, 19), ...run(56, 62, 13, 18)],
  boot: [
    ...run(63, 67, 12, 19),
    [68, 12, 21],
    ...run(69, 70, 12, 22),
    [71, 13, 21],
  ],
  farArm: run(19, 33, 14, 18),
  farHand: run(34, 37, 14, 18),
  shirt: [
    [17, 12, 20],
    [18, 11, 21],
    ...run(19, 24, 10, 22),
    ...run(25, 34, 11, 22),
    ...run(35, 36, 10, 22),
    [37, 11, 21],
  ],
  scarf: [
    [15, 13, 20],
    [16, 12, 21],
    [17, 12, 21],
  ],
  scarfTail: [
    [18, 9, 12],
    [19, 8, 11],
    [20, 7, 10],
    [21, 7, 9],
  ],
  nearArm: [
    [18, 14, 18],
    [19, 14, 19],
    ...run(20, 27, 15, 19),
    ...run(28, 31, 16, 20),
  ],
  forearm: [
    [32, 17, 21],
    ...run(33, 34, 18, 22),
    ...run(35, 36, 19, 23),
    ...run(37, 38, 20, 24),
    ...run(39, 40, 21, 25),
    [41, 22, 25],
  ],
  head: [
    [4, 14, 20],
    [5, 13, 21],
    ...run(6, 8, 13, 22),
    [9, 13, 23],
    ...run(10, 11, 13, 22),
    [12, 13, 21],
    [13, 14, 20],
    [14, 15, 19],
    ...run(15, 16, 15, 19),
  ],
  hair: [
    [-1, 13, 17],
    [0, 11, 19],
    [1, 10, 20],
    [2, 9, 21],
    [3, 9, 22],
    [4, 9, 21],
    [5, 9, 16],
    [5, 19, 22],
    [6, 9, 15],
    ...run(7, 9, 9, 14),
    ...run(10, 11, 10, 13),
    [12, 11, 12],
  ],
  ear: [
    [8, 13, 14],
    [9, 13, 14],
  ],
} satisfies Record<string, Rows>;

/** A side leg leaning so its foot is `dx` from under the hip. */
function sideLeg(leg: Leg): Rows {
  return SIDE.leg.map(([y, a, b]) => {
    const lean = Math.round((leg.dx * (y - 44)) / 18);
    return [y - leg.lift, a + lean, b + lean] as const;
  });
}

function sideLegs(c: PartCanvas, near: Leg, far: Leg, bob: number): void {
  part(c, TROUSERS_FAR, sideLeg(far));
  part(c, BOOTS_FAR, SIDE.boot, far.dx, -far.lift);
  part(c, TROUSERS, [...shift(SIDE.hips, 0, bob), ...sideLeg(near)]);
  part(c, BOOTS, SIDE.boot, near.dx, -near.lift);
}

function sideHead(c: PartCanvas, dx: number, b: number): void {
  part(c, SKIN, SIDE.head, dx, b);
  part(c, HAIR, SIDE.hair, dx, b);
  part(c, SKIN, SIDE.ear, dx, b);
  const face = (colour: string, rows: Rows) =>
    c.detail(colour, rows, OX + dx, OY + b);
  face(BROW, [
    [7, 18, 21],
    [8, 20, 20],
    [9, 20, 20],
  ]);
  face(MOUTH, [[12, 20, 21]]);
  face(STUBBLE, [
    [11, 17, 17],
    [12, 18, 18],
    [13, 16, 16],
    [11, 21, 21],
  ]);
}

interface SidePose {
  bob: number;
  near: Leg;
  far: Leg;
  /** The far arm's swing, in pixels forward. */
  swing: number;
  coil: [number, number, number];
}

function sideFrame(p: SidePose): PixelMap {
  const c = new PartCanvas(PLAYER_FRAME, PLAYER_FRAME, SCALE);
  const b = p.bob;
  part(c, SHIRT_FAR, SIDE.farArm, p.swing, b);
  part(c, SKIN_FAR, SIDE.farHand, p.swing, b);
  sideLegs(c, p.near, p.far, b);
  const [cx, cy, rx] = p.coil;
  coil(c, cx, cy, rx);
  bar(c, STEEL, 24, 41 + b, cx - 3, cy - 2, 2);
  part(c, SHIRT, SIDE.shirt, 0, b);
  part(c, SCARF, SIDE.scarf, 0, b);
  part(c, SCARF, SIDE.scarfTail, -b, b);
  part(c, SHIRT, SIDE.nearArm, 0, b);
  part(c, SKIN, SIDE.forearm, 0, b);
  sideHead(c, 0, b);
  return c.finish();
}

// --- Digging (profile, facing right) ----------------------------------------

interface DigPose {
  bob: number;
  near: Leg;
  /** Top of the shovel handle and the blade's top. */
  top: [number, number];
  blade: [number, number];
  /** Sand on the blade. */
  load: boolean;
}

const DIG_POSES: DigPose[] = [
  {
    bob: 0,
    near: { dx: 2, lift: 0 },
    top: [28, 14],
    blade: [36, 38],
    load: false,
  },
  {
    bob: 2,
    near: { dx: 2, lift: 0 },
    top: [30, 30],
    blade: [33, 63],
    load: false,
  },
  {
    bob: 3,
    near: { dx: 9, lift: 5 },
    top: [30, 33],
    blade: [33, 66],
    load: false,
  },
  {
    bob: 2,
    near: { dx: 2, lift: 0 },
    top: [22, 34],
    blade: [38, 58],
    load: true,
  },
];

/**
 * Raise the shovel, drive it in, stamp on it, lift the sand. The detector
 * is put away for it.
 */
function digFrame(i: number): PixelMap {
  const c = new PartCanvas(PLAYER_FRAME, PLAYER_FRAME, SCALE);
  const p = DIG_POSES[i];
  const b = p.bob;
  const lean = b >= 2 ? 2 : 0;
  const [tx, ty] = p.top;
  const [bx, by] = p.blade;
  const along = (t: number) =>
    [Math.round(tx + (bx - tx) * t), Math.round(ty + (by - ty) * t)] as const;
  const [fx, fy] = along(0.15);
  const [nx, ny] = along(0.55);
  // The far arm reaches the top of the handle, behind everything.
  bar(c, SHIRT_FAR, 15 + lean, 21 + b, fx, fy, 4);
  sideLegs(c, p.near, { dx: -4, lift: 0 }, b);
  if (i >= 1) {
    part(c, DIRT, [
      [69, 30, 40],
      [70, 28, 42],
      [71, 27, 43],
    ]);
  }
  part(c, SHIRT, SIDE.shirt, lean, b);
  part(c, SCARF, SIDE.scarf, lean, b);
  bar(c, WOOD, tx, ty, bx, by, 2);
  part(c, STEEL, [
    ...run(by, by + 4, bx - 2, bx + 2),
    [by + 5, bx - 1, bx + 1],
  ]);
  if (p.load) {
    part(c, DIRT, [
      [by - 2, bx - 2, bx + 2],
      [by - 1, bx - 3, bx + 3],
    ]);
  }
  part(c, SKIN_FAR, run(fy - 1, fy + 1, fx - 1, fx + 1));
  // Near arm: sleeve to the elbow, forearm to the hand low on the handle.
  const ex = Math.round((17 + lean + nx) / 2);
  const ey = Math.round((21 + b + ny) / 2);
  bar(c, SHIRT, 17 + lean, 21 + b, ex, ey, 5);
  bar(c, SKIN, ex, ey, nx, ny, 4);
  sideHead(c, lean, b);
  return c.finish();
}

// --- Animations -------------------------------------------------------------

type Action = 'idle' | 'walk' | 'sweep';

/** Idle breathes: the upper body sinks 1 px for half the cycle. */
const BREATH = [0, 0, 1, 1];

function front(action: Action, i: number, back: boolean): PixelMap {
  const walk = action === 'walk';
  // A step: one foot lifts, both down (body dips), the other lifts.
  const lifts: [number, number][] = [
    [3, 0],
    [0, 0],
    [0, 3],
    [0, 0],
  ];
  const [nearLift, farLift] = walk ? lifts[i] : [0, 0];
  const sweepX = back ? [-12, -7, -1, -7] : [-12, -6, 1, -6];
  const pose: FrontPose = {
    bob: walk ? i % 2 : action === 'idle' ? BREATH[i] : 0,
    near: { dx: 0, lift: nearLift },
    far: { dx: 0, lift: farLift },
    swing: walk ? [1, 0, -1, 0][i] : 0,
    coil: [action === 'sweep' ? sweepX[i] : back ? -9 : -8, back ? 61 : 68],
  };
  return back ? backFrame(pose) : frontFrame(pose);
}

function side(action: Action, i: number): PixelMap {
  const walk = action === 'walk';
  const steps: [Leg, Leg, number][] = [
    [{ dx: 6, lift: 0 }, { dx: -6, lift: 0 }, -3],
    [STILL, { dx: 0, lift: 3 }, 0],
    [{ dx: -6, lift: 0 }, { dx: 6, lift: 0 }, 3],
    [{ dx: 0, lift: 3 }, STILL, 0],
  ];
  const [near, far, swing] = walk
    ? steps[i]
    : [{ dx: 2, lift: 0 }, { dx: -2, lift: 0 }, 0];
  const sweep: [number, number, number][] = [
    [33, 69, 7],
    [36, 67, 6],
    [39, 65, 5],
    [36, 67, 6],
  ];
  return sideFrame({
    // In a side walk the contact frames (0, 2) are the low ones.
    bob: walk ? 1 - (i % 2) : action === 'idle' ? BREATH[i] : 0,
    near,
    far,
    swing,
    coil: action === 'sweep' ? sweep[i] : [36, 69, 7],
  });
}

const FPS: Record<Action | 'dig', number> = {
  idle: 3,
  walk: 8,
  sweep: 6,
  dig: 6,
};

function four(build: (i: number) => PixelMap): PixelMap[] {
  return [0, 1, 2, 3].map(build);
}

/**
 * Every player animation, keyed by its tag (docs/ART.md › Naming):
 * `idle-<facing>`, `walk-<facing>`, `sweep-<facing>`, `dig-left`, `dig-right`.
 */
export function buildPlayerAnims(): Record<string, PlayerAnim> {
  const anims: Record<string, PlayerAnim> = {};
  for (const action of ['idle', 'walk', 'sweep'] as const) {
    const fps = FPS[action];
    anims[`${action}-down`] = {
      frames: four((i) => front(action, i, false)),
      fps,
    };
    anims[`${action}-up`] = {
      frames: four((i) => front(action, i, true)),
      fps,
    };
    anims[`${action}-right`] = { frames: four((i) => side(action, i)), fps };
    anims[`${action}-left`] = {
      frames: anims[`${action}-right`].frames.map(mirror),
      fps,
    };
  }
  anims['dig-right'] = { frames: four(digFrame), fps: FPS.dig };
  anims['dig-left'] = {
    frames: anims['dig-right'].frames.map(mirror),
    fps: FPS.dig,
  };
  return anims;
}
