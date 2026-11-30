/**
 * Quick sell (C8): the dealer buys any backroom item on the spot for a low
 * cut of its value, for when you'd rather not wait for customers. Pure rules,
 * no Phaser, so they're tested in dealer.test.ts.
 */
import {
  DEALER_CUT_MAX,
  DEALER_CUT_MIN,
  MIN_ITEM_VALUE,
} from '../data/balance';
import { ITEMS } from '../data/items';
import type { ItemDef, ItemInstance } from '../types/items';
import type { GameState } from './state';
import { estimatedValue, type ValueModifiers } from './value';

/**
 * A number from 0 to 1 that always comes out the same for the same text
 * (FNV-1a hash). Used so each item keeps one dealer cut, even after a reload.
 */
function stableFraction(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 4294967296;
}

/** This item's dealer cut: a fixed fraction between DEALER_CUT_MIN and DEALER_CUT_MAX. */
export function dealerCut(item: ItemInstance): number {
  return (
    DEALER_CUT_MIN +
    stableFraction(item.uid) * (DEALER_CUT_MAX - DEALER_CUT_MIN)
  );
}

/**
 * What the dealer pays for an item: its dealer cut of the real value,
 * rounded to whole dollars, never below MIN_ITEM_VALUE.
 */
export function dealerPrice(
  item: ItemInstance,
  modifiers: ValueModifiers = {},
  defs: readonly ItemDef[] = ITEMS,
): number {
  const value = estimatedValue(item, modifiers, defs);
  return Math.max(MIN_ITEM_VALUE, Math.round(value * dealerCut(item)));
}

/** True for trash like bottle caps (items flagged `junk` in the data). */
export function isJunk(
  item: ItemInstance,
  defs: readonly ItemDef[] = ITEMS,
): boolean {
  const def = defs.find((d) => d.id === item.defId);
  if (!def) throw new Error(`isJunk: unknown item id "${item.defId}"`);
  return def.junk === true;
}

/**
 * Sells one backroom item to the dealer: removes it, adds the money and
 * counts it in stats.totalEarned. Returns the dollars earned, or null if no
 * backroom item has that uid. Changes `state` in place, so call it inside
 * gameStore.update().
 */
export function sellToDealer(
  state: GameState,
  uid: string,
  modifiers: ValueModifiers = {},
  defs: readonly ItemDef[] = ITEMS,
): number | null {
  const index = state.backroom.findIndex((item) => item.uid === uid);
  if (index < 0) return null;
  const [item] = state.backroom.splice(index, 1);
  const price = dealerPrice(item, modifiers, defs);
  state.money += price;
  state.stats.totalEarned += price;
  return price;
}

/** What selling every junk item in the backroom would give: how many and for how much. */
export function junkSale(
  backroom: readonly ItemInstance[],
  modifiers: ValueModifiers = {},
  defs: readonly ItemDef[] = ITEMS,
): { count: number; earned: number } {
  const junk = backroom.filter((item) => isJunk(item, defs));
  return {
    count: junk.length,
    earned: junk.reduce(
      (sum, item) => sum + dealerPrice(item, modifiers, defs),
      0,
    ),
  };
}

/**
 * Sells every junk item in the backroom to the dealer, leaving everything
 * else. Returns how many were sold and the dollars earned (0 and 0 if there
 * was no junk). Changes `state` in place.
 */
export function sellAllJunk(
  state: GameState,
  modifiers: ValueModifiers = {},
  defs: readonly ItemDef[] = ITEMS,
): { count: number; earned: number } {
  const sale = junkSale(state.backroom, modifiers, defs);
  state.backroom = state.backroom.filter((item) => !isJunk(item, defs));
  state.money += sale.earned;
  state.stats.totalEarned += sale.earned;
  return sale;
}
