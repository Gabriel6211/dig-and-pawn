import { describe, expect, it } from 'vitest';
import { RARITY_MULTIPLIER, SCRAP_VALUE_FACTOR } from '../data/balance';
import { ITEMS } from '../data/items';
import {
  RARITIES,
  type ItemDef,
  type ItemInstance,
  type Rarity,
} from '../types/items';
import { conditionCurve, conditionLabel, estimatedValue } from './value';

function testItem(id: string, rarity: Rarity, baseValue: number): ItemDef {
  return {
    id,
    name: id,
    description: '',
    rarity,
    baseValue,
    material: 'other',
    depthRange: [0, 100],
    fragility: 0,
    locationIds: ['test'],
    sprite: id,
  };
}
const TEST_ITEMS: ItemDef[] = RARITIES.map((rarity) =>
  testItem(rarity, rarity, 10),
);

function found(defId: string, condition: number): ItemInstance {
  return { uid: 'u1', defId, condition, foundAt: 'test', foundDay: 1 };
}

describe('conditionLabel', () => {
  it.each([
    [100, 'Mint'],
    [95, 'Mint'],
    [94, 'Good'],
    [75, 'Good'],
    [74, 'Worn'],
    [45, 'Worn'],
    [44, 'Damaged'],
    [1, 'Damaged'],
    [0, 'Broken'],
  ])('%i is %s', (condition, label) => {
    expect(conditionLabel(condition)).toBe(label);
  });

  it('labels each dig outcome differently (100, 65, 30)', () => {
    expect([100, 65, 30].map(conditionLabel)).toEqual([
      'Mint',
      'Worn',
      'Damaged',
    ]);
  });

  it('clamps out-of-range conditions', () => {
    expect(conditionLabel(150)).toBe('Mint');
    expect(conditionLabel(-5)).toBe('Broken');
  });
});

describe('conditionCurve', () => {
  it('is 1 at condition 100 and scrap value at 0', () => {
    expect(conditionCurve(100)).toBe(1);
    expect(conditionCurve(0)).toBe(SCRAP_VALUE_FACTOR);
  });

  it('punishes damage more than a straight line', () => {
    expect(conditionCurve(65)).toBeCloseTo(0.524, 3);
    expect(conditionCurve(30)).toBeCloseTo(0.164, 3);
    expect(conditionCurve(50)).toBeLessThan(0.5);
  });

  it('never goes down as condition goes up', () => {
    for (let c = 1; c <= 100; c++) {
      expect(conditionCurve(c)).toBeGreaterThanOrEqual(conditionCurve(c - 1));
    }
  });

  it('clamps out-of-range conditions', () => {
    expect(conditionCurve(120)).toBe(1);
    expect(conditionCurve(-10)).toBe(SCRAP_VALUE_FACTOR);
  });
});

describe('estimatedValue', () => {
  it('multiplies base value by the rarity multiplier at mint', () => {
    for (const rarity of RARITIES) {
      expect(estimatedValue(found(rarity, 100), {}, TEST_ITEMS)).toBe(
        10 * RARITY_MULTIPLIER[rarity],
      );
    }
  });

  it('applies the condition curve and rounds to whole dollars', () => {
    // 10 × 5 (rare) × 0.524 = 26.2
    expect(estimatedValue(found('rare', 65), {}, TEST_ITEMS)).toBe(26);
    // 10 × 30 (legendary) × 0.164 = 49.3
    expect(estimatedValue(found('legendary', 30), {}, TEST_ITEMS)).toBe(49);
  });

  it('gives a broken item its scrap value', () => {
    // 10 × 30 × 0.05 = 15
    expect(estimatedValue(found('legendary', 0), {}, TEST_ITEMS)).toBe(15);
  });

  it('applies the sell price multiplier', () => {
    expect(
      estimatedValue(
        found('epic', 100),
        { sellPriceMultiplier: 1.25 },
        TEST_ITEMS,
      ),
    ).toBe(150);
  });

  it('is never below $1', () => {
    expect(estimatedValue(found('common', 0), {}, TEST_ITEMS)).toBe(1);
  });

  it('uses the real item data by default', () => {
    const def = ITEMS[0];
    expect(estimatedValue(found(def.id, 100))).toBe(
      Math.max(1, Math.round(def.baseValue * RARITY_MULTIPLIER[def.rarity])),
    );
  });

  it('throws for an unknown item id', () => {
    expect(() => estimatedValue(found('nope', 100), {}, TEST_ITEMS)).toThrow(
      /nope/,
    );
  });
});
