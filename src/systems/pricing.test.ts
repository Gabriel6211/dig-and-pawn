import { describe, expect, it } from 'vitest';
import type { ItemInstance } from '../types/items';
import {
  cleanNotes,
  judgePrice,
  notebookLines,
  notebookVerdict,
  quickPrices,
  reactionFor,
  recordReaction,
  startingPrice,
  valueHint,
  valuePercent,
} from './pricing';
import { createRng, type Rng } from './rng';

const item = (uid: string, defId: string, condition = 100): ItemInstance => ({
  uid,
  defId,
  condition,
  foundAt: 'beach',
  foundDay: 1,
});

/** An Rng whose float() returns these numbers in order (then 0.5). */
function rngOf(...floats: number[]): Rng {
  let i = 0;
  return { ...createRng(1), float: () => floats[i++] ?? 0.5 };
}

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

describe('judgePrice', () => {
  it('compares the price with the value the customer sees', () => {
    // 0.5 = sees the real value ($100); 0 = buy roll passes.
    expect(judgePrice(chain, 100, rngOf(0.5, 0))).toEqual({
      reaction: 'fair',
      buys: true,
      ratio: 1,
    });
  });

  it('always gives the same reaction to the same price', () => {
    for (const roll of [0, 0.3, 0.6, 0.99]) {
      expect(judgePrice(chain, 115, rngOf(roll)).reaction).toBe('pricey');
      expect(judgePrice(chain, 109, rngOf(roll)).reaction).toBe('fair');
    }
  });

  it('never buys when way too pricey, always buys a steal', () => {
    expect(judgePrice(chain, 500, rngOf(0)).buys).toBe(false);
    expect(judgePrice(chain, 50, rngOf(0.999)).buys).toBe(true);
  });

  it('buys a fair price 85% of the time', () => {
    expect(judgePrice(chain, 100, rngOf(0.84)).buys).toBe(true);
    expect(judgePrice(chain, 100, rngOf(0.86)).buys).toBe(false);
  });

  it('uses the condition: a worn chain at $100 is way too pricey', () => {
    expect(
      judgePrice(item('w', 'gold-chain', 65), 100, rngOf(0.5, 0)),
    ).toMatchObject({ reaction: 'tooPricey', buys: false });
  });

  it('gives every item kind its own value', () => {
    // class-ring: epic, base 25 → $300. $100 is a steal for it, fair for the chain.
    expect(
      judgePrice(item('r', 'class-ring'), 100, rngOf(0.5, 0)).reaction,
    ).toBe('steal');
  });
});

describe('startingPrice', () => {
  it('prices common and uncommon items at their value', () => {
    expect(startingPrice(item('q', 'quarter'), undefined)).toBe(3);
    // A worn silver ring: $24 × 0.524 = $12.58 → $13.
    expect(startingPrice(item('s', 'silver-ring', 65), undefined)).toBe(13);
  });

  it('leaves rare and better unpriced', () => {
    expect(startingPrice(chain, undefined)).toBe(0);
    expect(startingPrice(item('e', 'spanish-escudo'), {})).toBe(0);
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

describe('valueHint', () => {
  it('shows the value of common and uncommon items', () => {
    // quarter: common, base 3 → $3. silver-ring: uncommon, base 12 → $24.
    expect(valueHint(item('q', 'quarter'), undefined)).toBe('Value ~$3');
    expect(valueHint(item('s', 'silver-ring'), undefined)).toBe('Value ~$24');
  });

  it('shows ??? when nothing is known', () => {
    expect(valueHint(chain, undefined)).toBe('Value ???');
    expect(valueHint(chain, { lastPrice: 80 })).toBe('Value ???');
  });

  it('shows the fair range in dollars for this item', () => {
    const notes = { fairMin: 0.9, fairMax: 1.05 };
    expect(valueHint(chain, notes)).toBe('Fair ~$90-$105');
    // The same notes on a worn chain ($52) give lower prices.
    expect(valueHint(item('w', 'gold-chain', 65), notes)).toBe('Fair ~$47-$55');
  });

  it('narrows from steal and pricey reactions before any fair one', () => {
    expect(valueHint(chain, { stealMax: 0.7, priceyMin: 1.2 })).toBe(
      'Fair: $70-$120',
    );
    expect(valueHint(chain, { stealMax: 0.7 })).toBe('Worth over $70');
    expect(valueHint(chain, { tooPriceyMin: 1.5 })).toBe('Worth under $150');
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
  it('uses a share of the value for common and uncommon items', () => {
    // silver-ring: uncommon, $24.
    expect(quickPrices(item('s', 'silver-ring'), undefined)).toEqual({
      bargain: 19,
      fair: 25,
      high: 31,
    });
    // Never below $1, even on a $3 quarter.
    expect(quickPrices(item('q', 'quarter'), undefined)).toEqual({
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
    expect(valuePercent(item('s', 'silver-ring'), 24)).toBe(100);
    expect(valuePercent(item('s', 'silver-ring'), 30)).toBe(125);
    expect(valuePercent(chain, 100)).toBeNull();
  });
});
