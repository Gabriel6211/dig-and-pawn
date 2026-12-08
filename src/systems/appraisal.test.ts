import { describe, expect, it } from 'vitest';
import { EXPERT_APPRAISAL_FEE, PRICE_GUIDE_WIDTH } from '../data/balance';
import { ITEMS } from '../data/items';
import type { ItemInstance } from '../types/items';
import {
  estimateFor,
  estimateGuess,
  estimateText,
  expertAppraise,
  canCallExpert,
  expertFee,
  rangeSpot,
  rangeWidth,
  valueRange,
} from './appraisal';
import { NO_GUIDE } from './pricing';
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
  it('is rough at Price Guide 1 and close at 2 (E11)', () => {
    expect(rangeWidth(1, 0)).toBe(PRICE_GUIDE_WIDTH[0]);
    expect(rangeWidth(2, 0)).toBe(PRICE_GUIDE_WIDTH[1]);
    expect(rangeWidth(2, 0)).toBeLessThan(rangeWidth(1, 0));
  });

  it('narrows 10% per sale, counting at most 5 sales', () => {
    expect(rangeWidth(1, 1)).toBeCloseTo(PRICE_GUIDE_WIDTH[0] * 0.9);
    expect(rangeWidth(1, 5)).toBeCloseTo(PRICE_GUIDE_WIDTH[0] * 0.59049);
    expect(rangeWidth(1, 50)).toBe(rangeWidth(1, 5));
  });

  it('never goes below 10%', () => {
    for (const guide of [1, 2] as const) {
      for (let sold = 0; sold <= 10; sold++) {
        expect(rangeWidth(guide, sold)).toBeGreaterThanOrEqual(0.1);
      }
    }
  });
});

describe('valueRange', () => {
  it('always contains the real value', () => {
    for (let i = 0; i < 300; i++) {
      const found = item(`u${i}`, RARE, i % 101);
      const value = estimatedValue(found);
      for (const level of [1, 2] as const) {
        const { low, high } = valueRange(found, level, i % 7);
        expect(low).toBeLessThanOrEqual(value);
        expect(high).toBeGreaterThanOrEqual(value);
        expect(low).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('narrows from rough to close, the close range inside the rough one', () => {
    for (let i = 0; i < 50; i++) {
      const found = item(`u${i}`, RARE);
      const rough = valueRange(found, 1, 0);
      const close = valueRange(found, 2, 0);
      expect(close.low).toBeGreaterThanOrEqual(rough.low);
      expect(close.high).toBeLessThanOrEqual(rough.high);
      expect(close.high - close.low).toBeLessThan(rough.high - rough.low);
    }
  });

  it('narrows as more of that item are sold', () => {
    const found = item('abc', RARE);
    const none = valueRange(found, 1, 0);
    const some = valueRange(found, 1, 3);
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
  const guide = (...ids: string[]) => {
    const state = createNewGame();
    state.purchasedUpgradeIds = ids;
    return state;
  };

  it('hides every rarity ("Value ???") with no Price Guide, even after sales', () => {
    const state = createNewGame();
    state.priceBook[RARE] = { sold: 3 };
    state.priceBook[COMMON] = { sold: 3 };
    for (const found of [item('a', RARE), item('b', COMMON)]) {
      const estimate = estimateFor(state, found);
      expect(estimate).toEqual({ kind: 'unknown' });
      expect(estimateText(estimate)).toBe('Value ???');
    }
  });

  it("goes rough, close, then exact with its own rarity's guide only", () => {
    const found = item('a', COMMON);
    const one = guide('guide-common-1');
    expect(estimateFor(one, found)).toEqual({
      kind: 'range',
      ...valueRange(found, 1, 0),
    });
    expect(estimateText(estimateFor(one, found))).toMatch(
      /^Est\. \$\d+-\$\d+$/,
    );
    const two = guide('guide-common-1', 'guide-common-2');
    expect(estimateFor(two, found)).toEqual({
      kind: 'range',
      ...valueRange(found, 2, 0),
    });
    const three = guide('guide-common-1', 'guide-common-2', 'guide-common-3');
    expect(estimateFor(three, found)).toEqual({
      kind: 'exact',
      value: estimatedValue(found),
    });
    // The common guide teaches nothing about rare items.
    expect(estimateFor(three, item('r', RARE))).toEqual({ kind: 'unknown' });
  });

  it('shows an appraised item exactly, with or without the guide', () => {
    const state = createNewGame();
    const appraised = { ...item('a', RARE), appraised: true };
    expect(estimateText(estimateFor(state, appraised))).toBe(
      `Value $${estimatedValue(appraised)}`,
    );
  });

  it('narrows a range with sales', () => {
    const found = item('a', RARE);
    const ids = ['guide-common-1', 'guide-uncommon-1', 'guide-rare-1'];
    const fresh = guide(...ids);
    const sold = guide(...ids);
    sold.priceBook[RARE] = { sold: 2 };
    expect(estimateFor(sold, found)).toEqual({
      kind: 'range',
      ...valueRange(found, 1, 2),
    });
    const width = (state: typeof fresh) => {
      const e = estimateFor(state, found);
      return e.kind === 'range' ? e.high - e.low : 0;
    };
    expect(width(sold)).toBeLessThan(width(fresh));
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
    expect(expertFee(item('a', COMMON))).toBe(EXPERT_APPRAISAL_FEE.common);
    // A common item with Price Guide 3 shows its value: nothing to appraise.
    expect(expertFee(item('a', COMMON), { ...NO_GUIDE, common: 3 })).toBeNull();
    expect(expertFee({ ...item('a', RARE), appraised: true })).toBeNull();
  });

  it('is locked until Call an Expert is bought, costing nothing', () => {
    const state = createNewGame();
    state.money = 100;
    state.backroom = [item('a', RARE)];
    expect(canCallExpert(state)).toBe(false);
    expect(expertAppraise(state, 'a')).toBe('locked');
    expect(state.money).toBe(100);
    expect(state.backroom[0].appraised).toBeUndefined();
    state.purchasedUpgradeIds = ['guide-rare-1', 'expert-1'];
    expect(canCallExpert(state)).toBe(true);
  });

  it('takes the fee and reveals the value', () => {
    const state = createNewGame();
    state.purchasedUpgradeIds = ['guide-rare-1', 'expert-1'];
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
    state.purchasedUpgradeIds = ['expert-1'];
    state.backroom = [item('a', RARE)];
    expect(expertAppraise(state, 'a')).toBe('not-enough-money');
    expect(state.backroom[0].appraised).toBeUndefined();
    expect(expertAppraise(state, 'missing')).toBe('not-found');
  });
});
