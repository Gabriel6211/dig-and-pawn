/**
 * The bag you carry during a run (C6): a limited number of slots for the
 * items you dig up. Pure rules, no Phaser, so they're tested in bag.test.ts.
 *
 * Every function returns a NEW bag and leaves the old one untouched. That
 * makes the rules easy to test and means a scene can't half-change a bag.
 */
import type { ItemDef, ItemInstance } from '../types/items';
import type { GameState } from './state';
import { getModifiers } from './upgrades';

export interface Bag {
  /** How many items fit (bagSize(state), so Gear upgrades raise it). */
  readonly size: number;
  /** In the order they were found. Never longer than `size`. */
  readonly items: readonly ItemInstance[];
}

/** How many slots this player's bag has: GameState.bagSize plus Bigger Bag upgrades (C9). */
export function bagSize(state: Readonly<GameState>): number {
  return state.bagSize + getModifiers(state).bagSlots;
}

/** An empty bag with `size` slots. */
export function createBag(size: number): Bag {
  return { size: Math.max(0, Math.floor(size)), items: [] };
}

export function isFull(bag: Bag): boolean {
  return bag.items.length >= bag.size;
}

/**
 * True when `after` is full but `before` wasn't: the find that took the last
 * slot. The run offers to head back then (C10); swaps keep a full bag full,
 * so the offer comes once.
 */
export function becameFull(before: Bag, after: Bag): boolean {
  return !isFull(before) && isFull(after);
}

/** Puts an item in the bag, or returns null when there's no free slot. */
export function addItem(bag: Bag, item: ItemInstance): Bag | null {
  if (isFull(bag)) return null;
  return { ...bag, items: [...bag.items, item] };
}

/** Takes the item with this uid out of the bag. Unknown uid: bag unchanged. */
export function dropItem(bag: Bag, uid: string): Bag {
  return { ...bag, items: bag.items.filter((item) => item.uid !== uid) };
}

/**
 * Drops the item with uid `dropUid` and puts `item` in its slot, so the bag
 * keeps its order. Returns null when no item has that uid.
 */
export function replaceItem(
  bag: Bag,
  dropUid: string,
  item: ItemInstance,
): Bag | null {
  const index = bag.items.findIndex((it) => it.uid === dropUid);
  if (index < 0) return null;
  const items = [...bag.items];
  items[index] = item;
  return { ...bag, items };
}

/**
 * Turns a dug-up item into the ItemInstance the bag (and later the save)
 * keeps. `uid` must be unique per find.
 */
export function createItemInstance(
  def: ItemDef,
  condition: number,
  locationId: string,
  day: number,
  uid: string,
): ItemInstance {
  return { uid, defId: def.id, condition, foundAt: locationId, foundDay: day };
}
