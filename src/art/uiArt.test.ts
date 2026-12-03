import { describe, expect, it } from 'vitest';
import { UPGRADES } from '../data/upgrades';
import { CLEAR, PALETTE, type PixelMap } from './palette';
import {
  BUTTON_STATES,
  buttonFrame,
  type FrameArt,
  insetFrame,
  panelFrame,
  tooltipFrame,
} from './uiFrames';
import {
  CHECK_BADGE,
  COIN_ICON,
  dotTile,
  fromRects,
  LOCK_BADGE,
} from './treeArt';
import { CURSOR_MAP, HAND_MAP, HAND_TIP, UI_ICONS } from './uiIcons';
import { UPGRADE_ICONS } from './upgradeIcons';

function expectPaletteOnly(map: PixelMap): void {
  map.forEach((row, y) =>
    [...row].forEach((p, x) => {
      if (p !== CLEAR && !(p in PALETTE)) {
        throw new Error(`'${p}' at ${x},${y} is not a palette key`);
      }
    }),
  );
}

function expectSize(map: PixelMap, width: number, height = width): void {
  expect(map).toHaveLength(height);
  for (const row of map) expect(row).toHaveLength(width);
}

/** No coloured pixel may touch a transparent pixel or the canvas edge. */
function expectClosedOutline(map: PixelMap): void {
  map.forEach((row, y) =>
    [...row].forEach((p, x) => {
      if (p === CLEAR || p === 'o') return;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const next = map[y + dy]?.[x + dx];
        if (next === undefined || next === CLEAR) {
          throw new Error(`'${p}' at ${x},${y} has no outline`);
        }
      }
    }),
  );
}

const FRAMES: [string, FrameArt][] = [
  ['panel', panelFrame()],
  ['inset', insetFrame()],
  ['inset-selected', insetFrame(true)],
  ['tooltip', tooltipFrame()],
  ...BUTTON_STATES.map((s): [string, FrameArt] => [
    `button-${s}`,
    buttonFrame(s),
  ]),
];

describe('UI frames', () => {
  it.each(FRAMES)('%s is square, in palette colours', (_, art) => {
    expectSize(art.map, art.size);
    expectPaletteOnly(art.map);
    expect(art.size).toBeGreaterThan(2 * art.corner);
  });

  // 9-slice: the edges stretch, so every row (and column) must be one colour
  // all along the stretched middle, or stretching would smear a pattern.
  it.each(FRAMES)('%s stretches cleanly', (_, { map, size, corner }) => {
    for (let i = 0; i < size; i++) {
      const row = map[i].slice(corner, size - corner);
      expect(new Set(row).size, `row ${i}`).toBe(1);
      const column = map.slice(corner, size - corner).map((r) => r[i]);
      expect(new Set(column).size, `column ${i}`).toBe(1);
    }
  });

  it.each(FRAMES)('%s has a dark outline and a filled middle', (_, art) => {
    const mid = Math.floor(art.size / 2);
    expect(art.map[0][mid]).toBe('o');
    expect(art.map[mid][0]).toBe('o');
    expect(art.map[mid][mid]).not.toBe(CLEAR);
  });

  it('gives every button state its own look', () => {
    const looks = BUTTON_STATES.map((s) => buttonFrame(s).map.join('|'));
    expect(new Set(looks).size).toBe(BUTTON_STATES.length);
  });
});

describe('UI icons', () => {
  it.each(Object.entries(UI_ICONS))(
    '%s is 8x8 in palette colours with an outline',
    (_, map) => {
      expectSize(map, 8);
      expectPaletteOnly(map);
      expectClosedOutline(map);
    },
  );

  it('the cursor is palette-only, outlined, with its tip top-left', () => {
    expectPaletteOnly(CURSOR_MAP);
    expectClosedOutline(CURSOR_MAP);
    expect(CURSOR_MAP[0][0]).toBe('o');
    const width = CURSOR_MAP[0].length;
    for (const row of CURSOR_MAP) expect(row).toHaveLength(width);
  });

  it('the hand is palette-only, outlined, and as tall as the arrow', () => {
    expectPaletteOnly(HAND_MAP);
    expectClosedOutline(HAND_MAP);
    expect(HAND_MAP).toHaveLength(CURSOR_MAP.length);
    expect(HAND_MAP[HAND_TIP.y][HAND_TIP.x]).toBe('o');
    const width = HAND_MAP[0].length;
    for (const row of HAND_MAP) expect(row).toHaveLength(width);
  });
});

describe('upgrade icons', () => {
  it('exist for every upgrade, and only for upgrades', () => {
    const keys = [...new Set(UPGRADES.map((u) => u.icon))].sort();
    expect(Object.keys(UPGRADE_ICONS).sort()).toEqual(keys);
  });

  it.each(Object.entries(UPGRADE_ICONS))(
    '%s is 16x16 in palette colours',
    (_, map) => {
      expectSize(map, 16);
      expectPaletteOnly(map);
    },
  );
});

describe('upgrade tree art', () => {
  it('paints rectangles in order, later ones on top', () => {
    expect(
      fromRects(3, [
        [0, 0, 3, 1, 'o'],
        [1, 0, 1, 2, 'Y'],
      ]),
    ).toEqual(['oYo', '.Y.', '...']);
  });

  it.each([
    ['coin', COIN_ICON, 16],
    ['check', CHECK_BADGE, 10],
    ['lock', LOCK_BADGE, 10],
    ['dots', dotTile(), 22],
  ] as const)('%s is %#x%# in palette colours', (_, map, size) => {
    expectSize(map, size);
    expectPaletteOnly(map);
  });
});
