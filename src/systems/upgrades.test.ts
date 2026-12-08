import { describe, expect, it } from 'vitest';
import {
  TREE_PLACEHOLDERS,
  TREE_ROOT,
  TREE_TAG,
  UPGRADE_TRACKS,
  UPGRADES,
  upgradeLevel,
} from '../data/upgrades';
import { RARITIES } from '../types/items';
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
  missingPrerequisites,
  nextNode,
  nodeState,
  upgradeTier,
} from './upgrades';

/** A new game that already owns these upgrades. */
function owning(...ids: string[]): GameState {
  const state = createNewGame();
  state.purchasedUpgradeIds = ids;
  state.dailyEventId = null; // only the upgrades' bonuses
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
  it('has the C9 tracks and the P3 shop tracks, with rising costs', () => {
    expect(UPGRADE_TRACKS.map((t) => t.id)).toEqual([
      'bag',
      'battery',
      'coil',
      'shovel',
      'shelf',
      'spade',
      'eye',
      'lights',
      'velvet',
      'cabinet',
      'cleaning',
      'guide-common',
      'guide-uncommon',
      'guide-rare',
      'guide-epic',
      'guide-legendary',
      'expert',
    ]);
    for (const track of UPGRADE_TRACKS) {
      for (let i = 1; i < track.costs.length; i++) {
        expect(track.costs[i]).toBeGreaterThan(track.costs[i - 1]);
      }
    }
  });

  it('hangs side tracks off their own branch (P3 shop, P13 dig perks), costing more than it', () => {
    const byId = (id: string) => UPGRADES.find((u) => u.id === id)!;
    for (const track of UPGRADE_TRACKS.filter((t) => t.after)) {
      const first = byId(`${track.id}-1`);
      expect(first.branch).toBe(byId(track.after!).branch);
      expect(first.prerequisites).toEqual([track.after]);
      // The simulation buys the cheapest thing it can: a cheaper upgrade
      // behind a dearer one would be bought out of order.
      expect(first.cost).toBeGreaterThan(byId(track.after!).cost);
    }
    expect(byId('lights-2').prerequisites).toEqual(['lights-1']);
    expect(byId('expert-1').prerequisites).toEqual(['guide-rare-1']);
  });

  it('makes each level need the one before it', () => {
    const byId = (id: string) => UPGRADES.find((u) => u.id === id);
    expect(byId('bag-1')?.prerequisites).toEqual([]);
    expect(byId('bag-2')?.prerequisites).toEqual(['bag-1']);
    expect(byId('bag-3')?.prerequisites).toEqual(['bag-2']);
  });

  it('grows each track away from the hub, one cell per level', () => {
    const fromHub = (c: { x: number; y: number }) =>
      Math.hypot(c.x - TREE_ROOT.x, c.y - TREE_ROOT.y);
    for (const track of UPGRADE_TRACKS) {
      // A stacked track (E11) is one tag for all its levels.
      expect(track.points).toHaveLength(track.stacked ? 1 : track.costs.length);
      for (let i = 1; i < track.points.length; i++) {
        expect(fromHub(track.points[i])).toBeGreaterThan(
          fromHub(track.points[i - 1]),
        );
      }
    }
  });

  it('gives every level of a track the same icon, named like docs/ART.md', () => {
    const byId = (id: string) => UPGRADES.find((u) => u.id === id);
    expect(byId('bag-1')?.icon).toBe('upgrade-bag');
    expect(byId('bag-3')?.icon).toBe('upgrade-bag');
  });

  it('keeps the tags apart, on the sheet', () => {
    // A stacked track's levels share one tag (E11): count it once.
    const tags = UPGRADES.filter((u) => {
      const found = upgradeLevel(u.id);
      return !found?.track.stacked || found.level === 1;
    });
    const spots = [...tags, ...TREE_PLACEHOLDERS];
    spots.forEach((a, i) => {
      expect(Math.abs(a.x)).toBeLessThan(456 - TREE_TAG.width / 2);
      expect(Math.abs(a.y)).toBeLessThan(234 - TREE_TAG.height / 2);
      for (const b of spots.slice(i + 1)) {
        const apart =
          Math.abs(a.x - b.x) >= TREE_TAG.width + 6 ||
          Math.abs(a.y - b.y) >= TREE_TAG.height + 6;
        if (!apart) throw new Error(`crowded: ${a.x},${a.y} and ${b.x},${b.y}`);
      }
    });
  });

  it('has one Price Guide tag per rarity, each needing the one before (E11)', () => {
    const guides = UPGRADE_TRACKS.filter((t) => t.id.startsWith('guide-'));
    expect(guides.map((t) => t.rarity)).toEqual([...RARITIES]);
    guides.forEach((track, i) => {
      expect(track.stacked).toBe(true);
      expect(track.costs).toHaveLength(3);
      expect(track.after).toBe(i === 0 ? undefined : `${guides[i - 1].id}-1`);
    });
    const byId = (id: string) => UPGRADES.find((u) => u.id === id)!;
    expect(byId('guide-rare-2').prerequisites).toEqual(['guide-rare-1']);
    expect(byId('guide-rare-1').description).toBe(
      'Rough value ranges for rare items.',
    );
    expect(byId('guide-rare-3').description).toBe(
      'Exact values for rare items.',
    );
  });

  it('keeps the hub cell free', () => {
    expect(
      UPGRADES.filter((u) => u.x === TREE_ROOT.x && u.y === TREE_ROOT.y),
    ).toEqual([]);
  });
});

describe('getModifiers', () => {
  it('is all zeros (and x1) with no upgrades', () => {
    expect(getModifiers(owning())).toEqual(NO_MODIFIERS);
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
  });

  it('multiplies { multiply } effects', () => {
    const shopUpgrade = (id: string, multiply: number): UpgradeDef => ({
      id,
      branch: 'shop',
      name: id,
      description: '',
      cost: 1,
      prerequisites: [],
      effects: [{ stat: 'rareFinds', multiply }],
      icon: 'upgrade-test',
      x: 0,
      y: 0,
    });
    const upgrades = [shopUpgrade('sign', 1.1), shopUpgrade('lights', 1.5)];
    const modifiers = getModifiers(owning('sign', 'lights'), upgrades);
    expect(modifiers.rareFinds).toBeCloseTo(1.65);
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
    state.money = 100_000;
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

describe('nodeState', () => {
  it('is locked until the level before is owned', () => {
    const state = createNewGame();
    state.money = 1000;
    expect(nodeState(state, 'bag-2')).toBe('locked');
    expect(missingPrerequisites(state, 'bag-2').map((u) => u.id)).toEqual([
      'bag-1',
    ]);
  });

  it('is affordable, then available, then owned', () => {
    const state = owning('bag-1');
    const cost = UPGRADES.find((u) => u.id === 'bag-2')!.cost;
    state.money = cost;
    expect(nodeState(state, 'bag-2')).toBe('affordable');
    state.money = cost - 1;
    expect(nodeState(state, 'bag-2')).toBe('available');
    expect(nodeState(state, 'bag-1')).toBe('owned');
    expect(missingPrerequisites(state, 'bag-2')).toEqual([]);
  });

  it('needs every prerequisite when a node has several', () => {
    const node = (id: string, prerequisites: string[] = []): UpgradeDef => ({
      id,
      branch: 'gear',
      name: id,
      description: '',
      cost: 0,
      prerequisites,
      effects: [{ stat: 'bagSlots', add: 1 }],
      icon: 'upgrade-test',
      x: 0,
      y: 0,
    });
    const tree = [node('a'), node('b'), node('c', ['a', 'b'])];
    expect(nodeState(owning('a'), 'c', tree)).toBe('locked');
    expect(
      missingPrerequisites(owning('a'), 'c', tree).map((u) => u.id),
    ).toEqual(['b']);
    expect(nodeState(owning('a', 'b'), 'c', tree)).toBe('affordable');
  });
});

describe('nextNode', () => {
  // A small tree:  0 1 2
  //                3 . 4
  const nodes = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 1 },
    { x: 2, y: 1 },
  ];

  it('starts at the top-left node', () => {
    expect(nextNode(nodes, -1, 'down')).toBe(0);
  });

  it('moves to the nearest node in that direction', () => {
    expect(nextNode(nodes, 0, 'right')).toBe(1);
    expect(nextNode(nodes, 0, 'down')).toBe(3);
    expect(nextNode(nodes, 3, 'right')).toBe(4); // skips the empty cell
    expect(nextNode(nodes, 4, 'up')).toBe(2);
  });

  it('prefers straight ahead, and goes diagonally when nothing is', () => {
    expect(nextNode(nodes, 2, 'down')).toBe(4); // straight down
    expect(nextNode(nodes, 4, 'left')).toBe(3); // straight left, past the gap
    expect(nextNode(nodes, 1, 'down')).toBe(3); // nothing below 1
  });

  it('stays put at the edge', () => {
    expect(nextNode(nodes, 0, 'left')).toBe(0);
    expect(nextNode(nodes, 4, 'down')).toBe(4);
  });
});

describe('upgradeLevel', () => {
  it('finds the track and level of every upgrade', () => {
    for (const track of UPGRADE_TRACKS) {
      track.costs.forEach((_, i) => {
        const found = upgradeLevel(`${track.id}-${i + 1}`);
        expect(found?.track.id).toBe(track.id);
        expect(found?.level).toBe(i + 1);
      });
    }
  });

  it('is undefined for an unknown id', () => {
    expect(upgradeLevel('nope-1')).toBeUndefined();
    expect(upgradeLevel('bag-9')).toBeUndefined();
  });
});

describe('upgradeTier', () => {
  it('counts steps from START along the prerequisites', () => {
    expect(upgradeTier('bag-1')).toBe(1);
    expect(upgradeTier('bag-2')).toBe(2);
    expect(upgradeTier('shelf-3')).toBe(3);
    expect(upgradeTier('nope')).toBe(0);
  });
});
