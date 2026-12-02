import { describe, expect, it } from 'vitest';
import { COLLECTION_SETS } from '../data/collections';
import { ITEMS } from '../data/items';
import type { ItemInstance } from '../types/items';
import {
  bookItems,
  isSetComplete,
  keepCandidate,
  keepItem,
  missingSetItemsInStorage,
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
    finishRun(state, [found('penny', 60), found('penny', 90)]);
    finishRun(state, [found('penny', 30), found('quarter', 50)]);
    expect(state.discovered).toEqual({ penny: 90, quarter: 50 });
  });

  it('a known condition replaces an unknown one', () => {
    const discovered = { penny: null };
    recordFinds(discovered, [found('penny', 40)]);
    expect(discovered).toEqual({ penny: 40 });
  });
});

describe('keeping items', () => {
  it('moves the best stored copy into the collection', () => {
    const state = createNewGame();
    const [worn, good] = [found('penny', 50), found('penny', 90)];
    state.backroom = [worn, good];
    expect(keepItem(state, 'penny').kept).toBe(true);
    expect(state.collection.penny).toBe(good);
    expect(state.backroom).toEqual([worn]);
  });

  it('only swaps in a better copy, and returns the old one to storage', () => {
    const state = createNewGame();
    const [old, worse, better] = [50, 40, 95].map((c) => found('penny', c));
    state.collection.penny = old;
    state.backroom = [worse];
    expect(keepItem(state, 'penny').kept).toBe(false);
    state.backroom.push(better);
    expect(keepItem(state, 'penny').kept).toBe(true);
    expect(state.collection.penny).toBe(better);
    expect(state.backroom).toEqual([worse, old]);
  });

  it('ignores items on shelves', () => {
    const state = createNewGame();
    state.displaySlots[0] = { item: found('penny'), price: 5 };
    expect(keepCandidate(state, 'penny')).toBeNull();
  });

  it('counts the kinds in storage that a set still misses', () => {
    const state = createNewGame();
    state.backroom = [
      found('penny'),
      found('penny'),
      found('quarter'),
      found('bottle-cap'), // in no set
    ];
    expect(missingSetItemsInStorage(state)).toBe(2);
    keepItem(state, 'penny');
    expect(missingSetItemsInStorage(state)).toBe(1);
  });
});

describe('sets', () => {
  it.each(COLLECTION_SETS)('completing $name grants its bonus', (set) => {
    const state = createNewGame();
    const items = setItems(set.id);
    state.backroom = items.map((d) => found(d.id));
    items.forEach((def, i) => {
      expect(getModifiers(state)).toEqual(NO_MODIFIERS);
      const last = i === items.length - 1;
      expect(keepItem(state, def.id).completedSetId).toBe(last ? set.id : null);
    });
    expect(isSetComplete(state, set.id)).toBe(true);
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
      for (const def of setItems(id)) state.collection[def.id] = found(def.id);
    }
    state.purchasedUpgradeIds = ['bag-1'];
    const loaded = deserialize(serialize(state))!;
    expect(bagSize(loaded)).toBe(6 + 2 + 1);
    expect(runDurationMs(loaded)).toBe(70_000);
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
