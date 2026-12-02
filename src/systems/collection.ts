/**
 * The collections book (P6): which items were ever found, the personal
 * collection, and sets. Pure rules, no Phaser, tested in collection.test.ts.
 * Functions that change `state` do it in place (call them inside
 * gameStore.update). Set rewards reach the game through getModifiers().
 *
 * Keeping is permanent: a kept item can be replaced by one in better
 * condition, but never taken out, so a finished set can't be undone.
 */
import { COLLECTION_SETS } from '../data/collections';
import { ITEMS } from '../data/items';
import type { CollectionSetDef } from '../types/collections';
import type { ItemDef, ItemInstance } from '../types/items';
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

/** Whether one of each of the set's items is in the collection. */
export function isSetComplete(
  state: Readonly<GameState>,
  setId: string,
  defs: readonly ItemDef[] = ITEMS,
): boolean {
  const items = setItems(setId, defs);
  return items.length > 0 && items.every((d) => d.id in state.collection);
}

/** The effects of every completed set, for getModifiers(). */
export function completedSetEffects(
  state: Readonly<GameState>,
  sets: readonly CollectionSetDef[] = COLLECTION_SETS,
  defs: readonly ItemDef[] = ITEMS,
): Modifier[] {
  return sets
    .filter((set) => isSetComplete(state, set.id, defs))
    .flatMap((set) => set.effects);
}

/**
 * The stored item the book would add to the collection: the best copy in
 * storage, if there's none kept yet or it beats the kept one. Items on
 * shelves are for sale and don't count. Null when there's nothing to add.
 */
export function keepCandidate(
  state: Readonly<GameState>,
  defId: string,
): ItemInstance | null {
  let best: ItemInstance | null = null;
  for (const item of state.backroom) {
    if (item.defId !== defId) continue;
    if (!best || item.condition > best.condition) best = item;
  }
  const kept = state.collection[defId];
  return best && (!kept || best.condition > kept.condition) ? best : null;
}

/**
 * Moves keepCandidate() from storage into the collection. An item it
 * replaces goes back to storage. Returns the set this completed, if any;
 * `kept` is false when there was nothing to add.
 */
export function keepItem(
  state: GameState,
  defId: string,
  defs: readonly ItemDef[] = ITEMS,
): { kept: boolean; completedSetId: string | null } {
  const item = keepCandidate(state, defId);
  if (!item) return { kept: false, completedSetId: null };
  const replaced = state.collection[defId];
  state.backroom = state.backroom.filter((other) => other !== item);
  if (replaced) state.backroom.push(replaced);
  state.collection[defId] = item;
  recordFinds(state.discovered, [item]);
  const setId = defs.find((d) => d.id === defId)?.setId;
  const completed =
    !replaced && setId !== undefined && isSetComplete(state, setId, defs);
  return { kept: true, completedSetId: completed ? setId : null };
}

/** How many kinds in storage are still missing from a set ("Book (2)"). */
export function missingSetItemsInStorage(
  state: Readonly<GameState>,
  defs: readonly ItemDef[] = ITEMS,
): number {
  return defs.filter(
    (def) =>
      def.setId !== undefined &&
      !(def.id in state.collection) &&
      keepCandidate(state, def.id) !== null,
  ).length;
}
