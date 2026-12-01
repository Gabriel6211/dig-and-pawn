import { describe, expect, it } from 'vitest';
import { ANGRY_DAYS, HAGGLE_TYPES } from '../data/balance';
import type { ItemInstance } from '../types/items';
import { pickCustomerType } from './customers';
import { createDayReport, recordHaggle, recordLook } from './dayReport';
import {
  acceptOffer,
  counterOffer,
  declineHaggle,
  haggleLine,
  haggleMood,
  rollHaggle,
  settleHaggle,
  startHaggle,
  visitFactors,
  wantsToHaggle,
  type Haggle,
} from './haggle';
import { createRng, type Rng } from './rng';
import { customerVisit, placeOnShelf, setShelfPrice } from './shop';
import { createNewGame, type GameState } from './state';

/** gold-chain: rare, worth $100 mint. */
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

/** A game on day 4 with the chain on shelf 0 at `asking`. */
function shopWithChain(asking: number): GameState {
  const state = createNewGame();
  state.day = 4;
  state.backroom.push({ ...chain });
  placeOnShelf(state, 'chain');
  setShelfPrice(state, 0, asking);
  return state;
}

function haggle(
  customer: Haggle['customer'],
  asking: number,
  max: number,
  offer: number,
): Haggle {
  return startHaggle({ customer, item: chain, asking, max, offer });
}

/** Rolls for customerVisit: buy decision, haggle chance, max, opening offer. */
const HAGGLE_ROLLS = [0.5, 0, 0.5, 0.5];

describe('the three endings', () => {
  it('sells ABOVE asking when the counter is under their hidden max', () => {
    const state = shopWithChain(110);
    const h = counterOffer(haggle('collector', 110, 140, 105), 130);

    expect(h).toMatchObject({ status: 'sold', price: 130 });
    expect(settleHaggle(state, 0, h)).toBe(true);
    expect(state.displaySlots[0]).toBeNull();
    expect(state.money).toBe(130);
    expect(state.stats).toMatchObject({
      totalEarned: 130,
      hagglesWon: 1,
      bestDeal: { defId: 'gold-chain', price: 130, asking: 110 },
    });
    expect(state.priceBook['gold-chain']?.sold).toBe(1);
  });

  it('sells BELOW asking when you take their (raised) offer', () => {
    const state = shopWithChain(120);
    let h = haggle('tourist', 120, 100, 80);
    // 115 is over their max, but it comes down from 120, so they raise.
    h = counterOffer(h, 115);
    expect(h.status).toBe('open');
    expect(h.offer).toBe(94); // 80 + 70% of the way to 100
    h = acceptOffer(h);

    expect(h).toMatchObject({ status: 'sold', price: 94 });
    settleHaggle(state, 0, h);
    expect(state.money).toBe(94);
    expect(state.stats.hagglesWon).toBe(1);
    // Below asking isn't a "best deal".
    expect(state.stats.bestDeal).toBeNull();
  });

  it('ends in an ANGRY exit when greedy counters use up their patience', () => {
    const state = shopWithChain(150);
    let h = haggle('collector', 150, 120, 95);
    h = counterOffer(h, 150); // 25% over: costs 0.25 + 2.5 × 0.25 = 0.875
    expect(h.status).toBe('open');
    expect(h.patience).toBeCloseTo(0.125);
    h = counterOffer(h, 150);

    expect(h).toMatchObject({ status: 'angry', patience: 0, price: null });
    expect(haggleLine(h)).toBe("Forget it! I'm out of here!");
    settleHaggle(state, 0, h);
    // The item stays; the collector holds a grudge.
    expect(state.displaySlots[0]?.item.uid).toBe('chain');
    expect(state.money).toBe(0);
    expect(state.stats.hagglesLost).toBe(1);
    expect(state.angryUntil.collector).toBe(4 + ANGRY_DAYS);
  });
});

describe('counterOffer', () => {
  it('costs more patience the greedier the counter', () => {
    const start = haggle('collector', 200, 100, 80);
    const greedy = counterOffer(start, 130);
    const modest = counterOffer(start, 105);
    expect(greedy.patience).toBeLessThan(modest.patience);
    const { base, greed } = HAGGLE_TYPES.collector.cost;
    expect(modest.patience).toBeCloseTo(1 - (base + greed * 0.05));
  });

  it('only raises the offer when you come down', () => {
    let h = haggle('bargainHunter', 100, 90, 60);
    h = counterOffer(h, 110); // went UP from 100: they hold
    expect(h).toMatchObject({ offer: 60, lastMove: 'hold' });
    h = counterOffer(h, 105); // came down: they raise 30% of the gap
    expect(h).toMatchObject({ offer: 69, lastMove: 'raise' });
  });

  it('never raises past their max, and always by at least $1', () => {
    let h = haggle('bargainHunter', 100, 62, 61);
    h = counterOffer(h, 99);
    expect(h.offer).toBe(62);
    h = counterOffer(h, 98);
    expect(h.offer).toBe(62);
  });

  it('sells at their offer when you ask for less than it', () => {
    expect(counterOffer(haggle('tourist', 100, 90, 70), 50)).toMatchObject({
      status: 'sold',
      price: 70,
    });
  });

  it('does nothing once the haggle is over', () => {
    const done = declineHaggle(haggle('tourist', 100, 90, 70));
    expect(counterOffer(done, 80)).toBe(done);
    expect(acceptOffer(done)).toBe(done);
  });

  it('does not change the haggle it was given', () => {
    const h = haggle('collector', 150, 120, 95);
    counterOffer(h, 150);
    expect(h.patience).toBe(1);
  });
});

describe('decline', () => {
  it('ends calmly: no sale, no grudge, the item stays', () => {
    const state = shopWithChain(150);
    const h = declineHaggle(haggle('collector', 150, 120, 95));
    expect(h.status).toBe('declined');
    expect(settleHaggle(state, 0, h)).toBe(true);
    expect(state.displaySlots[0]?.item.uid).toBe('chain');
    expect(state.angryUntil).toEqual({});
    expect(state.stats.hagglesLost).toBe(0);
  });
});

describe('settleHaggle', () => {
  it("won't sell an item that left the shelf meanwhile", () => {
    const state = shopWithChain(110);
    state.displaySlots[0] = null;
    const h = acceptOffer(haggle('collector', 110, 140, 105));
    expect(settleHaggle(state, 0, h)).toBe(false);
    expect(state.money).toBe(0);
  });

  it('keeps the best deal: the most dollars over asking', () => {
    const state = shopWithChain(110);
    state.stats.bestDeal = { defId: 'old', price: 500, asking: 400 }; // +$100
    const h = counterOffer(haggle('collector', 110, 140, 90), 140); // +$30
    settleHaggle(state, 0, h);
    expect(state.stats.bestDeal.defId).toBe('old');
  });
});

describe('angry clients visit less', () => {
  it('halves the type for ANGRY_DAYS days, then forgets', () => {
    const state = createNewGame();
    state.day = 4;
    state.angryUntil.collector = 4 + ANGRY_DAYS;
    expect(visitFactors(state)).toEqual({
      tourist: 1,
      collector: 0.5,
      bargainHunter: 1,
    });
    state.day = 4 + ANGRY_DAYS + 1;
    expect(visitFactors(state).collector).toBe(1);
  });

  it('pickCustomerType applies the factors', () => {
    const rng = createRng(3);
    for (let i = 0; i < 50; i++) {
      expect(pickCustomerType(rng, { tourist: 0, bargainHunter: 0 })).toBe(
        'collector',
      );
    }
  });
});

describe('starting a haggle', () => {
  it('only happens for rare and better, by the type chance', () => {
    expect(wantsToHaggle('common', 'collector', rngOf(0))).toBe(false);
    expect(wantsToHaggle('uncommon', 'collector', rngOf(0))).toBe(false);
    expect(wantsToHaggle('rare', 'collector', rngOf(0.59))).toBe(true);
    expect(wantsToHaggle('rare', 'collector', rngOf(0.61))).toBe(false);
  });

  it('rolls a hidden max and an opening offer below it', () => {
    // Collector: max 115-145% of $100, opening 75-85% of max. Middle rolls.
    const h = rollHaggle(chain, 200, 'collector', rngOf(0.5, 0.5));
    expect(h).toMatchObject({ max: 130, offer: 104, patience: 1 });
    expect(haggleLine(h as Haggle)).toBe("A fine piece. Let's talk price.");
  });

  it('skips the haggle when their first offer already meets the asking price', () => {
    expect(rollHaggle(chain, 104, 'collector', rngOf(0.5, 0.5))).toBeNull();
  });

  it('gives every type an offer below its max, for any rolls', () => {
    const rng = createRng(9);
    for (const type of ['tourist', 'collector', 'bargainHunter'] as const) {
      for (let i = 0; i < 200; i++) {
        const h = rollHaggle(chain, 9_999, type, rng);
        expect(h).not.toBeNull();
        expect(h?.offer).toBeLessThan(h?.max ?? 0);
      }
    }
  });
});

describe('customerVisit with haggling', () => {
  it('starts a haggle instead of buying, after writing the notebook', () => {
    const state = shopWithChain(120);
    const visit = customerVisit(state, 0, 'collector', rngOf(...HAGGLE_ROLLS), {
      canHaggle: true,
    });
    expect(visit?.buys).toBe(false);
    expect(visit?.haggle).toMatchObject({ asking: 120, max: 130, offer: 104 });
    expect(state.displaySlots[0]?.item.uid).toBe('chain');
    expect(state.money).toBe(0);
    expect(state.priceBook['gold-chain']?.priceyMin).toBe(1.2);
  });

  it('never haggles over a steal', () => {
    const state = shopWithChain(70);
    const visit = customerVisit(state, 0, 'collector', rngOf(...HAGGLE_ROLLS), {
      canHaggle: true,
    });
    expect(visit).toMatchObject({ buys: true, haggle: null });
  });

  it("doesn't haggle unless asked to (the E2 behaviour)", () => {
    const state = shopWithChain(120);
    const visit = customerVisit(state, 0, 'collector', rngOf(...HAGGLE_ROLLS));
    expect(visit?.haggle).toBeNull();
  });
});

describe('mood', () => {
  it('sours as patience runs out', () => {
    const h = haggle('bargainHunter', 100, 50, 40);
    expect(haggleMood(h)).toBe('calm');
    expect(haggleMood({ ...h, patience: 0.5 })).toBe('impatient');
    expect(haggleMood({ ...h, patience: 0.2 })).toBe('cross');
    expect(haggleLine({ ...h, patience: 0.2, lastMove: 'hold' })).toBe(
      'Last chance, friend.',
    );
  });
});

describe('the day report', () => {
  it('counts haggles and lists haggle sales with the others', () => {
    const report = createDayReport();
    const state = shopWithChain(120);
    const visit = customerVisit(state, 0, 'collector', rngOf(...HAGGLE_ROLLS), {
      canHaggle: true,
    });
    if (!visit?.haggle) throw new Error('expected a haggle');
    recordLook(report, visit);
    recordHaggle(report, acceptOffer(visit.haggle));
    recordHaggle(report, { ...visit.haggle, status: 'angry' });

    expect(report.haggles).toEqual({ won: 1, lost: 1 });
    expect(report.sales).toEqual([{ item: visit.item, price: 104 }]);
    expect(report.earned).toBe(104);
    expect(report.looks.chain.sold).toBe(true);
  });
});
