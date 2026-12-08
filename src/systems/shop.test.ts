import { describe, expect, it } from 'vitest';
import { setItems } from './collection';
import type { ItemInstance } from '../types/items';
import { createRng, type Rng } from './rng';
import {
  backroomOrder,
  canOpenShop,
  clampPrice,
  customerArrivals,
  customerVisit,
  moveShelfItem,
  openShop,
  placeOnShelf,
  pricedSlots,
  removeFromShelf,
  setShelfPrice,
  shelfCountersLine,
  swapOntoShelf,
} from './shop';
import { createNewGame, type GameState } from './state';

const item = (uid: string, defId: string, condition = 100): ItemInstance => ({
  uid,
  defId,
  condition,
  foundAt: 'beach',
  foundDay: 1,
});

function rngOf(...floats: number[]): Rng {
  let i = 0;
  return { ...createRng(1), float: () => floats[i++] ?? 0.5 };
}

/** A game with a gold chain ($100) and a quarter in the backroom. */
function game(): GameState {
  const state = createNewGame();
  state.backroom = [item('chain', 'gold-chain'), item('q', 'quarter')];
  return state;
}

describe('clampPrice', () => {
  it('keeps prices whole and between $1 and $99999', () => {
    expect(clampPrice(12.6)).toBe(13);
    expect(clampPrice(0)).toBe(1);
    expect(clampPrice(-5)).toBe(1);
    expect(clampPrice(1_000_000)).toBe(99_999);
  });
});

describe('shelves', () => {
  it('moves a backroom item to the first empty shelf, unpriced if new', () => {
    const state = game();
    expect(placeOnShelf(state, 'chain')).toBe(0);
    expect(state.backroom.map((it) => it.uid)).toEqual(['q']);
    expect(state.displaySlots[0]).toEqual({
      item: item('chain', 'gold-chain'),
      price: 0,
    });
    expect(pricedSlots(state)).toEqual([]);
  });

  it('starts at the last price set for that kind of item', () => {
    const state = game();
    state.priceBook['gold-chain'] = { lastPrice: 95 };
    placeOnShelf(state, 'chain');
    expect(state.displaySlots[0]?.price).toBe(95);
    expect(pricedSlots(state)).toEqual([0]);
  });

  it('refuses when every shelf is taken or the item is missing', () => {
    const state = game();
    state.displaySlots = [null];
    expect(placeOnShelf(state, 'missing')).toBeNull();
    expect(placeOnShelf(state, 'chain')).toBe(0);
    expect(placeOnShelf(state, 'q')).toBeNull();
    expect(state.backroom).toHaveLength(1);
  });

  it('places on a chosen shelf, but never over another item', () => {
    const state = game();
    expect(placeOnShelf(state, 'chain', 2)).toBe(2);
    expect(state.displaySlots[0]).toBeNull();
    expect(state.displaySlots[2]?.item.uid).toBe('chain');
    expect(placeOnShelf(state, 'q', 2)).toBeNull();
    expect(placeOnShelf(state, 'q', 9)).toBeNull();
    expect(state.backroom.map((it) => it.uid)).toEqual(['q']);
    // Without a shelf it still takes the first empty one.
    expect(placeOnShelf(state, 'q')).toBe(0);
  });

  it('swaps a backroom item onto a full shelf', () => {
    const state = game();
    placeOnShelf(state, 'chain', 1);
    setShelfPrice(state, 1, 120);
    const out = swapOntoShelf(state, 'q', 1);
    expect(out?.uid).toBe('chain');
    expect(state.displaySlots[1]?.item.uid).toBe('q');
    // No Price Guide yet (E11): the quarter's value is hidden, so no price.
    expect(state.displaySlots[1]?.price).toBe(0);
    expect(state.backroom.map((it) => it.uid)).toEqual(['chain']);
    // The chain remembers its price for next time.
    expect(state.priceBook['gold-chain']?.lastPrice).toBe(120);
  });

  it('swaps onto an empty shelf like a normal placement', () => {
    const state = game();
    expect(swapOntoShelf(state, 'q', 2)).toBeNull();
    expect(state.displaySlots[2]?.item.uid).toBe('q');
  });

  it('refuses a missing item or shelf without changing anything', () => {
    const state = game();
    placeOnShelf(state, 'chain', 0);
    expect(swapOntoShelf(state, 'missing', 0)).toBeUndefined();
    expect(swapOntoShelf(state, 'q', 9)).toBeUndefined();
    expect(state.displaySlots[0]?.item.uid).toBe('chain');
    expect(state.backroom.map((it) => it.uid)).toEqual(['q']);
  });

  it('moves a shelf item to an empty shelf, keeping its price and counters', () => {
    const state = game();
    placeOnShelf(state, 'chain', 0);
    setShelfPrice(state, 0, 120);
    state.displaySlots[0]!.looks = 3;
    expect(moveShelfItem(state, 0, 2)).toBe(true);
    expect(state.displaySlots[0]).toBeNull();
    expect(state.displaySlots[2]).toMatchObject({
      item: { uid: 'chain' },
      price: 120,
      looks: 3,
    });
  });

  it('swaps two full shelves', () => {
    const state = game();
    placeOnShelf(state, 'chain', 0);
    placeOnShelf(state, 'q', 1);
    expect(moveShelfItem(state, 1, 0)).toBe(true);
    expect(state.displaySlots[0]?.item.uid).toBe('q');
    expect(state.displaySlots[1]?.item.uid).toBe('chain');
  });

  it('refuses an empty, missing or same shelf without changing anything', () => {
    const state = game();
    placeOnShelf(state, 'chain', 0);
    const before = structuredClone(state.displaySlots);
    expect(moveShelfItem(state, 1, 0)).toBe(false);
    expect(moveShelfItem(state, 0, 0)).toBe(false);
    expect(moveShelfItem(state, 0, 9)).toBe(false);
    expect(moveShelfItem(state, 9, 0)).toBe(false);
    expect(state.displaySlots).toEqual(before);
  });

  it('puts a shelf item back in the backroom', () => {
    const state = game();
    placeOnShelf(state, 'chain');
    expect(removeFromShelf(state, 0)).toBe(true);
    expect(state.displaySlots[0]).toBeNull();
    expect(state.backroom.map((it) => it.uid)).toEqual(['q', 'chain']);
    expect(removeFromShelf(state, 0)).toBe(false);
  });

  it('sets a whole-dollar price and remembers it for that kind of item', () => {
    const state = game();
    placeOnShelf(state, 'chain');
    expect(setShelfPrice(state, 0, 120.4)).toBe(120);
    expect(state.displaySlots[0]?.price).toBe(120);
    expect(state.priceBook['gold-chain']).toEqual({ lastPrice: 120 });
    expect(setShelfPrice(state, 1, 50)).toBeNull();
  });
});

describe('customerVisit', () => {
  it('sells at the asking price and writes the reaction in the notebook', () => {
    const state = game();
    placeOnShelf(state, 'chain');
    setShelfPrice(state, 0, 100);
    // 0.5: they buy; 0.99: no tip.
    const visit = customerVisit(state, 0, 'tourist', rngOf(0.5, 0.99));

    expect(visit).toMatchObject({
      price: 100,
      reaction: 'fair',
      buys: true,
      tip: 0,
    });
    expect(state.displaySlots[0]).toBeNull();
    expect(state.money).toBe(100);
    expect(state.stats.totalEarned).toBe(100);
    expect(state.stats.totalTips).toBe(0);
    expect(state.priceBook['gold-chain']).toEqual({
      lastPrice: 100,
      fairMin: 1,
      fairMax: 1,
      sold: 1, // E5: counts the sale, which narrows the appraisal range
      lastSold: 100, // E11: shown as "Last sold $100"
    });
  });

  it('adds a tip on top of a fair sale (E7)', () => {
    const state = game();
    placeOnShelf(state, 'chain');
    setShelfPrice(state, 0, 100);
    // 0.5: they buy; 0: they tip; 0: the smallest tip, 5%.
    const visit = customerVisit(state, 0, 'tourist', rngOf(0.5, 0, 0));

    expect(visit).toMatchObject({ price: 100, buys: true, tip: 5 });
    expect(state.money).toBe(105);
    expect(state.stats.totalEarned).toBe(105);
    expect(state.stats.totalTips).toBe(5);
  });

  it('never tips an overpriced sale (E7)', () => {
    const state = game();
    placeOnShelf(state, 'chain');
    setShelfPrice(state, 0, 120);
    const visit = customerVisit(state, 0, 'tourist', rngOf(0, 0, 0));

    expect(visit).toMatchObject({ reaction: 'pricey', buys: true, tip: 0 });
    expect(state.money).toBe(120);
  });

  it('leaves the item when the customer passes, but still learns', () => {
    const state = game();
    placeOnShelf(state, 'chain');
    setShelfPrice(state, 0, 300);
    const visit = customerVisit(state, 0, 'tourist', rngOf(0.5, 0));

    expect(visit).toMatchObject({ reaction: 'tooPricey', buys: false });
    expect(state.displaySlots[0]?.price).toBe(300);
    expect(state.money).toBe(0);
    expect(state.priceBook['gold-chain']?.tooPriceyMin).toBe(3);
  });

  it('does nothing at an empty or unpriced shelf', () => {
    const state = game();
    expect(customerVisit(state, 0, 'tourist', rngOf())).toBeNull();
    placeOnShelf(state, 'chain');
    expect(customerVisit(state, 0, 'tourist', rngOf())).toBeNull();
    expect(state.priceBook).toEqual({});
  });
});

describe('look and pass counters (E3)', () => {
  it('counts every look, and a pass when the customer does not buy', () => {
    const state = game();
    placeOnShelf(state, 'chain');
    setShelfPrice(state, 0, 300); // way too pricey: never sells
    customerVisit(state, 0, 'tourist', rngOf(0.5, 0));
    customerVisit(state, 0, 'collector', rngOf(0.5, 0));
    expect(state.displaySlots[0]).toMatchObject({ looks: 2, passes: 2 });
    expect(shelfCountersLine(state.displaySlots[0])).toBe('2 looks, 2 passed');
  });

  it('counts a look without a pass when the customer buys', () => {
    const state = game();
    placeOnShelf(state, 'chain');
    setShelfPrice(state, 0, 50); // a steal: always sells
    const shelf = state.displaySlots[0];
    customerVisit(state, 0, 'tourist', rngOf(0.5, 0));
    expect(shelf).toMatchObject({ looks: 1 });
    expect(shelf?.passes).toBeUndefined();
  });

  it('starts again from 0 when the price changes', () => {
    const state = game();
    placeOnShelf(state, 'chain');
    setShelfPrice(state, 0, 300);
    customerVisit(state, 0, 'tourist', rngOf(0.5, 0));
    setShelfPrice(state, 0, 300.2); // still $300: keeps the counts
    expect(state.displaySlots[0]?.looks).toBe(1);
    setShelfPrice(state, 0, 120);
    expect(state.displaySlots[0]?.looks).toBeUndefined();
    expect(state.displaySlots[0]?.passes).toBeUndefined();
    expect(shelfCountersLine(state.displaySlots[0])).toBe(
      'No looks yet at $120',
    );
  });

  it('says one look in the singular, and nothing for an empty shelf', () => {
    expect(
      shelfCountersLine({
        item: item('c', 'gold-chain'),
        price: 9,
        looks: 1,
        passes: 0,
      }),
    ).toBe('1 look, 0 passed');
    expect(shelfCountersLine({ item: item('c', 'gold-chain'), price: 0 })).toBe(
      'No price: customers skip it',
    );
    expect(shelfCountersLine(null)).toBeNull();
  });
});

describe('shop day', () => {
  it('opens once per day', () => {
    const state = createNewGame();
    expect(canOpenShop(state)).toBe(true);
    expect(openShop(state)).toBe(true);
    expect(canOpenShop(state)).toBe(false);
    expect(openShop(state)).toBe(false);
    state.day += 1; // a run ends the day
    expect(canOpenShop(state)).toBe(true);
  });

  it('spaces customers 3-6 s apart within the day', () => {
    const times = customerArrivals(createRng(42), 60_000);
    expect(times.length).toBeGreaterThanOrEqual(9);
    expect(times.length).toBeLessThanOrEqual(20);
    expect(times[0]).toBeGreaterThanOrEqual(3_000);
    times.forEach((t, i) => {
      expect(t).toBeLessThan(60_000);
      if (i > 0) {
        expect(t - times[i - 1]).toBeGreaterThanOrEqual(3_000);
        expect(t - times[i - 1]).toBeLessThanOrEqual(6_000);
      }
    });
  });

  it('gives the same customers for the same seed', () => {
    expect(customerArrivals(createRng(7), 60_000)).toEqual(
      customerArrivals(createRng(7), 60_000),
    );
  });
});

describe('backroomOrder', () => {
  it('puts the newest finds first, rarest first within a day', () => {
    const found = (uid: string, defId: string, day: number) => ({
      ...item(uid, defId),
      foundDay: day,
    });
    const order = backroomOrder([
      found('old-rare', 'gold-chain', 1),
      found('new-common', 'quarter', 7),
      found('old-common', 'penny', 1),
      found('new-epic', 'class-ring', 7),
    ]).map((it) => it.uid);
    expect(order).toEqual(['new-epic', 'new-common', 'old-rare', 'old-common']);
  });

  it('can sort rarest first instead, newest first within a rarity', () => {
    const found = (uid: string, defId: string, day: number) => ({
      ...item(uid, defId),
      foundDay: day,
    });
    const order = backroomOrder(
      [
        found('old-rare', 'gold-chain', 1),
        found('new-common', 'quarter', 7),
        found('old-common', 'penny', 1),
        found('new-epic', 'class-ring', 7),
        found('new-rare', 'silver-dollar', 7),
      ],
      'rarity',
    ).map((it) => it.uid);
    expect(order).toEqual([
      'new-epic',
      'new-rare',
      'old-rare',
      'new-common',
      'old-common',
    ]);
  });
});

describe('shop upgrades (P3)', () => {
  it('Bright Lights: more customers a day', () => {
    const plain = customerArrivals(createRng(5), 60_000).length;
    const lit = customerArrivals(createRng(5), 60_000, 6).length;
    expect(plain).toBeGreaterThanOrEqual(11);
    expect(lit).toBeGreaterThanOrEqual(plain + 4);
    expect(lit).toBeLessThanOrEqual(plain + 8);
  });

  it('Velvet Displays (a set reward, P10): the notebook learns what customers feel', () => {
    const state = createNewGame();
    state.purchasedUpgradeIds.push('shelf-1');
    // Completing Dress Uniform lays the velvet: +10%.
    for (const def of setItems('dress-uniform')) state.discovered[def.id] = 100;
    state.displaySlots[0] = { item: item('c', 'gold-chain'), price: 115 };
    const visit = customerVisit(state, 0, 'tourist', rngOf(0.99));
    expect(visit?.reaction).toBe('fair');
    // 115 / (100 × 1.1), not 1.15: a fair note can't contradict the rules.
    expect(state.priceBook['gold-chain'].fairMax).toBeCloseTo(115 / 110);
  });
});
