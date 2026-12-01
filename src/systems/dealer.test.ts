import { describe, expect, it } from 'vitest';
import type { ItemInstance } from '../types/items';
import {
  dealerCut,
  dealerPrice,
  isJunk,
  junkSale,
  sellAllJunk,
  sellToDealer,
} from './dealer';
import { createNewGame } from './state';

const item = (uid: string, defId: string, condition = 100): ItemInstance => ({
  uid,
  defId,
  condition,
  foundAt: 'beach',
  foundDay: 1,
});

describe('dealerCut', () => {
  it('is between 30% and 50% for every item', () => {
    for (let i = 0; i < 500; i++) {
      const cut = dealerCut(item(`uid-${i}`, 'gold-chain'));
      expect(cut).toBeGreaterThanOrEqual(0.3);
      expect(cut).toBeLessThan(0.5);
    }
  });

  it('is the same every time for the same item', () => {
    expect(dealerCut(item('abc', 'gold-chain'))).toBe(
      dealerCut(item('abc', 'quarter')),
    );
  });

  it('differs between items, so the offer does not reveal the value', () => {
    const cuts = new Set(
      Array.from({ length: 20 }, (_, i) => dealerCut(item(`u${i}`, 'quarter'))),
    );
    expect(cuts.size).toBeGreaterThan(15);
  });
});

describe('dealerPrice', () => {
  it("pays the item's cut of its value, rounded", () => {
    // spanish-escudo: legendary, base 60, mint → $1800.
    const escudo = item('b', 'spanish-escudo');
    expect(dealerPrice(escudo)).toBe(Math.round(1800 * dealerCut(escudo)));
  });

  it('never pays less than $1', () => {
    // bottle-cap: $1 → 30-50% would round to $0.
    expect(dealerPrice(item('a', 'bottle-cap'))).toBe(1);
  });

  it('applies sell-price modifiers through the value', () => {
    // gold-chain mint = $100; ×1.5 = $150.
    const chain = item('a', 'gold-chain');
    expect(dealerPrice(chain, { sellPriceMultiplier: 1.5 })).toBe(
      Math.round(150 * dealerCut(chain)),
    );
  });
});

describe('isJunk', () => {
  it('is true only for items flagged junk', () => {
    expect(isJunk(item('a', 'bottle-cap'))).toBe(true);
    expect(isJunk(item('b', 'quarter'))).toBe(false);
  });

  it('throws on an unknown item id', () => {
    expect(() => isJunk(item('a', 'nope'))).toThrow(/unknown item id/);
  });
});

describe('sellToDealer', () => {
  it('removes the item and adds the money and total earned', () => {
    const state = createNewGame();
    state.money = 5;
    state.backroom = [item('a', 'gold-chain', 65), item('b', 'quarter')];
    const price = dealerPrice(state.backroom[0]);

    expect(sellToDealer(state, 'a')).toBe(price);
    expect(state.backroom.map((it) => it.uid)).toEqual(['b']);
    expect(state.money).toBe(5 + price);
    expect(state.stats.totalEarned).toBe(price);
  });

  it('does nothing for a uid that is not in the backroom', () => {
    const state = createNewGame();
    state.backroom = [item('a', 'quarter')];

    expect(sellToDealer(state, 'missing')).toBeNull();
    expect(state.backroom).toHaveLength(1);
    expect(state.money).toBe(0);
    expect(state.stats.totalEarned).toBe(0);
  });

  it('sells only one of two identical items', () => {
    const state = createNewGame();
    state.backroom = [item('a', 'quarter'), item('b', 'quarter')];

    sellToDealer(state, 'b');
    expect(state.backroom.map((it) => it.uid)).toEqual(['a']);
  });
});

describe('sellAllJunk', () => {
  it('sells every junk item and keeps everything else in order', () => {
    const state = createNewGame();
    state.backroom = [
      item('cap', 'bottle-cap'), // junk $1 → $1
      item('ring', 'silver-ring'),
      item('car', 'toy-car'), // junk $2 → $1
      item('chain', 'gold-chain'),
    ];

    expect(junkSale(state.backroom)).toEqual({ count: 2, earned: 2 });
    expect(sellAllJunk(state)).toEqual({ count: 2, earned: 2 });
    expect(state.backroom.map((it) => it.uid)).toEqual(['ring', 'chain']);
    expect(state.money).toBe(2);
    expect(state.stats.totalEarned).toBe(2);
  });

  it('does nothing when there is no junk', () => {
    const state = createNewGame();
    state.backroom = [item('ring', 'silver-ring')];

    expect(sellAllJunk(state)).toEqual({ count: 0, earned: 0 });
    expect(state.backroom).toHaveLength(1);
    expect(state.money).toBe(0);
  });
});
