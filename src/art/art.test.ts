import { describe, expect, it } from 'vitest';
import paletteHex from '../../art/palette/endesga-32.hex?raw';
import { ITEMS } from '../data/items';
import type { Rarity } from '../types/items';
import { CUSTOMER_TYPE_IDS } from '../systems/customers';
import { CUSTOMER_ART, CUSTOMER_VARIANTS } from './customers';
import { ITEM_ICONS } from './itemIcons';
import { CLEAR, PALETTE, type PixelMap } from './palette';
import {
  FRAME_BORDER,
  FRAME_SIZE,
  legendaryShineFrames,
  RARITY_RAMP,
  rarityFrame,
} from './rarityFrames';
import {
  CASE_PLATE,
  CASE_TOP_ROW,
  SHOP_INTERIOR,
  shopDecor,
} from './shopInterior';

const ICON_SIZE = 24;
const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

/** Every [x, y, pixel] of a map. */
function* pixels(map: PixelMap): Generator<[number, number, string]> {
  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[y].length; x++) yield [x, y, map[y][x]];
  }
}

function expectSize(map: PixelMap, size: number): void {
  expect(map).toHaveLength(size);
  for (const row of map) expect(row).toHaveLength(size);
}

function expectPaletteOnly(map: PixelMap): void {
  for (const [x, y, p] of pixels(map)) {
    if (p !== CLEAR && !(p in PALETTE)) {
      throw new Error(`'${p}' at ${x},${y} is not a palette key`);
    }
  }
}

describe('palette', () => {
  it('is exactly Endesga 32 (art/palette/endesga-32.hex)', () => {
    const file = paletteHex
      .split(/\s+/)
      .filter(Boolean)
      .map((h) => `#${h.toLowerCase()}`);
    expect(file).toHaveLength(32);
    expect(Object.keys(PALETTE)).toHaveLength(32);
    expect(new Set(Object.values(PALETTE))).toEqual(new Set(file));
  });
});

describe('item icons', () => {
  it('exist for every item, and only for items', () => {
    const sprites = ITEMS.map((item) => item.sprite).sort();
    expect(Object.keys(ITEM_ICONS).sort()).toEqual(sprites);
  });

  it.each(Object.entries(ITEM_ICONS))(
    '%s is 24x24 and uses only palette colours',
    (_, map) => {
      expectSize(map, ICON_SIZE);
      expectPaletteOnly(map);
    },
  );

  // docs/ART.md: a 1 px #181425 outline all round. So no coloured pixel may
  // touch a transparent pixel or the edge of the canvas.
  it.each(Object.entries(ITEM_ICONS))('%s has a closed outline', (_, map) => {
    const sides = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [x, y, p] of pixels(map)) {
      if (p === CLEAR || p === 'o') continue;
      for (const [dx, dy] of sides) {
        const next = map[y + dy]?.[x + dx];
        if (next === undefined || next === CLEAR) {
          throw new Error(`'${p}' at ${x},${y} has no outline`);
        }
      }
    }
  });
});

describe('rarity frames', () => {
  it.each(RARITIES)('%s is a 28x28 border in palette colours', (rarity) => {
    const frame = rarityFrame(rarity);
    expectSize(frame, FRAME_SIZE);
    expectPaletteOnly(frame);
    for (const [x, y, p] of pixels(frame)) {
      const edge = Math.min(x, y, FRAME_SIZE - 1 - x, FRAME_SIZE - 1 - y);
      if (edge >= FRAME_BORDER) expect(p).toBe(CLEAR);
    }
    // The inner ring, which the eye reads as "the" colour, is the base.
    expect(frame[FRAME_SIZE / 2][1]).toBe(RARITY_RAMP[rarity].base);
  });

  it('gives each rarity its own colour', () => {
    const bases = RARITIES.map((r) => RARITY_RAMP[r].base);
    expect(new Set(bases).size).toBe(RARITIES.length);
  });

  it('legendary shine sweeps across the whole border and adds no pixels', () => {
    const frames = legendaryShineFrames();
    expect(frames.length).toBeGreaterThan(5);
    const plain = rarityFrame('legendary');
    const light = RARITY_RAMP.legendary.light;
    const touched = new Set<string>();
    for (const frame of frames) {
      expectSize(frame, FRAME_SIZE);
      expectPaletteOnly(frame);
      for (const [x, y, p] of pixels(frame)) {
        expect(p === CLEAR).toBe(plain[y][x] === CLEAR);
        if (p === 'W' || (p === light && plain[y][x] !== light)) {
          touched.add(`${x},${y}`);
        }
      }
    }
    // Every border pixel the shine can brighten does get brightened.
    for (const [x, y, p] of pixels(plain)) {
      if (p !== CLEAR && p !== light)
        expect(touched.has(`${x},${y}`)).toBe(true);
    }
  });
});

describe('shop interior (A6)', () => {
  it.each(Object.entries(SHOP_INTERIOR))(
    '%s is a rectangle in palette colours',
    (_, map) => {
      expect(map.length).toBeGreaterThan(0);
      for (const row of map) expect(row).toHaveLength(map[0].length);
      expectPaletteOnly(map);
    },
  );

  it('tiles have no transparent pixels, so they join seamlessly', () => {
    for (const key of ['shop-wallpaper', 'shop-wainscot', 'shop-floor']) {
      for (const [x, y, p] of pixels(SHOP_INTERIOR[key])) {
        if (p === CLEAR) throw new Error(`${key} is clear at ${x},${y}`);
      }
    }
  });

  it('the case has a cabinet top at CASE_TOP_ROW and room for the price plate', () => {
    const map = SHOP_INTERIOR['shop-case'];
    expect(map[CASE_TOP_ROW]).not.toContain(CLEAR);
    expect(map.length).toBeGreaterThanOrEqual(
      CASE_PLATE.row + CASE_PLATE.height,
    );
  });

  it('gets cosier with every extra shelf', () => {
    const extras = (n: number) =>
      Object.values(shopDecor(n)).filter(Boolean).length;
    expect(shopDecor(3)).toEqual({ map: false, sconces: false, plant: false });
    for (let n = 3; n < 6; n++) expect(extras(n + 1)).toBe(extras(n) + 1);
  });
});

describe('customers (A6)', () => {
  it.each(Object.entries(CUSTOMER_ART))(
    '%s is a rectangle in palette colours, standing on its bottom row',
    (_, map) => {
      for (const row of map) expect(row).toHaveLength(map[0].length);
      expectPaletteOnly(map);
      expect(map[map.length - 1].replaceAll(CLEAR, '')).not.toBe('');
    },
  );

  it('every customer type has art, in more than one colour', () => {
    for (const type of CUSTOMER_TYPE_IDS) {
      const keys = CUSTOMER_VARIANTS[type];
      expect(keys.length).toBeGreaterThan(1);
      for (const key of keys) expect(CUSTOMER_ART[key]).toBeDefined();
      // A variant really changes some colours.
      expect(CUSTOMER_ART[keys[1]]).not.toEqual(CUSTOMER_ART[keys[0]]);
    }
  });

  // Near-black inside the figure (sunglasses) is fine; on its edge it reads
  // as the outline the owner didn't want.
  it('have no near-black outline (owner feedback on A3)', () => {
    for (const map of Object.values(CUSTOMER_ART)) {
      for (const [x, y, p] of pixels(map)) {
        if (p !== 'o') continue;
        const around = [
          map[y - 1]?.[x],
          map[y + 1]?.[x],
          map[y][x - 1],
          map[y][x + 1],
        ];
        if (around.some((q) => q === undefined || q === CLEAR)) {
          throw new Error(`#181425 on the edge at ${x},${y}`);
        }
      }
    }
  });
});
