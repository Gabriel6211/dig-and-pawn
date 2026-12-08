import { describe, expect, it } from 'vitest';
import { SHOP_PERK_EFFECTS, SHOP_PERK_LEVELS } from '../data/balance';
import {
  levelProgress,
  nextLevelAt,
  perkEffects,
  perkLevel,
  withoutPerks,
} from './shopPerks';
import { createNewGame } from './state';
import { getModifiers, NO_MODIFIERS } from './upgrades';

describe('perkLevel and nextLevelAt', () => {
  it('turns points into levels at SHOP_PERK_LEVELS, capped', () => {
    const [one, two, three] = SHOP_PERK_LEVELS;
    expect(perkLevel(0)).toBe(0);
    expect(perkLevel(one - 1)).toBe(0);
    expect(perkLevel(one)).toBe(1);
    expect(perkLevel(two)).toBe(2);
    expect(perkLevel(three)).toBe(3);
    expect(perkLevel(three * 10)).toBe(3);
    expect(nextLevelAt(0)).toBe(one);
    expect(nextLevelAt(one)).toBe(two);
    expect(nextLevelAt(three)).toBeNull();
  });
});

describe('levelProgress', () => {
  it('counts only the current level, so a level-up starts a fresh row', () => {
    const [one, two, three] = SHOP_PERK_LEVELS;
    expect(levelProgress(0)).toEqual({ have: 0, need: one });
    expect(levelProgress(one)).toEqual({ have: 0, need: two - one });
    expect(levelProgress(two - 1)).toEqual({
      have: two - 1 - one,
      need: two - one,
    });
    expect(levelProgress(two)).toEqual({ have: 0, need: three - two });
    expect(levelProgress(three)).toEqual({
      have: three - two,
      need: three - two,
    });
    expect(levelProgress(three * 10)).toEqual({
      have: three - two,
      need: three - two,
    });
  });
});

describe('perk bonuses', () => {
  it('a new game has none', () => {
    const state = createNewGame();
    expect(perkEffects(state)).toEqual([]);
  });

  it('add up per level in getModifiers', () => {
    const state = createNewGame();
    state.dailyEventId = null;
    const [, two] = SHOP_PERK_LEVELS;
    state.perkPoints = {
      wordOfMouth: two, // level 2
      friendlyShop: two,
      goodName: two,
      collectors: two,
    };
    const m = getModifiers(state);
    const e = SHOP_PERK_EFFECTS;
    expect(m.customersPerDay).toBe(2 * e.wordOfMouth.add);
    expect(m.tipChance).toBeCloseTo(e.friendlyShop.multiply ** 2);
    expect(m.priceTolerance).toBeCloseTo(2 * e.goodName.add);
    expect(m.collectorWeight).toBeCloseTo(e.collectors.multiply ** 2);
    expect(getModifiers(withoutPerks(state))).toEqual(NO_MODIFIERS);
  });
});
