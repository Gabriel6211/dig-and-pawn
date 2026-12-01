/**
 * The end of a run (C7): what you found, what it's worth, and moving it into
 * the shop. Pure rules, no Phaser, so they're tested in runSummary.test.ts.
 */
import { ITEMS } from '../data/items';
import { RARITIES, type ItemDef, type ItemInstance } from '../types/items';
import { formatTime } from './run';
import type { GameState } from './state';
import { estimatedValue, type ValueModifiers } from './value';

/** What happened during one run, shown on the summary screen. */
export interface RunStats {
  /** Digs finished, whether the item came out whole or broke. Give-ups don't count. */
  targetsDug: number;
  /** Items lost to three misses. */
  itemsBroken: number;
}

/**
 * The items rarest first (legendary … common); items of the same rarity are
 * sorted by value, highest first. Returns a new array.
 */
export function sortByRarity(
  items: readonly ItemInstance[],
  modifiers: ValueModifiers = {},
  defs: readonly ItemDef[] = ITEMS,
): ItemInstance[] {
  const rank = (item: ItemInstance): number => {
    const def = defs.find((d) => d.id === item.defId);
    if (!def) throw new Error(`sortByRarity: unknown item id "${item.defId}"`);
    return RARITIES.indexOf(def.rarity);
  };
  return [...items].sort(
    (a, b) =>
      rank(b) - rank(a) ||
      estimatedValue(b, modifiers, defs) - estimatedValue(a, modifiers, defs),
  );
}

/** The summed estimated value of the items, in whole dollars. */
export function totalValue(
  items: readonly ItemInstance[],
  modifiers: ValueModifiers = {},
  defs: readonly ItemDef[] = ITEMS,
): number {
  return items.reduce(
    (sum, item) => sum + estimatedValue(item, modifiers, defs),
    0,
  );
}

/**
 * Ends the run in the save: the bag's items go to the backroom, the day moves
 * on by one and the lifetime stats count the run. Changes `state` in place,
 * so call it inside gameStore.update().
 */
export function finishRun(
  state: GameState,
  items: readonly ItemInstance[],
): void {
  state.backroom.push(...items);
  state.day += 1;
  state.stats.runs += 1;
  state.stats.itemsFound += items.length;
}

/**
 * The summary's "ended early" line (C10): the time that was left on the clock
 * when the player ended the run, or null when the time ran out. No reward or
 * penalty for it yet; it's only shown.
 */
export function endedEarlyText(remainingMs: number): string | null {
  return remainingMs > 0
    ? `Ended early - ${formatTime(remainingMs)} left`
    : null;
}
