import { describe, expect, it } from 'vitest';
import { EXPERT_APPRAISAL_FEE } from '../data/balance';
import { ITEMS } from '../data/items';
import type { ItemInstance } from '../types/items';
import {
  estimateFor,
  estimateGuess,
  estimateText,
  expertAppraise,
  expertFee,
  rangeSpot,
  rangeWidth,
  valueRange,
} from './appraisal';
import { createNewGame } from './state';
import { estimatedValue } from './value';

const item = (uid: string, defId: string, condition = 100): ItemInstance => ({
  uid,
  defId,
  condition,
  foundAt: 'beach',
  foundDay: 1,
});

const RARE = ITEMS.find((d) => d.rarity === 'rare')!.id;
const COMMON = ITEMS.find((d) => d.rarity === 'common' && !d.junk)!.id;

describe('rangeWidth', () => {
  it('starts at 100% of the value', () => {
    expect(rangeWidth(0, 0)).toBe(1);
  });

  it('narrows 30% per Appraisal level', () => {
    expect(rangeWidth(1, 0)).toBeCloseTo(0.7);
    expect(rangeWidth(2, 0)).toBeCloseTo(0.49);
    expect(rangeWidth(3, 0)).toBeCloseTo(0.343);
  });

  it('narrows 10% per sale, counting at most 5 sales', () => {
    expect(rangeWidth(0, 1)).toBeCloseTo(0.9);
    expect(rangeWidth(0, 5)).toBeCloseTo(0.59049);
    expect(rangeWidth(0, 50)).toBe(rangeWidth(0, 5));
  });

  it('never goes below 10%', () => {
    expect(rangeWidth(20, 5)).toBe(0.1);
  });
});

describe('valueRange', () => {
  it('always contains the real value', () => {
    for (let i = 0; i < 300; i++) {
      const found = item(`u${i}`, RARE, i % 101);
      const value = estimatedValue(found);
      for (const level of [0, 1, 3]) {
        const { low, high } = valueRange(found, level, i % 7);
        expect(low).toBeLessThanOrEqual(value);
        expect(high).toBeGreaterThanOrEqual(value);
        expect(low).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('narrows as appraisal improves, each range inside the last', () => {
    for (let i = 0; i < 50; i++) {
      const found = item(`u${i}`, RARE);
      let previous = valueRange(found, 0, 0);
      for (let level = 1; level <= 3; level++) {
        const next = valueRange(found, level, 0);
        expect(next.low).toBeGreaterThanOrEqual(previous.low);
        expect(next.high).toBeLessThanOrEqual(previous.high);
        expect(next.high - next.low).toBeLessThan(previous.high - previous.low);
        previous = next;
      }
    }
  });

  it('narrows as more of that item are sold', () => {
    const found = item('abc', RARE);
    const none = valueRange(found, 0, 0);
    const some = valueRange(found, 0, 3);
    expect(some.high - some.low).toBeLessThan(none.high - none.low);
  });

  it("doesn't centre the range on the value, so the midpoint isn't the answer", () => {
    const spots = Array.from({ length: 100 }, (_, i) =>
      rangeSpot(item(`u${i}`, RARE)),
    );
    expect(Math.min(...spots)).toBeLessThan(0.2);
    expect(Math.max(...spots)).toBeGreaterThan(0.8);
  });

  it('keeps the same range for the same item', () => {
    expect(valueRange(item('abc', RARE), 1, 2)).toEqual(
      valueRange(item('abc', RARE), 1, 2),
    );
  });
});

describe('estimateFor', () => {
  it('shows common items exactly', () => {
    const state = createNewGame();
    const found = item('a', COMMON);
    expect(estimateFor(state, found)).toEqual({
      kind: 'exact',
      value: estimatedValue(found),
    });
    expect(estimateText(estimateFor(state, found), found)).toBe(
      `Value ~$${estimatedValue(found)}`,
    );
  });

  it('hides rare items ("Value ???") until Appraisal 1, even after sales', () => {
    const state = createNewGame();
    state.priceBook[RARE] = { sold: 3 };
    const found = item('a', RARE);
    const estimate = estimateFor(state, found);
    expect(estimate).toEqual({ kind: 'unknown' });
    expect(estimateText(estimate, found)).toBe('Value ???');
  });

  it('shows rare items as a full-width range from Appraisal 1', () => {
    const state = createNewGame();
    state.purchasedUpgradeIds = ['appraisal-1'];
    const found = item('a', RARE);
    const estimate = estimateFor(state, found);
    expect(estimate).toEqual({ kind: 'range', ...valueRange(found, 0, 0) });
    expect(estimateText(estimate, found)).toMatch(/^Est\. \$\d+-\$\d+$/);
  });

  it('shows an appraised item exactly, with or without the upgrade', () => {
    const state = createNewGame();
    const appraised = { ...item('a', RARE), appraised: true };
    expect(estimateText(estimateFor(state, appraised), appraised)).toBe(
      `Value $${estimatedValue(appraised)}`,
    );
  });

  it('narrows with Appraisal levels after the first and with sales', () => {
    const found = item('a', RARE);
    const unlocked = createNewGame();
    unlocked.purchasedUpgradeIds = ['appraisal-1'];
    const skilled = createNewGame();
    skilled.purchasedUpgradeIds = ['appraisal-1', 'appraisal-2'];
    skilled.priceBook[RARE] = { sold: 2 };
    // Level 2 = one narrowing step.
    expect(estimateFor(skilled, found)).toEqual({
      kind: 'range',
      ...valueRange(found, 1, 2),
    });
    const width = (state: typeof unlocked) => {
      const e = estimateFor(state, found);
      return e.kind === 'range' ? e.high - e.low : 0;
    };
    expect(width(skilled)).toBeLessThan(width(unlocked));
  });

  it('guesses the middle of a range, nothing when unknown', () => {
    expect(estimateGuess({ kind: 'range', low: 40, high: 91 })).toBe(66);
    expect(estimateGuess({ kind: 'exact', value: 12 })).toBe(12);
    expect(estimateGuess({ kind: 'unknown' })).toBeNull();
  });
});

describe('expert appraisal', () => {
  it('charges a flat fee by rarity, nothing for items already shown', () => {
    expect(expertFee(item('a', RARE))).toBe(EXPERT_APPRAISAL_FEE.rare);
    expect(expertFee(item('a', COMMON))).toBeNull();
    expect(expertFee({ ...item('a', RARE), appraised: true })).toBeNull();
  });

  it('takes the fee and reveals the value', () => {
    const state = createNewGame();
    state.money = 100;
    state.backroom = [item('a', RARE)];
    const fee = EXPERT_APPRAISAL_FEE.rare!;
    expect(expertAppraise(state, 'a')).toBeNull();
    expect(state.money).toBe(100 - fee);
    expect(state.backroom[0].appraised).toBe(true);
    expect(estimateFor(state, state.backroom[0]).kind).toBe('exact');
    // A second appraisal is refused and costs nothing.
    expect(expertAppraise(state, 'a')).toBe('known');
    expect(state.money).toBe(100 - fee);
  });

  it("refuses when you can't pay or the item isn't in storage", () => {
    const state = createNewGame();
    state.backroom = [item('a', RARE)];
    expect(expertAppraise(state, 'a')).toBe('not-enough-money');
    expect(state.backroom[0].appraised).toBeUndefined();
    expect(expertAppraise(state, 'missing')).toBe('not-found');
  });
});
