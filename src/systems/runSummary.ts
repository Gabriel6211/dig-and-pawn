/**
 * The end of a run (C7): what you found, what it's worth, and moving it into
 * the shop. Pure rules, no Phaser, so they're tested in runSummary.test.ts.
 */
import { t } from '../i18n';
import { ITEMS } from '../data/items';
import { RARITIES, type ItemDef, type ItemInstance } from '../types/items';
import { recordFinds } from './collection';
import { startNextEvent } from './dailyEvents';
import type { Rng } from './rng';
import { formatTime } from './run';
import type { GameState } from './state';
import { getModifiers } from './upgrades';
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
 * A find after the Cleaning Station (P3): `cleaning` condition points better,
 * at most 100 (mint). A broken item (condition 0) can't be cleaned back.
 * Returns a new item.
 */
export function cleanFind(item: ItemInstance, cleaning: number): ItemInstance {
  if (cleaning <= 0 || item.condition <= 0) return item;
  return { ...item, condition: Math.min(100, item.condition + cleaning) };
}

/**
 * Ends the run in the save: the bag's items are cleaned (Cleaning Station,
 * P3), go to the backroom and are written in the collections book; the day moves on by one, to
 * the calendar's next event (P8; `rng` plans a new day at its end), and the lifetime stats
 * count the run. Changes `state` in place, so call it inside
 * gameStore.update(). Returns the items as stored (cleaned).
 */
export function finishRun(
  state: GameState,
  items: readonly ItemInstance[],
  rng: Rng,
): ItemInstance[] {
  const { cleaning } = getModifiers(state);
  const stored = items.map((item) => cleanFind(item, cleaning));
  state.backroom.push(...stored);
  recordFinds(state.discovered, stored); // the collections book (P6)
  state.day += 1;
  startNextEvent(state, rng);
  state.stats.runs += 1;
  state.stats.itemsFound += items.length;
  return stored;
}

/**
 * The summary's "ended early" line (C10): the time that was left on the clock
 * when the player ended the run, or null when the time ran out. No reward or
 * penalty for it yet; it's only shown.
 */
export function endedEarlyText(remainingMs: number): string | null {
  return remainingMs > 0
    ? t('summary.endedEarly', { time: formatTime(remainingMs) })
    : null;
}
