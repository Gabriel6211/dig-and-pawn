import { describe, expect, it } from 'vitest';
import { DIG_PRESS_JUICE, FIND_JUICE } from '../data/juice';
const rare = DIG_PRESS_JUICE.rare;
import { RARITIES } from '../types/items';
import { countedMoney, findJuice, moneyChangeText, strikeJuice } from './juice';

describe('findJuice', () => {
  it('never gets weaker for a rarer item', () => {
    const keys = [
      'sparkles',
      'shakeMs',
      'shakeIntensity',
      'flashMs',
      'freezeMs',
      'resultMs',
    ] as const;
    for (let i = 1; i < RARITIES.length; i++) {
      const lower = FIND_JUICE[RARITIES[i - 1]];
      const higher = FIND_JUICE[RARITIES[i]];
      for (const key of keys) {
        expect(higher[key]).toBeGreaterThanOrEqual(lower[key]);
      }
    }
  });

  it('makes a legendary an event: the most of everything, with a banner', () => {
    const legendary = findJuice('legendary', false);
    for (const rarity of RARITIES.filter((r) => r !== 'legendary')) {
      const other = findJuice(rarity, false);
      expect(legendary.sparkles).toBeGreaterThan(other.sparkles);
      expect(legendary.shakeIntensity).toBeGreaterThan(other.shakeIntensity);
      expect(legendary.resultMs).toBeGreaterThan(other.resultMs);
    }
    expect(legendary.flashMs).toBeGreaterThan(0);
    expect(legendary.freezeMs).toBeGreaterThan(0);
    expect(legendary.banner).toBe('LEGENDARY!');
  });

  it('turns off shake and flash with reduce motion, keeps the rest', () => {
    const full = findJuice('legendary', false);
    const calm = findJuice('legendary', true);
    expect(calm.shakeMs).toBe(0);
    expect(calm.shakeIntensity).toBe(0);
    expect(calm.flashMs).toBe(0);
    expect(calm.sparkles).toBe(full.sparkles);
    expect(calm.banner).toBe(full.banner);
    expect(calm.resultMs).toBe(full.resultMs);
  });

  it("doesn't change the shared table", () => {
    findJuice('legendary', true);
    expect(FIND_JUICE.legendary.shakeMs).toBeGreaterThan(0);
  });
});

describe('countedMoney', () => {
  it('counts in whole dollars and lands on the new amount', () => {
    expect(countedMoney(100, 200, 0)).toBe(100);
    expect(countedMoney(100, 200, 0.5)).toBe(150);
    expect(countedMoney(100, 133, 0.5)).toBe(117);
    expect(countedMoney(100, 200, 1)).toBe(200);
    expect(countedMoney(200, 50, 1.2)).toBe(50);
  });
});

describe('moneyChangeText', () => {
  it('signs the change', () => {
    expect(moneyChangeText(12)).toBe('+$12');
    expect(moneyChangeText(-40)).toBe('-$40');
    expect(moneyChangeText(0)).toBe('');
  });
});

describe('DIG_PRESS_JUICE', () => {
  it('never hits softer for a rarer item', () => {
    for (let i = 1; i < RARITIES.length; i++) {
      const lower = DIG_PRESS_JUICE[RARITIES[i - 1]];
      const higher = DIG_PRESS_JUICE[RARITIES[i]];
      for (const key of ['dirt', 'shakeMs', 'shakeIntensity'] as const) {
        expect(higher[key]).toBeGreaterThanOrEqual(lower[key]);
      }
    }
  });
});

describe('strikeJuice', () => {
  it('hits harder with every press: more shake, louder, lower', () => {
    let last = strikeJuice(rare, 0, 5, false);
    for (let i = 1; i < 5; i++) {
      const next = strikeJuice(rare, i, 5, false);
      expect(next.shakeIntensity).toBeGreaterThan(last.shakeIntensity);
      expect(next.shakeMs).toBeGreaterThanOrEqual(last.shakeMs);
      expect(next.volume).toBeGreaterThan(last.volume);
      expect(next.detune).toBeLessThan(last.detune);
      last = next;
    }
    expect(last.volume).toBe(1);
  });

  it('shakes harder for a rarer item at the same press', () => {
    expect(
      strikeJuice(DIG_PRESS_JUICE.legendary, 2, 7, false).shakeIntensity,
    ).toBeGreaterThan(
      strikeJuice(DIG_PRESS_JUICE.common, 2, 3, false).shakeIntensity,
    );
  });

  it('keeps the sound but drops the shake with reduce motion', () => {
    const calm = strikeJuice(DIG_PRESS_JUICE.legendary, 3, 7, true);
    expect(calm.shakeMs).toBe(0);
    expect(calm.shakeIntensity).toBe(0);
    expect(calm.volume).toBeGreaterThan(0);
  });
});
