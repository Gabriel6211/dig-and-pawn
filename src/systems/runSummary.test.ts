import { createRng } from './rng';
import { describe, expect, it } from 'vitest';
import type { ItemInstance } from '../types/items';
import {
  cleanFind,
  endedEarlyText,
  finishRun,
  sortByRarity,
  totalValue,
} from './runSummary';
import { deserialize, serialize } from './save';
import { createNewGame } from './state';
import { estimatedValue } from './value';

const item = (uid: string, defId: string, condition = 100): ItemInstance => ({
  uid,
  defId,
  condition,
  foundAt: 'beach',
  foundDay: 1,
});

describe('sortByRarity', () => {
  it('puts the rarest first', () => {
    const items = [
      item('a', 'bottle-cap'), // common
      item('b', 'spanish-escudo'), // legendary
      item('c', 'silver-ring'), // uncommon
      item('d', 'class-ring'), // epic
      item('e', 'gold-chain'), // rare
    ];
    expect(sortByRarity(items).map((it) => it.uid)).toEqual([
      'b',
      'd',
      'e',
      'c',
      'a',
    ]);
  });

  it('sorts the same rarity by value, highest first', () => {
    const items = [
      item('worn', 'gold-chain', 65),
      item('mint', 'gold-chain', 100),
      item('damaged', 'gold-chain', 30),
    ];
    expect(sortByRarity(items).map((it) => it.uid)).toEqual([
      'mint',
      'worn',
      'damaged',
    ]);
  });

  it('leaves the input untouched', () => {
    const items = [item('a', 'bottle-cap'), item('b', 'spanish-escudo')];
    sortByRarity(items);
    expect(items.map((it) => it.uid)).toEqual(['a', 'b']);
  });
});

describe('totalValue', () => {
  it('is 0 for an empty bag', () => {
    expect(totalValue([])).toBe(0);
  });

  it('adds up each estimated value', () => {
    const items = [item('a', 'gold-chain', 65), item('b', 'penny')];
    expect(totalValue(items)).toBe(
      estimatedValue(items[0]) + estimatedValue(items[1]),
    );
  });
});

describe('finishRun', () => {
  it('moves the items to the backroom, next to what was there', () => {
    const state = createNewGame();
    state.backroom.push(item('old', 'penny'));
    finishRun(
      state,
      [item('a', 'gold-chain'), item('b', 'penny')],
      createRng(1),
    );
    expect(state.backroom.map((it) => it.uid)).toEqual(['old', 'a', 'b']);
  });

  it('advances the day and counts the run', () => {
    const state = createNewGame();
    finishRun(state, [item('a', 'penny'), item('b', 'penny')], createRng(1));
    finishRun(state, [], createRng(1));
    expect(state.day).toBe(3);
    expect(state.stats.runs).toBe(2);
    expect(state.stats.itemsFound).toBe(2);
  });

  it('keeps the moved items through a save and load', () => {
    const state = createNewGame();
    const found = [item('a', 'gold-chain', 65)];
    finishRun(state, found, createRng(1));
    const loaded = deserialize(serialize(state));
    expect(loaded?.backroom).toEqual(found);
    expect(loaded?.day).toBe(2);
  });
});

describe('endedEarlyText', () => {
  it('shows the time left, rounded up like the clock', () => {
    expect(endedEarlyText(23_400)).toBe('Ended early - 0:24 left');
    expect(endedEarlyText(75_000)).toBe('Ended early - 1:15 left');
  });

  it('is null when the time ran out', () => {
    expect(endedEarlyText(0)).toBeNull();
    expect(endedEarlyText(-16)).toBeNull();
  });
});

describe('Cleaning Station (P3)', () => {
  it('cleans a find up to mint, never a broken one', () => {
    expect(cleanFind(item('a', 'gold-chain', 65), 15).condition).toBe(80);
    expect(cleanFind(item('a', 'gold-chain', 95), 15).condition).toBe(100);
    expect(cleanFind(item('a', 'gold-chain', 0), 15).condition).toBe(0);
    expect(cleanFind(item('a', 'gold-chain', 30), 0).condition).toBe(30);
  });

  it('cleans the finds as they go to storage, once bought', () => {
    const finds = [item('a', 'gold-chain', 65)];
    const plain = createNewGame();
    expect(finishRun(plain, finds, createRng(1))[0].condition).toBe(65);
    const cleaned = createNewGame();
    cleaned.purchasedUpgradeIds.push('shelf-1', 'cleaning-1');
    expect(finishRun(cleaned, finds, createRng(1))[0].condition).toBe(80);
    expect(cleaned.backroom[0].condition).toBe(80);
    expect(finds[0].condition).toBe(65); // the bag's copy isn't changed
  });
});
