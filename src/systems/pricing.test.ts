import { describe, expect, it } from 'vitest';
import type { ItemInstance } from '../types/items';
import {
  cleanNotes,
  NO_GUIDE,
  notebookLines,
  notebookVerdict,
  quickPrices,
  reactionFor,
  recordReaction,
  startingPrice,
  valuePercent,
} from './pricing';

const item = (uid: string, defId: string, condition = 100): ItemInstance => ({
  uid,
  defId,
  condition,
  foundAt: 'beach',
  foundDay: 1,
});

/** Every Price Guide at level 3: every value shows (E11). */
const KNOWS_ALL = {
  common: 3,
  uncommon: 3,
  rare: 3,
  epic: 3,
  legendary: 3,
};

// gold-chain: rare, base 20 → $100 mint, $52 at condition 65.
const chain = item('c', 'gold-chain');

describe('reactionFor', () => {
  it('maps price ÷ value to a reaction', () => {
    expect(reactionFor(0.5)).toBe('steal');
    expect(reactionFor(0.8)).toBe('steal');
    expect(reactionFor(0.81)).toBe('fair');
    expect(reactionFor(1.1)).toBe('fair');
    expect(reactionFor(1.2)).toBe('pricey');
    expect(reactionFor(1.4)).toBe('pricey');
    expect(reactionFor(1.5)).toBe('tooPricey');
  });
});

describe('startingPrice', () => {
  it('prices items at their value once their Price Guide is at 3 (E11)', () => {
    expect(startingPrice(item('q', 'quarter'), undefined, KNOWS_ALL)).toBe(3);
    // A worn silver ring: $24 × 0.524 = $12.58 → $13.
    expect(
      startingPrice(item('s', 'silver-ring', 65), undefined, KNOWS_ALL),
    ).toBe(13);
    // An appraised item shows its value without the guide.
    expect(
      startingPrice({ ...item('q', 'quarter'), appraised: true }, undefined),
    ).toBe(3);
  });

  it('leaves items unpriced while their value is hidden, commons too', () => {
    expect(startingPrice(chain, undefined)).toBe(0);
    expect(startingPrice(item('e', 'spanish-escudo'), {})).toBe(0);
    expect(startingPrice(item('q', 'quarter'), undefined)).toBe(0);
    // Price Guide 2 is a close range, not the value.
    expect(
      startingPrice(item('q', 'quarter'), undefined, {
        ...NO_GUIDE,
        common: 2,
      }),
    ).toBe(0);
  });

  it('uses your last price for that kind of item first', () => {
    expect(startingPrice(chain, { lastPrice: 95 })).toBe(95);
    expect(startingPrice(item('q', 'quarter'), { lastPrice: 5 })).toBe(5);
  });
});

describe('recordReaction', () => {
  it('keeps the tightest bounds seen for each reaction', () => {
    let notes = recordReaction(undefined, 'fair', 1.0);
    notes = recordReaction(notes, 'fair', 0.9);
    notes = recordReaction(notes, 'fair', 0.95);
    notes = recordReaction(notes, 'steal', 0.6);
    notes = recordReaction(notes, 'steal', 0.7);
    notes = recordReaction(notes, 'tooPricey', 2);
    notes = recordReaction(notes, 'tooPricey', 1.6);
    expect(notes).toEqual({
      fairMin: 0.9,
      fairMax: 1.0,
      stealMax: 0.7,
      tooPriceyMin: 1.6,
    });
  });

  it('does not change the page it was given', () => {
    const page = { lastPrice: 10 };
    recordReaction(page, 'pricey', 1.2);
    expect(page).toEqual({ lastPrice: 10 });
  });
});

describe('notebookLines', () => {
  it('lists everything learned, in dollars', () => {
    expect(
      notebookLines(chain, {
        stealMax: 0.7,
        fairMin: 0.9,
        fairMax: 1.05,
        priceyMin: 1.2,
        tooPriceyMin: 1.5,
      }),
    ).toEqual([
      'Steal at $70',
      'Fair at $90-$105',
      'Pricey at $120',
      'Too pricey at $150',
    ]);
    expect(notebookLines(chain, undefined)).toEqual([]);
  });

  it('shows one price when only one fair price was seen', () => {
    expect(notebookLines(chain, { fairMin: 1.09, fairMax: 1.09 })).toEqual([
      'Fair at $109',
    ]);
  });
});

describe('notebookVerdict', () => {
  // class-ring: epic, base 25 → $300.
  const ring = item('r', 'class-ring');

  it('says too pricey at or above a price that was called too pricey', () => {
    const notes = { tooPriceyMin: 450 / 300 };
    expect(notebookVerdict(ring, 450, notes)).toBe('tooPricey');
    expect(notebookVerdict(ring, 900, notes)).toBe('tooPricey');
    expect(notebookVerdict(ring, 449, notes)).toBeNull();
  });

  it('knows steal, fair and pricey prices from what customers said', () => {
    const notes = {
      stealMax: 0.7,
      fairMin: 0.9,
      fairMax: 1.05,
      priceyMin: 1.2,
    };
    expect(notebookVerdict(ring, 200, notes)).toBe('steal');
    expect(notebookVerdict(ring, 300, notes)).toBe('fair');
    expect(notebookVerdict(ring, 400, notes)).toBe('pricey');
    // Between what's known: no verdict yet.
    expect(notebookVerdict(ring, 230, notes)).toBeNull();
  });

  it('has no verdict without notes or without a price', () => {
    expect(notebookVerdict(ring, 300, undefined)).toBeNull();
    expect(notebookVerdict(ring, 0, { tooPriceyMin: 0.1 })).toBeNull();
  });
});

describe('cleanNotes', () => {
  it('drops notes that disagree with the reaction rules', () => {
    // An old save: $109 on a $100 chain noted as both fair and pricey.
    expect(
      cleanNotes({
        fairMin: 1.09,
        fairMax: 1.09,
        priceyMin: 1.09,
        lastPrice: 109,
      }),
    ).toEqual({ fairMin: 1.09, fairMax: 1.09, lastPrice: 109 });
  });

  it('keeps one end of a fair range when the other was wrong', () => {
    expect(cleanNotes({ fairMin: 0.75, fairMax: 1.05 })).toEqual({
      fairMin: 1.05,
      fairMax: 1.05,
    });
    expect(cleanNotes({ fairMin: 1.3, fairMax: 1.3 })).toEqual({});
  });

  it('leaves correct notes alone', () => {
    const notes = {
      stealMax: 0.7,
      fairMin: 0.9,
      fairMax: 1.05,
      priceyMin: 1.2,
      tooPriceyMin: 1.6,
      lastPrice: 100,
    };
    expect(cleanNotes(notes)).toEqual(notes);
  });
});

describe('quickPrices', () => {
  it('uses a share of the value when the value is known', () => {
    // silver-ring: uncommon, $24.
    expect(
      quickPrices(item('s', 'silver-ring'), undefined, 0, KNOWS_ALL),
    ).toEqual({
      bargain: 19,
      fair: 25,
      high: 31,
    });
    // Never below $1, even on a $3 quarter.
    expect(quickPrices(item('q', 'quarter'), undefined, 0, KNOWS_ALL)).toEqual({
      bargain: 2,
      fair: 3,
      high: 4,
    });
  });

  it('stays off for rarer items until customers have reacted', () => {
    const none = { bargain: null, fair: null, high: null };
    expect(quickPrices(chain, undefined)).toEqual(none);
    expect(quickPrices(chain, { lastPrice: 80 })).toEqual(none);
  });

  it('uses the notebook for rarer items, in dollars for this item', () => {
    const notes = { stealMax: 0.7, fairMin: 0.9, fairMax: 1.05 };
    expect(quickPrices(chain, notes)).toEqual({
      bargain: 70,
      fair: 105,
      high: null,
    });
    expect(quickPrices(chain, { ...notes, priceyMin: 1.2 }).high).toBe(120);
    // A worn chain ($52) gets lower prices from the same notes.
    expect(quickPrices(item('w', 'gold-chain', 65), notes).bargain).toBe(36);
  });
});

describe('valuePercent', () => {
  it('shows the price as a share of the value only when the value is shown', () => {
    expect(valuePercent(item('s', 'silver-ring'), 24, KNOWS_ALL)).toBe(100);
    expect(valuePercent(item('s', 'silver-ring'), 30, KNOWS_ALL)).toBe(125);
    expect(valuePercent(item('s', 'silver-ring'), 24)).toBeNull();
    expect(valuePercent(chain, 100)).toBeNull();
  });
});

describe('Velvet Displays (P3): notebook in what customers feel', () => {
  // Fair up to 110% of what the customer feels the chain is worth.
  const notes = { fairMin: 0.9, fairMax: 1.1, priceyMin: 1.2 };

  it('moves the notebook up in dollars', () => {
    expect(notebookLines(chain, notes)).toEqual([
      'Fair at $90-$110',
      'Pricey at $120',
    ]);
    expect(notebookLines(chain, notes, 0.1)).toEqual([
      'Fair at $99-$121',
      'Pricey at $132',
    ]);
  });

  it('gives the verdict against the raised value', () => {
    expect(notebookVerdict(chain, 120, notes)).toBe('pricey');
    expect(notebookVerdict(chain, 120, notes, 0.1)).toBe('fair');
  });

  it('raises the quick prices', () => {
    expect(quickPrices(chain, notes, 0.1).fair).toBe(121);
    // A $100 item whose value you can see: Fair is 105% of $110.
    const appraised = { ...chain, appraised: true };
    expect(quickPrices(appraised, undefined).fair).toBe(105);
    expect(quickPrices(appraised, undefined, 0.1).fair).toBe(116);
  });

  it('keeps the % of the real value', () => {
    expect(valuePercent({ ...chain, appraised: true }, 116)).toBe(116);
  });
});
