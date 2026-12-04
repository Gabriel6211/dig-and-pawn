import { describe, expect, it } from 'vitest';
import { DIG_PRESSURE, FIND_JUICE } from '../data/juice';
import { RARITIES } from '../types/items';
import { countedMoney, digPressure, findJuice, moneyChangeText } from './juice';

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

describe('digPressure', () => {
  it('never eases off for a rarer item', () => {
    const more = [
      'vignette',
      'openShakeMs',
      'openShakeIntensity',
      'hitShakeMs',
      'hitShakeIntensity',
    ] as const;
    for (let i = 1; i < RARITIES.length; i++) {
      const lower = DIG_PRESSURE[RARITIES[i - 1]];
      const higher = DIG_PRESSURE[RARITIES[i]];
      for (const key of more) {
        expect(higher[key]).toBeGreaterThanOrEqual(lower[key]);
      }
      // Quieter music and a faster aura and heartbeat mean more pressure.
      expect(higher.musicLevel).toBeLessThanOrEqual(lower.musicLevel);
      expect(higher.auraMs).toBeLessThanOrEqual(lower.auraMs);
      if (lower.heartbeatMs > 0) {
        expect(higher.heartbeatMs).toBeLessThan(lower.heartbeatMs);
      }
    }
  });

  it('gives every item a heartbeat and red edges when one miss would break it', () => {
    for (const rarity of RARITIES) {
      const calm = digPressure(rarity, false, false);
      const danger = digPressure(rarity, true, false);
      expect(danger.danger).toBe(true);
      expect(danger.heartbeatMs).toBeGreaterThan(0);
      if (calm.heartbeatMs > 0) {
        expect(danger.heartbeatMs).toBeLessThan(calm.heartbeatMs);
      }
      expect(danger.vignette).toBeGreaterThanOrEqual(calm.vignette);
    }
  });

  it('drops the shakes with reduce motion, keeps the sound and edges', () => {
    const calm = digPressure('legendary', false, true);
    expect(calm.openShakeMs).toBe(0);
    expect(calm.hitShakeIntensity).toBe(0);
    expect(calm.heartbeatMs).toBe(DIG_PRESSURE.legendary.heartbeatMs);
    expect(calm.vignette).toBe(DIG_PRESSURE.legendary.vignette);
  });
});
