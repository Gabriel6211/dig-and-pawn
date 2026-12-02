import { describe, expect, it } from 'vitest';
import {
  TIP_CHANCE_AT_FAIR,
  TIP_CHANCE_AT_STEAL,
  TIP_TYPE_MULTIPLIER,
} from '../data/balance';
import type { ItemInstance } from '../types/items';
import { createRng, type Rng } from './rng';
import { rollTip, tipChance } from './tips';

/** A gold chain in mint condition: worth $100. */
const chain: ItemInstance = {
  uid: 'chain',
  defId: 'gold-chain',
  condition: 100,
  foundAt: 'beach',
  foundDay: 1,
};

function rngOf(...floats: number[]): Rng {
  let i = 0;
  return { ...createRng(1), float: () => floats[i++] ?? 0.5 };
}

describe('tipChance', () => {
  it('never tips above a fair price', () => {
    expect(tipChance(1.11, 'tourist')).toBe(0);
    expect(tipChance(1.3, 'collector')).toBe(0);
    expect(tipChance(2, 'tourist', { chanceMultiplier: 10 })).toBe(0);
  });

  it('tips more often the cheaper the price', () => {
    const fair = tipChance(1.1, 'collector');
    const atValue = tipChance(1, 'collector');
    const steal = tipChance(0.8, 'collector');
    expect(fair).toBeCloseTo(TIP_CHANCE_AT_FAIR);
    expect(atValue).toBeGreaterThan(fair);
    expect(steal).toBeGreaterThan(atValue);
    expect(steal).toBeCloseTo(TIP_CHANCE_AT_STEAL);
    // No higher than a steal's chance below it.
    expect(tipChance(0.3, 'collector')).toBeCloseTo(TIP_CHANCE_AT_STEAL);
  });

  it('depends on the customer type', () => {
    expect(tipChance(1, 'tourist')).toBeGreaterThan(tipChance(1, 'collector'));
    expect(tipChance(1, 'collector')).toBeGreaterThan(
      tipChance(1, 'bargainHunter'),
    );
    expect(tipChance(0.8, 'tourist')).toBeCloseTo(
      TIP_CHANCE_AT_STEAL * TIP_TYPE_MULTIPLIER.tourist,
    );
  });

  it('is raised by upgrades but never above 100%', () => {
    expect(tipChance(1, 'collector', { chanceMultiplier: 2 })).toBeCloseTo(
      2 * tipChance(1, 'collector'),
    );
    expect(tipChance(0.5, 'tourist', { chanceMultiplier: 100 })).toBe(1);
  });
});

describe('rollTip', () => {
  it('gives nothing when the roll misses', () => {
    expect(rollTip(chain, 100, 'tourist', {}, rngOf(0.99))).toBe(0);
  });

  it('never tips an overpriced sale, however lucky the roll', () => {
    expect(rollTip(chain, 120, 'tourist', {}, rngOf(0, 1))).toBe(0);
  });

  it('tips 5% to 20% of the price when the roll hits', () => {
    expect(rollTip(chain, 100, 'tourist', {}, rngOf(0, 0))).toBe(5);
    expect(rollTip(chain, 100, 'tourist', {}, rngOf(0, 1))).toBe(20);
    expect(rollTip(chain, 80, 'tourist', {}, rngOf(0, 0.5))).toBe(10);
  });

  it('tips at least $1', () => {
    expect(rollTip(chain, 2, 'tourist', {}, rngOf(0, 0))).toBe(1);
  });

  it('gives the same tips for the same seed', () => {
    const roll = (seed: number) => {
      const rng = createRng(seed);
      return Array.from({ length: 50 }, () =>
        rollTip(chain, 90, 'tourist', {}, rng),
      );
    };
    const tips = roll(42);
    expect(roll(42)).toEqual(tips);
    expect(tips.some((t) => t > 0)).toBe(true);
    expect(tips.some((t) => t === 0)).toBe(true);
    expect(tips.every((t) => t === 0 || (t >= 5 && t <= 18))).toBe(true);
  });
});

describe('Velvet Displays (P3)', () => {
  it('tips on a price that is fair to the customer', () => {
    // $115 is above a fair 110% of $100, but fair against $110.
    expect(rollTip(chain, 115, 'tourist', {}, rngOf(0, 0))).toBe(0);
    expect(
      rollTip(chain, 115, 'tourist', { priceTolerance: 0.1 }, rngOf(0, 0)),
    ).toBe(6);
  });
});
