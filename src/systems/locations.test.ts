import { describe, expect, it } from 'vitest';
import { TIER_UNLOCK_COSTS } from '../data/balance';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import {
  bestUnlockedLocation,
  isLocationUnlocked,
  locationById,
  requiredDetectorName,
  unlockLocation,
  unlockProblem,
} from './locations';
import { createNewGame } from './state';

const location = (id: string) => locationById(id)!;

describe('location data', () => {
  it('has at least 3 locations, one per tier from 1, the Beach free', () => {
    expect(LOCATIONS.length).toBeGreaterThanOrEqual(3);
    LOCATIONS.forEach((l, i) => expect(l.tier).toBe(i + 1));
    expect(LOCATIONS[0].id).toBe('beach');
    expect(LOCATIONS[0].unlockCost).toBe(0);
  });

  it('costs come from TIER_UNLOCK_COSTS and rise with the tier', () => {
    LOCATIONS.forEach((l, i) => {
      expect(l.unlockCost).toBe(TIER_UNLOCK_COSTS[l.tier]);
      if (i > 0) {
        expect(l.unlockCost).toBeGreaterThan(LOCATIONS[i - 1].unlockCost);
      }
    });
  });

  it('has 15–25 items per location, only junk shared (distinct loot)', () => {
    for (const l of LOCATIONS) {
      const ids = l.lootTable.itemIds;
      expect(ids.length).toBeGreaterThanOrEqual(15);
      expect(ids.length).toBeLessThanOrEqual(25);
      for (const id of ids) {
        const item = ITEMS.find((i) => i.id === id)!;
        if (!item.junk) expect(item.locationIds).toEqual([l.id]);
      }
    }
  });

  it('better tiers hold more valuable treasure', () => {
    const best = (id: string) =>
      Math.max(
        ...ITEMS.filter((i) => i.locationIds.includes(id)).map(
          (i) => i.baseValue,
        ),
      );
    for (let i = 1; i < LOCATIONS.length; i++) {
      expect(best(LOCATIONS[i].id)).toBeGreaterThan(best(LOCATIONS[i - 1].id));
    }
  });
});

describe('unlocking', () => {
  it('a new game has only the Beach', () => {
    const state = createNewGame();
    expect(LOCATIONS.filter((l) => isLocationUnlocked(state, l))).toEqual([
      location('beach'),
    ]);
    expect(bestUnlockedLocation(state).id).toBe('beach');
  });

  it('takes the money and unlocks it', () => {
    const state = createNewGame();
    state.money = 1e6;
    state.ownedDetectorIds.push('wide');
    expect(unlockLocation(state, 'battlefield')).toBeNull();
    expect(state.money).toBe(1e6 - location('battlefield').unlockCost);
    expect(isLocationUnlocked(state, location('battlefield'))).toBe(true);
    expect(bestUnlockedLocation(state).id).toBe('battlefield');
  });

  it('says why it cannot, and changes nothing', () => {
    const state = createNewGame();
    state.ownedDetectorIds.push('wide');
    expect(unlockProblem(state, 'nowhere')).toBe('unknown');
    expect(unlockProblem(state, 'beach')).toBe('unlocked');
    expect(unlockLocation(state, 'battlefield')).toBe('not-enough-money');
    expect(state.unlockedLocationIds).toEqual(['beach']);
    expect(state.money).toBe(0);
  });

  it('opens tiers in order', () => {
    const state = createNewGame();
    state.money = 1e6;
    state.ownedDetectorIds.push('wide', 'deep');
    expect(unlockProblem(state, 'ruins')).toBe('previous-tier');
    unlockLocation(state, 'battlefield');
    expect(unlockProblem(state, 'ruins')).toBeNull();
  });

  it('needs the required detector', () => {
    const state = createNewGame();
    state.money = 1e6;
    expect(requiredDetectorName(location('battlefield'))).toBe('Wide Sweep');
    expect(unlockProblem(state, 'battlefield')).toBe('needs-detector');
    state.ownedDetectorIds.push('wide');
    expect(unlockLocation(state, 'battlefield')).toBeNull();
    expect(unlockProblem(state, 'ruins')).toBe('needs-detector');
    expect(requiredDetectorName(location('beach'))).toBeNull();
  });
});
