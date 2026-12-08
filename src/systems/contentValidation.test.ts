import { describe, expect, it } from 'vitest';
import { COLLECTION_SETS } from '../data/collections';
import { DETECTORS } from '../data/detectors';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import { UPGRADES } from '../data/upgrades';
import type { ItemDef } from '../types/items';
import type { LocationDef } from '../types/locations';
import type { UpgradeDef } from '../types/upgrades';
import { validateContent, type Content } from './contentValidation';

describe('game content', () => {
  it('has no mistakes', () => {
    expect(
      validateContent({
        items: ITEMS,
        locations: LOCATIONS,
        upgrades: UPGRADES,
        sets: COLLECTION_SETS,
        detectorIds: DETECTORS.map((d) => d.id),
      }),
    ).toEqual([]);
  });

  it('seeds the Beach with about 20 items, including junk', () => {
    const beach = LOCATIONS.find((loc) => loc.id === 'beach');
    expect(beach?.lootTable.itemIds.length).toBeGreaterThanOrEqual(18);
    expect(ITEMS.some((item) => item.junk)).toBe(true);
  });
});

// The checks below feed deliberately broken data in, to prove each check really fires.
// A check that never fires would let the "has no mistakes" test pass on bad data.

function item(overrides: Partial<ItemDef> = {}): ItemDef {
  return {
    id: 'coin',
    name: 'Coin',
    description: '',
    rarity: 'common',
    baseValue: 1,
    material: 'copper',
    depthRange: [0, 10],
    fragility: 0.5,
    digSteps: 5,
    locationIds: ['park'],
    sprite: 'item-coin',
    ...overrides,
  };
}

function location(overrides: Partial<LocationDef> = {}): LocationDef {
  return {
    id: 'park',
    name: 'Park',
    description: '',
    tier: 1,
    unlockCost: 0,
    groundHardness: 1,
    targetCount: 10,
    junkRatio: 0,
    lootTable: { rarityWeights: { common: 1 }, itemIds: ['coin'] },
    ...overrides,
  };
}

function upgrade(overrides: Partial<UpgradeDef> = {}): UpgradeDef {
  return {
    id: 'bag-1',
    branch: 'gear',
    name: 'Bigger Bag',
    description: '',
    cost: 10,
    prerequisites: [],
    effects: [{ stat: 'bagSlots', add: 2 }],
    icon: 'upgrade-bag',
    x: 0,
    y: 0,
    ...overrides,
  };
}

function check(content: Partial<Content>): string[] {
  return validateContent({
    items: [item()],
    locations: [location()],
    upgrades: [upgrade()],
    sets: [],
    detectorIds: ['rusty'],
    ...content,
  });
}

describe('validateContent', () => {
  it('accepts the minimal valid fixture', () => {
    expect(check({})).toEqual([]);
  });

  it('catches duplicate ids', () => {
    expect(check({ items: [item(), item()] })).toContain(
      'duplicate item id "coin"',
    );
    expect(check({ upgrades: [upgrade(), upgrade()] })).toContain(
      'duplicate upgrade id "bag-1"',
    );
    expect(check({ locations: [location(), location()] })).toContain(
      'duplicate location id "park"',
    );
  });

  it('catches set mistakes', () => {
    const set = {
      id: 'coins',
      name: 'Coins',
      locationId: 'park',
      rewardText: '',
      effects: [{ stat: 'displaySlots' as const, add: 1 }],
    };
    expect(check({ items: [item({ setId: 'gone' })] })).toContain(
      'item "coin": unknown set "gone"',
    );
    expect(check({ sets: [set] })).toEqual([
      'set "coins": has no items',
      'set "coins": sets can\'t add shelves',
    ]);
    expect(
      check({
        items: [item({ setId: 'coins' })],
        sets: [{ ...set, locationId: 'moon', effects: [] }],
      }),
    ).toEqual([
      'item "coin": in set "coins" but not found at its location',
      'set "coins": unknown location "moon"',
      'set "coins": has no effects',
    ]);
  });

  it('catches an item pointing at a missing location', () => {
    expect(
      check({ items: [item({ locationIds: ['park', 'moon'] })] }),
    ).toContain('item "coin": unknown location "moon"');
  });

  it('catches a loot table pointing at a missing item', () => {
    const errors = check({
      locations: [
        location({
          lootTable: {
            rarityWeights: { common: 1 },
            itemIds: ['coin', 'ghost'],
          },
        }),
      ],
    });
    expect(errors).toContain(
      'location "park": loot table has unknown item "ghost"',
    );
  });

  it('catches an item and a location that disagree', () => {
    const notInTable = check({
      locations: [location({ lootTable: { rarityWeights: {}, itemIds: [] } })],
    });
    expect(notInTable).toContain(
      'item "coin": lists location "park", but that location\'s loot table doesn\'t include it',
    );

    const notListed = check({
      items: [item(), item({ id: 'ring', locationIds: [] })],
      locations: [
        location({
          lootTable: {
            rarityWeights: { common: 1 },
            itemIds: ['coin', 'ring'],
          },
        }),
      ],
    });
    expect(notListed).toContain(
      'location "park": loot table has item "ring", but the item doesn\'t list this location',
    );
  });

  it('catches a rarity a location can drop but has no item for', () => {
    const errors = check({
      locations: [
        location({
          lootTable: {
            rarityWeights: { common: 9, rare: 1 },
            itemIds: ['coin'],
          },
        }),
      ],
    });
    expect(errors).toEqual([
      'location "park": can drop rare but has no rare item',
    ]);
  });

  it('does not count junk as an item of its rarity', () => {
    const errors = check({ items: [item({ junk: true })] });
    expect(errors).toContain(
      'location "park": can drop common but has no common item',
    );
  });

  it('catches a junk ratio with no junk to drop', () => {
    expect(check({ locations: [location({ junkRatio: 0.5 })] })).toContain(
      'location "park": has a junk ratio but no junk items',
    );
  });

  it('catches numbers out of range', () => {
    const errors = check({
      items: [
        item({
          fragility: 1.5,
          digSteps: 11,
          depthRange: [30, 10],
          baseValue: -1,
        }),
      ],
      locations: [location({ junkRatio: 2 })],
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        'item "coin": fragility 1.5 must be 0–1',
        'item "coin": digSteps 11 must be 5–7 for common',
        'item "coin": depthRange [30, 10] must be 0 ≤ min ≤ max',
        'item "coin": baseValue -1 must not be negative',
        'location "park": junkRatio 2 must be 0–1',
      ]),
    );
  });

  it('catches junk that is not common', () => {
    expect(
      check({
        items: [item(), item({ id: 'can', rarity: 'rare', junk: true })],
      }),
    ).toContain('item "can": junk items must be common, not rare');
  });

  it('catches bad upgrade prerequisites and empty effects', () => {
    const errors = check({
      upgrades: [upgrade({ prerequisites: ['bag-1', 'bag-0'], effects: [] })],
    });
    expect(errors).toEqual([
      'upgrade "bag-1": has no effects',
      'upgrade "bag-1": lists itself as a prerequisite',
      'upgrade "bag-1": unknown prerequisite "bag-0"',
    ]);
  });

  it('catches upgrades that need each other', () => {
    const at = (id: string, x: number, prerequisites: string[]) =>
      upgrade({ id, x, prerequisites });
    expect(check({ upgrades: [at('a', 0, ['b']), at('b', 1, ['a'])] })).toEqual(
      ['upgrade prerequisites loop: "a" needs "b" needs "a"'],
    );
    expect(
      check({
        upgrades: [
          at('a', 0, ['b']),
          at('b', 1, ['c']),
          at('c', 2, ['a']),
          at('d', 3, ['a']),
        ],
      }),
    ).toEqual([
      'upgrade prerequisites loop: "a" needs "b" needs "c" needs "a"',
    ]);
    // Two upgrades needing the same one is a fork, not a loop.
    expect(
      check({
        upgrades: [at('a', 0, []), at('b', 1, ['a']), at('c', 2, ['a', 'b'])],
      }),
    ).toEqual([]);
  });

  it('catches upgrades on the same or a fractional tree position', () => {
    const errors = check({
      upgrades: [
        upgrade(),
        upgrade({ id: 'bag-2' }),
        upgrade({ id: 'x', x: -1.5 }),
      ],
    });
    expect(errors).toEqual([
      'upgrade "bag-2": same tree position (0,0) as "bag-1"',
      'upgrade "x": tree position (-1.5, 0) must be whole numbers',
    ]);
  });

  it('catches bad ground and an unknown required detector', () => {
    const errors = check({
      locations: [location({ groundHardness: 0, requiresDetectorId: 'x' })],
    });
    expect(errors).toEqual([
      'location "park": groundHardness 0 must be above 0',
      'location "park": requires unknown detector "x"',
    ]);
  });
});
