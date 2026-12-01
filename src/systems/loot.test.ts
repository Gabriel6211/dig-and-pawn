import { describe, expect, it } from 'vitest';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import { RARITIES, type ItemDef, type Rarity } from '../types/items';
import type { LocationDef } from '../types/locations';
import { rarityWeightsAtDepth, rollTarget, type LootModifiers } from './loot';
import { createRng } from './rng';

// A test location where every item fits every depth from 0 to 100 cm, so the
// counts only depend on the junk ratio and rarity weights.
function testItem(id: string, rarity: Rarity, junk = false): ItemDef {
  return {
    id,
    name: id,
    description: '',
    rarity,
    baseValue: 1,
    material: 'other',
    depthRange: [0, 100],
    fragility: 0,
    locationIds: ['test'],
    sprite: id,
    junk,
  };
}
const TEST_ITEMS: ItemDef[] = [
  testItem('junk', 'common', true),
  ...RARITIES.map((rarity) => testItem(rarity, rarity)),
];
const WEIGHTS = { common: 50, uncommon: 25, rare: 15, epic: 7, legendary: 3 };
const TEST_LOCATION: LocationDef = {
  id: 'test',
  name: 'Test',
  description: '',
  tier: 1,
  unlockCost: 0,
  runSecondsModifier: 1,
  groundHardness: 1,
  groundTint: 0xffffff,
  targetCount: 10,
  junkRatio: 0.4,
  lootTable: {
    rarityWeights: WEIGHTS,
    itemIds: TEST_ITEMS.map((item) => item.id),
  },
};

const ROLLS = 10_000;

/** Rolls ROLLS targets and returns the share (0–1) of junk and of each rarity. */
function shares(
  depthCm: number,
  modifiers: LootModifiers = {},
  location = TEST_LOCATION,
  items: readonly ItemDef[] = TEST_ITEMS,
) {
  const rng = createRng(1234);
  const counts: Record<Rarity | 'junk', number> = {
    junk: 0,
    common: 0,
    uncommon: 0,
    rare: 0,
    epic: 0,
    legendary: 0,
  };
  for (let i = 0; i < ROLLS; i++) {
    const item = rollTarget(location, depthCm, modifiers, rng, items);
    counts[item.junk ? 'junk' : item.rarity]++;
  }
  const result = { ...counts };
  for (const key of Object.keys(result) as (keyof typeof result)[]) {
    result[key] /= ROLLS;
  }
  return result;
}

/** Share of rolls that were rare, epic or legendary. */
const rareOrBetter = (s: ReturnType<typeof shares>) =>
  s.rare + s.epic + s.legendary;

describe('rollTarget', () => {
  it('rolls junk at about the location junk ratio', () => {
    expect(shares(0).junk).toBeCloseTo(0.4, 1);
  });

  it('rolls rarities in proportion to the weights at the surface', () => {
    const noJunk = { ...TEST_LOCATION, junkRatio: 0 };
    const s = shares(0, {}, noJunk);
    for (const rarity of RARITIES) {
      // Within 2 percentage points of the weight's share of the total (100).
      expect(Math.abs(s[rarity] - WEIGHTS[rarity] / 100)).toBeLessThan(0.02);
    }
  });

  it('shifts rarity up for deeper targets', () => {
    const shallow = shares(0);
    const deep = shares(50);
    expect(rareOrBetter(deep)).toBeGreaterThan(rareOrBetter(shallow) * 1.5);
    expect(deep.legendary).toBeGreaterThan(shallow.legendary * 2);
    expect(deep.common).toBeLessThan(shallow.common);
  });

  it('reduces junk with discrimination', () => {
    expect(shares(0, { discrimination: 0.5 }).junk).toBeCloseTo(0.2, 1);
    expect(shares(0, { discrimination: 1 }).junk).toBe(0);
  });

  it('gives the same item for the same seed', () => {
    const beach = LOCATIONS[0];
    const roll = (seed: number) => {
      const rng = createRng(seed);
      return Array.from(
        { length: 20 },
        () => rollTarget(beach, 30, {}, rng).id,
      );
    };
    expect(roll(99)).toEqual(roll(99));
  });

  it('picks a Beach item that fits the depth whenever its rarity has one', () => {
    const beach = LOCATIONS[0];
    const beachItems = ITEMS.filter((i) =>
      beach.lootTable.itemIds.includes(i.id),
    );
    const fits = (item: ItemDef, depth: number) =>
      item.depthRange[0] <= depth && depth <= item.depthRange[1];
    const rng = createRng(5);
    for (let i = 0; i < 2000; i++) {
      const depth = rng.int(0, 60);
      const item = rollTarget(beach, depth, {}, rng);
      expect(beach.lootTable.itemIds).toContain(item.id);
      const sameKindFits = beachItems.some(
        (other) =>
          other.rarity === item.rarity &&
          !!other.junk === !!item.junk &&
          fits(other, depth),
      );
      if (sameKindFits) expect(fits(item, depth)).toBe(true);
    }
  });

  it('on the real Beach, deeper means better loot and every rarity can still drop', () => {
    const shallow = shares(10, {}, LOCATIONS[0], ITEMS);
    const deep = shares(55, {}, LOCATIONS[0], ITEMS);
    // No Beach junk is buried below 30 cm.
    expect(deep.junk).toBe(0);
    // Junk fades with depth: 0.5 × (1 − 10/40) at 10 cm.
    expect(shallow.junk).toBeCloseTo(0.375, 1);
    // Among non-junk finds, rare-or-better goes up with depth...
    const better = (s: ReturnType<typeof shares>) =>
      rareOrBetter(s) / (1 - s.junk);
    expect(better(deep)).toBeGreaterThan(better(shallow) * 1.5);
    // ...but the location's weights still matter: commons don't vanish and
    // legendaries stay rare.
    expect(deep.common).toBeGreaterThan(0.1);
    expect(deep.legendary).toBeLessThan(0.1);
    expect(shallow.legendary).toBeGreaterThan(0);
  });

  it('on the real Beach, 30 cm is clearly better than 10 cm', () => {
    const at10 = shares(10, {}, LOCATIONS[0], ITEMS);
    const at30 = shares(30, {}, LOCATIONS[0], ITEMS);
    expect(at30.junk).toBeLessThan(at10.junk / 2);
    expect(rareOrBetter(at30)).toBeGreaterThan(rareOrBetter(at10) * 1.5);
  });

  it('falls back to the closest item of the rolled rarity when none fits', () => {
    const rng = createRng(1);
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      seen.add(rollTarget(LOCATIONS[0], 500, {}, rng).id);
    }
    // At 500 cm only each rarity's deepest-reaching Beach item can win.
    const deepest = [
      'fishing-lure',
      'wheat-penny',
      'silver-ring',
      'silver-dollar',
      'wedding-band',
      'pocket-watch',
      'spanish-escudo',
    ];
    for (const id of seen) expect(deepest).toContain(id);
    expect(seen).toContain('spanish-escudo');
  });
});

describe('rarityWeightsAtDepth', () => {
  it('leaves weights unchanged at 0 cm and never boosts common', () => {
    const surface = rarityWeightsAtDepth(TEST_LOCATION, 0);
    expect(surface.map((e) => e.weight)).toEqual([50, 25, 15, 7, 3]);
    expect(rarityWeightsAtDepth(TEST_LOCATION, 50)[0].weight).toBe(50);
  });

  it('leaves out rarities the location never drops', () => {
    const commonOnly = {
      ...TEST_LOCATION,
      lootTable: { ...TEST_LOCATION.lootTable, rarityWeights: { common: 1 } },
    };
    expect(rarityWeightsAtDepth(commonOnly, 30)).toEqual([
      { value: 'common', weight: 1 },
    ]);
  });
});
