/**
 * The collections book (P6): which items were ever found, and sets. Pure
 * rules, no Phaser, tested in collection.test.ts. Set rewards reach the game
 * through getModifiers().
 *
 * Finding an item is enough: it counts for its set for good, even if it's
 * sold straight away (the owner's choice over a "keep it" button).
 */
import { COLLECTION_SETS } from '../data/collections';
import { ITEMS } from '../data/items';
import type { CollectionSetDef, ShopDecor } from '../types/collections';
import { type ItemDef, type ItemInstance, RARITIES } from '../types/items';
import type { Modifier } from '../types/upgrades';
import type { GameState } from './state';

/** Writes found items in the book, keeping the best condition of each kind. */
export function recordFinds(
  discovered: GameState['discovered'],
  items: readonly ItemInstance[],
): void {
  for (const { defId, condition } of items) {
    discovered[defId] = Math.max(discovered[defId] ?? 0, condition);
  }
}

/**
 * What an older save (before P6) must have found: everything it still owns,
 * plus every kind in its price notebook, whose condition nobody wrote down.
 */
export function discoveredFrom(
  save: Pick<GameState, 'backroom' | 'displaySlots' | 'priceBook'>,
): GameState['discovered'] {
  const discovered: GameState['discovered'] = {};
  for (const defId of Object.keys(save.priceBook)) discovered[defId] = null;
  recordFinds(discovered, [
    ...save.backroom,
    ...save.displaySlots.flatMap((shelf) => (shelf ? [shelf.item] : [])),
  ]);
  return discovered;
}

export function isDiscovered(
  state: Readonly<GameState>,
  defId: string,
): boolean {
  return Object.hasOwn(state.discovered, defId);
}

/** How many items the shop's Glass Cabinet (Lost Jewellery's reward) shows. */
export const CABINET_ITEMS = 6;

/**
 * The best kinds of item ever found, best first, for the Glass Cabinet: by
 * rarity, then base value. Junk never counts. Comes from `discovered`, so a
 * sold find stays.
 */
export function bestFinds(
  state: Readonly<GameState>,
  count = CABINET_ITEMS,
  defs: readonly ItemDef[] = ITEMS,
): ItemDef[] {
  const rank = (def: ItemDef) => RARITIES.indexOf(def.rarity);
  return defs
    .filter((def) => !def.junk && isDiscovered(state, def.id))
    .sort((a, b) => rank(b) - rank(a) || b.baseValue - a.baseValue)
    .slice(0, count);
}

/** The items a location's page shows: everything that can be found there. */
export function bookItems(
  locationId: string,
  defs: readonly ItemDef[] = ITEMS,
): ItemDef[] {
  return defs.filter((def) => def.locationIds.includes(locationId));
}

/** A set's items, in items.ts order. */
export function setItems(
  setId: string,
  defs: readonly ItemDef[] = ITEMS,
): ItemDef[] {
  return defs.filter((def) => def.setId === setId);
}

/** Whether each of the set's items was found at least once. */
export function isSetComplete(
  state: Readonly<GameState>,
  setId: string,
  defs: readonly ItemDef[] = ITEMS,
): boolean {
  const items = setItems(setId, defs);
  return items.length > 0 && items.every((d) => isDiscovered(state, d.id));
}

export function completedSets(
  state: Readonly<GameState>,
  sets: readonly CollectionSetDef[] = COLLECTION_SETS,
  defs: readonly ItemDef[] = ITEMS,
): CollectionSetDef[] {
  return sets.filter((set) => isSetComplete(state, set.id, defs));
}

/** The effects of every completed set, for getModifiers(). */
export function completedSetEffects(state: Readonly<GameState>): Modifier[] {
  return completedSets(state).flatMap((set) => set.effects);
}

/** Whether a completed set put this furniture in the shop (P10). */
export function hasShopDecor(
  state: Readonly<GameState>,
  decor: ShopDecor,
): boolean {
  return completedSets(state).some((set) => set.shopDecor === decor);
}

/** The sets that are complete now and weren't in `before`, e.g. after a run. */
export function newlyCompletedSets(
  before: readonly CollectionSetDef[],
  state: Readonly<GameState>,
): CollectionSetDef[] {
  return completedSets(state).filter((set) => !before.includes(set));
}
