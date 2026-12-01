import { describe, expect, it } from 'vitest';
import { UPGRADE_TRACKS, UPGRADES } from '../data/upgrades';
import type { UpgradeDef } from '../types/upgrades';
import { bagSize } from './bag';
import { detectorStats } from './detector';
import { digTools } from './dig';
import { runDurationMs } from './run';
import { createNewGame, type GameState } from './state';
import {
  NO_MODIFIERS,
  buyProblem,
  buyUpgrade,
  displaySlotCount,
  getModifiers,
  trackLevel,
} from './upgrades';
import { estimatedValue } from './value';

/** A new game that already owns these upgrades. */
function owning(...ids: string[]): GameState {
  const state = createNewGame();
  state.purchasedUpgradeIds = ids;
  return state;
}

const chain = {
  uid: 'a',
  defId: 'gold-chain',
  condition: 100,
  foundAt: 'beach',
  foundDay: 1,
};

describe('the C9 upgrade data', () => {
  it('has five tracks of 3 levels with rising costs', () => {
    expect(UPGRADE_TRACKS.map((t) => t.id)).toEqual([
      'bag',
      'battery',
      'coil',
      'shovel',
      'shelf',
    ]);
    for (const track of UPGRADE_TRACKS) {
      expect(track.costs).toHaveLength(3);
      expect(track.costs[1]).toBeGreaterThan(track.costs[0]);
      expect(track.costs[2]).toBeGreaterThan(track.costs[1]);
    }
  });

  it('makes each level need the one before it', () => {
    const byId = (id: string) => UPGRADES.find((u) => u.id === id);
    expect(byId('bag-1')?.prerequisites).toEqual([]);
    expect(byId('bag-2')?.prerequisites).toEqual(['bag-1']);
    expect(byId('bag-3')?.prerequisites).toEqual(['bag-2']);
  });
});

describe('getModifiers', () => {
  it('is all zeros (and x1) with no upgrades', () => {
    expect(getModifiers(createNewGame())).toEqual(NO_MODIFIERS);
  });

  it('adds up every level owned', () => {
    const modifiers = getModifiers(
      owning('bag-1', 'bag-2', 'battery-1', 'coil-1', 'shovel-1', 'shelf-1'),
    );
    expect(modifiers.bagSlots).toBe(4);
    expect(modifiers.runSeconds).toBe(15);
    expect(modifiers.detectorDepthCm).toBe(10);
    expect(modifiers.shovelAccuracy).toBeCloseTo(0.15);
    expect(modifiers.displaySlots).toBe(1);
    expect(modifiers.sellPriceMultiplier).toBe(1);
  });

  it('multiplies { multiply } effects', () => {
    const shopUpgrade = (id: string, multiply: number): UpgradeDef => ({
      id,
      branch: 'shop',
      name: id,
      description: '',
      cost: 1,
      prerequisites: [],
      effects: [{ stat: 'sellPriceMultiplier', multiply }],
    });
    const upgrades = [shopUpgrade('sign', 1.1), shopUpgrade('lights', 1.5)];
    const modifiers = getModifiers(owning('sign', 'lights'), upgrades);
    expect(modifiers.sellPriceMultiplier).toBeCloseTo(1.65);
  });

  it('ignores ids that are no longer in the game', () => {
    expect(getModifiers(owning('removed-upgrade'))).toEqual(NO_MODIFIERS);
  });
});

describe('every system reads its bonus from getModifiers', () => {
  it('Run: Fresh Batteries add 15 s per level', () => {
    expect(runDurationMs(owning('battery-1', 'battery-2'))).toBe(90_000);
  });

  it('Run: Deeper Coil adds 10 cm detector depth per level', () => {
    const base = detectorStats(createNewGame());
    const upgraded = detectorStats(owning('coil-1', 'coil-2', 'coil-3'));
    expect(upgraded.maxDepthCm).toBe(base.maxDepthCm + 30);
    expect(upgraded.radiusPx).toBe(base.radiusPx);
  });

  it('Dig: Better Shovel makes target zones 15% wider per level', () => {
    const tools = digTools(owning('shovel-1'));
    expect(tools.targetWidthMultiplier).toBeCloseTo(1.15);
    expect(tools.speedMultiplier).toBe(1);
  });

  it('Bag: Bigger Bag adds 2 slots per level', () => {
    expect(bagSize(createNewGame())).toBe(6);
    expect(bagSize(owning('bag-1', 'bag-2', 'bag-3'))).toBe(12);
  });

  it('Value: the modifiers can be passed straight to estimatedValue', () => {
    const modifiers = getModifiers(createNewGame());
    expect(estimatedValue(chain, modifiers)).toBe(estimatedValue(chain));
  });
});

describe('trackLevel', () => {
  it('counts the levels owned in a row', () => {
    expect(trackLevel(createNewGame(), 'bag')).toBe(0);
    expect(trackLevel(owning('bag-1', 'bag-2'), 'bag')).toBe(2);
    expect(trackLevel(owning('bag-1', 'bag-2', 'bag-3'), 'bag')).toBe(3);
  });
});

describe('buyUpgrade', () => {
  it('takes the money and records the level', () => {
    const state = createNewGame();
    state.money = 100;
    expect(buyUpgrade(state, 'bag-1')).toBeNull();
    expect(state.money).toBe(60);
    expect(state.purchasedUpgradeIds).toEqual(['bag-1']);
    expect(bagSize(state)).toBe(8);
  });

  it('refuses without enough money, changing nothing', () => {
    const state = createNewGame();
    state.money = 39;
    expect(buyUpgrade(state, 'bag-1')).toBe('not-enough-money');
    expect(state.money).toBe(39);
    expect(state.purchasedUpgradeIds).toEqual([]);
  });

  it('refuses a level before the previous one', () => {
    const state = createNewGame();
    state.money = 1000;
    expect(buyProblem(state, 'bag-2')).toBe('needs-previous');
    expect(buyUpgrade(state, 'bag-2')).toBe('needs-previous');
    expect(state.money).toBe(1000);
  });

  it('refuses a level already owned, and unknown ids', () => {
    const state = owning('bag-1');
    state.money = 1000;
    expect(buyUpgrade(state, 'bag-1')).toBe('owned');
    expect(buyUpgrade(state, 'nope')).toBe('unknown');
    expect(state.money).toBe(1000);
  });

  it('Extra Shelf adds an empty shelf and keeps the shelved items', () => {
    const state = createNewGame();
    state.money = 1000;
    state.displaySlots[0] = { item: chain, price: 50 };
    expect(displaySlotCount(state)).toBe(3);

    expect(buyUpgrade(state, 'shelf-1')).toBeNull();
    expect(state.displaySlots).toHaveLength(4);
    expect(state.displaySlots[0]).toEqual({ item: chain, price: 50 });
    expect(state.displaySlots[3]).toBeNull();

    buyUpgrade(state, 'shelf-2');
    buyUpgrade(state, 'shelf-3');
    expect(state.displaySlots).toHaveLength(6);
  });
});
