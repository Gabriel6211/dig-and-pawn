import { createRng } from './rng';
import { describe, expect, it } from 'vitest';
import { COLLECTION_SETS } from '../data/collections';
import { ITEMS } from '../data/items';
import type { ItemInstance } from '../types/items';
import {
  bestFinds,
  bookItems,
  CABINET_ITEMS,
  isSetComplete,
  newlyCompletedSets,
  recordFinds,
  setItems,
} from './collection';
import { bagSize } from './bag';
import { finishRun } from './runSummary';
import { runDurationMs } from './run';
import { deserialize, serialize } from './save';
import { createNewGame } from './state';
import { getModifiers, NO_MODIFIERS } from './upgrades';

let uid = 0;
function found(defId: string, condition = 80): ItemInstance {
  return { uid: `u${uid++}`, defId, condition, foundAt: 'beach', foundDay: 1 };
}

describe('discovering', () => {
  it('a finished run records finds with their best condition', () => {
    const state = createNewGame();
    finishRun(state, [found('penny', 60), found('penny', 90)], createRng(1));
    finishRun(state, [found('penny', 30), found('quarter', 50)], createRng(1));
    expect(state.discovered).toEqual({ penny: 90, quarter: 50 });
  });

  it('a known condition replaces an unknown one', () => {
    const discovered = { penny: null };
    recordFinds(discovered, [found('penny', 40)]);
    expect(discovered).toEqual({ penny: 40 });
  });
});

describe('bestFinds (Glass Cabinet)', () => {
  const ids = (state: ReturnType<typeof createNewGame>) =>
    bestFinds(state).map((def) => def.id);

  it('is empty before the first find, and never shows junk', () => {
    const state = createNewGame();
    expect(ids(state)).toEqual([]);
    recordFinds(state.discovered, [found('bottle-cap')]);
    expect(ids(state)).toEqual([]);
  });

  it('sorts by rarity, then value', () => {
    const state = createNewGame();
    recordFinds(state.discovered, [
      found('penny'),
      found('quarter'),
      found('gold-torc'),
    ]);
    expect(ids(state)).toEqual(['gold-torc', 'quarter', 'penny']);
  });

  it('keeps a find that was sold', () => {
    const state = createNewGame();
    finishRun(state, [found('gold-torc')], createRng(1));
    state.backroom = [];
    expect(ids(state)).toEqual(['gold-torc']);
  });

  it('shows the best few, every legendary among them', () => {
    const state = createNewGame();
    recordFinds(
      state.discovered,
      ITEMS.map((def) => found(def.id)),
    );
    const best = bestFinds(state);
    expect(best).toHaveLength(CABINET_ITEMS);
    const legendary = ITEMS.filter((def) => def.rarity === 'legendary');
    expect(best).toEqual(expect.arrayContaining(legendary));
  });
});

describe('sets', () => {
  it.each(COLLECTION_SETS)('completing $name grants its bonus', (set) => {
    const state = { ...createNewGame(), dailyEventId: null };
    for (const def of setItems(set.id)) {
      expect(getModifiers(state)).toEqual(NO_MODIFIERS);
      expect(isSetComplete(state, set.id)).toBe(false);
      recordFinds(state.discovered, [found(def.id)]);
    }
    expect(newlyCompletedSets([], state)).toEqual([set]);
    expect(newlyCompletedSets([set], state)).toEqual([]);
    const expected = { ...NO_MODIFIERS };
    for (const effect of set.effects) {
      if ('add' in effect) expected[effect.stat] += effect.add;
      else expected[effect.stat] *= effect.multiply;
    }
    expect(getModifiers(state)).toEqual(expected);
  });

  it('bonuses reach the game, survive a save and add to upgrades', () => {
    const state = createNewGame();
    for (const id of ['pocket-change', 'bronze-hoard']) {
      for (const def of setItems(id))
        recordFinds(state.discovered, [found(def.id)]);
    }
    state.purchasedUpgradeIds = ['bag-1'];
    const loaded = deserialize(serialize(state))!;
    expect(bagSize(loaded)).toBe(6 + 2 + 1);
    expect(runDurationMs(loaded)).toBe(75_000); // 60 s + Bronze Hoard 15 s
  });

  it('never need junk or a legendary', () => {
    for (const def of ITEMS.filter((d) => d.setId !== undefined)) {
      expect(def.junk ?? false).toBe(false);
      expect(def.rarity).not.toBe('legendary');
    }
  });

  it('every page fits the book: at most 20 items', () => {
    for (const id of ['beach', 'battlefield', 'ruins']) {
      expect(bookItems(id).length).toBeGreaterThan(0);
      expect(bookItems(id).length).toBeLessThanOrEqual(20);
    }
  });

  it('a broken item found at condition 0 still counts as found', () => {
    const state = createNewGame();
    recordFinds(state.discovered, [found('penny', 0)]);
    expect(state.discovered).toEqual({ penny: 0 });
  });
});

describe('selling a find', () => {
  it('still counts for its set', () => {
    const state = createNewGame();
    const items = setItems('pocket-change');
    finishRun(
      state,
      items.map((d) => found(d.id)),
      createRng(1),
    );
    state.backroom = [];
    expect(isSetComplete(state, 'pocket-change')).toBe(true);
  });
});
