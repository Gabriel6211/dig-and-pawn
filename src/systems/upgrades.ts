/**
 * Buying upgrades and adding up what they do (C9). Pure: no Phaser, so it's
 * tested in upgrades.test.ts.
 *
 * Every system reads its bonuses through getModifiers(state), never by
 * looking at purchasedUpgradeIds itself, so there is one place that knows
 * how upgrades combine.
 */
import { UPGRADE_TRACKS, UPGRADES, levelId } from '../data/upgrades';
import type { Modifier, ModifierStat, UpgradeDef } from '../types/upgrades';
import { completedSetEffects } from './collection';
import { todaysEvent } from './dailyEvents';
import { perkEffects } from './shopPerks';
import { STARTING_DISPLAY_SLOTS } from '../data/balance';
import type { GameState } from './state';

/**
 * The total bonus for every stat, from upgrades, completed sets (P6), shop
 * perks (E9) and today's event (P8).
 */
export type Modifiers = Record<ModifierStat, number>;

/** No bonuses: nothing added (0), nothing multiplied (1). */
export const NO_MODIFIERS: Readonly<Modifiers> = {
  bagSlots: 0,
  runSeconds: 0,
  detectorDepthCm: 0,
  detectorRadius: 0,
  shovelAccuracy: 0,
  displaySlots: 0,
  customersPerDay: 0,
  collectorWeight: 1,
  touristWeight: 1,
  groundHardness: 1,
  tidalTargets: 0,
  rareFinds: 1,
  priceTolerance: 0,
  cleaning: 0,
  appraisal: 0,
  tipChance: 1,
};

/**
 * Adds up the effects of every upgrade the player owns and every collection
 * set they completed (P6), and today's event (P8; see withoutEvent). `{ add }` effects are
 * summed and `{ multiply }` effects multiplied, e.g. two "+2 bag slots" give
 * bagSlots 4. `upgrades` is only there so tests can pass their own list.
 */
export function getModifiers(
  state: Readonly<GameState>,
  upgrades: readonly UpgradeDef[] = UPGRADES,
): Modifiers {
  const total: Modifiers = { ...NO_MODIFIERS };
  for (const effects of Object.values(bonusSources(state, upgrades))) {
    applyEffects(total, effects);
  }
  return total;
}

/** Where a bonus comes from (the board's Bonuses page, E9). */
export type BonusSource = 'upgrades' | 'sets' | 'perks' | 'event';

/** Every effect the player has now, by where it comes from. */
export function bonusSources(
  state: Readonly<GameState>,
  upgrades: readonly UpgradeDef[] = UPGRADES,
): Record<BonusSource, readonly Modifier[]> {
  return {
    upgrades: state.purchasedUpgradeIds.flatMap(
      // An upgrade removed from the game: ignore it.
      (id) => upgrades.find((u) => u.id === id)?.effects ?? [],
    ),
    sets: completedSetEffects(state),
    perks: perkEffects(state),
    event: todaysEvent(state)?.effects ?? [],
  };
}

export function applyEffects(
  total: Modifiers,
  effects: readonly Modifier[],
): void {
  for (const effect of effects) {
    if ('add' in effect) total[effect.stat] += effect.add;
    else total[effect.stat] *= effect.multiply;
  }
}

/** How many levels of a track the player owns (0 = none). */
export function trackLevel(
  state: Readonly<GameState>,
  trackId: string,
): number {
  const track = UPGRADE_TRACKS.find((t) => t.id === trackId);
  if (!track) return 0;
  let level = 0;
  while (
    level < track.costs.length &&
    state.purchasedUpgradeIds.includes(levelId(trackId, level + 1))
  ) {
    level++;
  }
  return level;
}

/** Why an upgrade can't be bought, or null when it can. */
export type BuyProblem =
  'unknown' | 'owned' | 'needs-previous' | 'not-enough-money';

export function buyProblem(
  state: Readonly<GameState>,
  upgradeId: string,
  upgrades: readonly UpgradeDef[] = UPGRADES,
): BuyProblem | null {
  const upgrade = upgrades.find((u) => u.id === upgradeId);
  if (!upgrade) return 'unknown';
  if (state.purchasedUpgradeIds.includes(upgradeId)) return 'owned';
  const hasPrevious = upgrade.prerequisites.every((id) =>
    state.purchasedUpgradeIds.includes(id),
  );
  if (!hasPrevious) return 'needs-previous';
  if (state.money < upgrade.cost) return 'not-enough-money';
  return null;
}

/**
 * Buys an upgrade: takes the money, records it and applies anything that
 * changes the save's shape (new shelves). Changes `state` in place (call it
 * inside gameStore.update). Returns the problem instead when it can't.
 */
export function buyUpgrade(
  state: GameState,
  upgradeId: string,
  upgrades: readonly UpgradeDef[] = UPGRADES,
): BuyProblem | null {
  const problem = buyProblem(state, upgradeId, upgrades);
  if (problem) return problem;
  const upgrade = upgrades.find((u) => u.id === upgradeId)!;
  state.money -= upgrade.cost;
  state.purchasedUpgradeIds.push(upgradeId);
  fitDisplaySlots(state, upgrades);
  return null;
}

/** How many shelves the shop has: the starting ones plus Extra Shelf upgrades. */
export function displaySlotCount(
  state: Readonly<GameState>,
  upgrades: readonly UpgradeDef[] = UPGRADES,
): number {
  return STARTING_DISPLAY_SLOTS + getModifiers(state, upgrades).displaySlots;
}

/**
 * Adds empty shelves until there are displaySlotCount() of them. Never
 * removes one, so an item on a shelf can't disappear.
 */
export function fitDisplaySlots(
  state: GameState,
  upgrades: readonly UpgradeDef[] = UPGRADES,
): void {
  const count = displaySlotCount(state, upgrades);
  while (state.displaySlots.length < count) state.displaySlots.push(null);
}

/**
 * How a node looks on the upgrade tree (P1):
 * - owned: bought.
 * - affordable: every prerequisite owned and enough money: you can buy it now.
 * - available: every prerequisite owned, but not enough money yet.
 * - locked: a prerequisite is missing.
 * Built on buyProblem, so the tree always agrees with what buyUpgrade allows.
 */
export type NodeState = 'owned' | 'affordable' | 'available' | 'locked';

export function nodeState(
  state: Readonly<GameState>,
  upgradeId: string,
  upgrades: readonly UpgradeDef[] = UPGRADES,
): NodeState {
  switch (buyProblem(state, upgradeId, upgrades)) {
    case null:
      return 'affordable';
    case 'not-enough-money':
      return 'available';
    case 'owned':
      return 'owned';
    default:
      return 'locked';
  }
}

/** The prerequisites of an upgrade that the player doesn't own yet. */
export function missingPrerequisites(
  state: Readonly<GameState>,
  upgradeId: string,
  upgrades: readonly UpgradeDef[] = UPGRADES,
): UpgradeDef[] {
  const upgrade = upgrades.find((u) => u.id === upgradeId);
  if (!upgrade) return [];
  return upgrade.prerequisites
    .filter((id) => !state.purchasedUpgradeIds.includes(id))
    .map((id) => upgrades.find((u) => u.id === id))
    .filter((u): u is UpgradeDef => u !== undefined);
}

export type Direction = 'left' | 'right' | 'up' | 'down';

/**
 * Keyboard movement on the tree: the index of the nearest node in that
 * direction from node `from`, or `from` itself when there is none. Nodes
 * straight ahead win over nodes off to the side (sideways distance counts
 * double). With nothing selected yet (from = -1) it picks the top-left node.
 */
export function nextNode(
  nodes: readonly { x: number; y: number }[],
  from: number,
  direction: Direction,
): number {
  if (nodes.length === 0) return -1;
  if (from < 0 || from >= nodes.length) {
    let best = 0;
    nodes.forEach((n, i) => {
      const b = nodes[best];
      if (n.y < b.y || (n.y === b.y && n.x < b.x)) best = i;
    });
    return best;
  }
  const start = nodes[from];
  let best = from;
  let bestScore = Infinity;
  nodes.forEach((n, i) => {
    const dx = n.x - start.x;
    const dy = n.y - start.y;
    // "ahead" is the distance in the chosen direction, "side" across it.
    const ahead = { left: -dx, right: dx, up: -dy, down: dy }[direction];
    const side = direction === 'left' || direction === 'right' ? dy : dx;
    if (ahead <= 0) return;
    const score = ahead + 2 * Math.abs(side);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/**
 * A node's tier (A11): how many steps it is from START along its
 * prerequisites. Level 1 nodes are tier 1; each node is one more than the
 * highest tier among the nodes it needs. Shown in the tree's popup.
 */
export function upgradeTier(id: string): number {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def || def.prerequisites.length === 0) return def ? 1 : 0;
  return 1 + Math.max(...def.prerequisites.map(upgradeTier));
}
