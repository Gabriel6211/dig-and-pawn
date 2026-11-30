import { describe, expect, it } from 'vitest';
import type { ItemInstance } from '../types/items';
import {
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

describe('dealerPrice', () => {
  it('pays 40% of the estimated value, rounded', () => {
    // gold-chain: rare, base 20, condition 65 → value $52 → 52 × 0.4 = 20.8 → $21.
    expect(dealerPrice(item('a', 'gold-chain', 65))).toBe(21);
    // spanish-escudo: legendary, base 60, mint → $1800 → $720.
    expect(dealerPrice(item('b', 'spanish-escudo'))).toBe(720);
  });

  it('never pays less than $1', () => {
    // bottle-cap: $1 → 0.4 would round to $0.
    expect(dealerPrice(item('a', 'bottle-cap'))).toBe(1);
  });

  it('applies sell-price modifiers through the value', () => {
    // gold-chain mint = $100; ×1.5 = $150 → $60.
    expect(
      dealerPrice(item('a', 'gold-chain'), { sellPriceMultiplier: 1.5 }),
    ).toBe(60);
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

    expect(sellToDealer(state, 'a')).toBe(21);
    expect(state.backroom.map((it) => it.uid)).toEqual(['b']);
    expect(state.money).toBe(26);
    expect(state.stats.totalEarned).toBe(21);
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
