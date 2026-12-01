/**
 * Shelves and the shop day (C8). Pure rules, no Phaser, so they're tested in
 * shop.test.ts. Every function that takes `state` changes it in place, so call
 * it inside gameStore.update().
 */
import { CUSTOMER_GAP_MS, MAX_PRICE } from '../data/balance';
import { ITEMS } from '../data/items';
import { RARITIES, type ItemDef, type ItemInstance } from '../types/items';
import { simulateCustomer, type CustomerType, type Reason } from './customers';
import { rollHaggle, wantsToHaggle, type Haggle } from './haggle';
import { recordReaction, startingPrice, type Reaction } from './pricing';
import type { Rng } from './rng';
import { sortByRarity } from './runSummary';
import type { GameState } from './state';

/** A price the shop accepts: a whole number of dollars from 1 to MAX_PRICE. */
export function clampPrice(price: number): number {
  return Math.min(MAX_PRICE, Math.max(1, Math.round(price)));
}

/**
 * Moves a backroom item to a shelf, priced by startingPrice(): your last price
 * for that kind of item, its value if it's common/uncommon, or 0 (no price)
 * for a rarer item you've never priced. Goes on shelf `slot` if given (E1:
 * click or drag onto a shelf), else on the first empty one. Returns the shelf
 * index, or null if the item isn't in the backroom or the shelf is taken
 * (every shelf, when no slot is given).
 */
export function placeOnShelf(
  state: GameState,
  uid: string,
  slot: number = state.displaySlots.indexOf(null),
  defs: readonly ItemDef[] = ITEMS,
): number | null {
  const index = state.backroom.findIndex((item) => item.uid === uid);
  if (index < 0 || state.displaySlots[slot] !== null) return null;
  const [item] = state.backroom.splice(index, 1);
  const price = startingPrice(item, state.priceBook[item.defId], defs);
  state.displaySlots[slot] = { item, price };
  return slot;
}

/**
 * Puts a backroom item on shelf `slot`, swapping out whatever was there: the
 * old item goes back to the backroom (E1, owner's request: drag onto a full
 * shelf to change what it shows). The new item is priced like placeOnShelf().
 * Returns the item swapped out (null if the shelf was empty), or undefined if
 * the item isn't in the backroom or there's no such shelf.
 */
export function swapOntoShelf(
  state: GameState,
  uid: string,
  slot: number,
  defs: readonly ItemDef[] = ITEMS,
): ItemInstance | null | undefined {
  const shelf = state.displaySlots[slot];
  const inBackroom = state.backroom.some((item) => item.uid === uid);
  if (shelf === undefined || !inBackroom) return undefined;
  if (shelf) removeFromShelf(state, slot);
  placeOnShelf(state, uid, slot, defs);
  return shelf?.item ?? null;
}

/** Puts a shelf's item back in the backroom. Returns false if the shelf was empty. */
export function removeFromShelf(state: GameState, slot: number): boolean {
  const shelf = state.displaySlots[slot];
  if (!shelf) return false;
  state.backroom.push(shelf.item);
  state.displaySlots[slot] = null;
  return true;
}

/**
 * Sets a shelf's asking price (made whole and kept between $1 and MAX_PRICE)
 * and remembers it as the starting price for that kind of item. Returns the
 * price set, or null if the shelf is empty.
 */
export function setShelfPrice(
  state: GameState,
  slot: number,
  price: number,
): number | null {
  const shelf = state.displaySlots[slot];
  if (!shelf) return null;
  shelf.price = clampPrice(price);
  const defId = shelf.item.defId;
  state.priceBook[defId] = {
    ...state.priceBook[defId],
    lastPrice: shelf.price,
  };
  return shelf.price;
}

/** Shelves a customer could buy from: holding an item with a price set. */
export function pricedSlots(state: GameState): number[] {
  return state.displaySlots.flatMap((shelf, i) =>
    shelf && shelf.price > 0 ? [i] : [],
  );
}

export interface Visit {
  item: ItemInstance;
  price: number;
  customer: CustomerType;
  reaction: Reaction;
  reason: Reason;
  buys: boolean;
  /** E4: the haggle this customer starts instead of buying, or null. */
  haggle: Haggle | null;
}

/**
 * A customer of type `customer` looks at one shelf: they react to its price
 * (written in the notebook) and maybe buy it (simulateCustomer), which takes
 * it off the shelf and adds the money. Returns null if the shelf has nothing
 * priced on it (sold or emptied since they picked it).
 *
 * With `canHaggle` (E4), a customer looking at a rare-or-better item that
 * isn't a steal may start a haggle instead (wantsToHaggle, rollHaggle): then
 * nothing is bought yet and `haggle` holds the open negotiation.
 */
export function customerVisit(
  state: GameState,
  slot: number,
  customer: CustomerType,
  rng: Rng,
  {
    canHaggle = false,
    defs = ITEMS,
  }: { canHaggle?: boolean; defs?: readonly ItemDef[] } = {},
): Visit | null {
  const shelf = state.displaySlots[slot];
  if (!shelf || shelf.price <= 0) return null;
  const { item, price } = shelf;
  const decision = simulateCustomer(item, price, customer, rng, defs);
  state.priceBook[item.defId] = recordReaction(
    state.priceBook[item.defId],
    decision.reaction,
    decision.ratio,
  );
  const visit: Visit = {
    item,
    price,
    customer,
    reaction: decision.reaction,
    reason: decision.reason,
    buys: false,
    haggle: null,
  };
  const rarity = defs.find((d) => d.id === item.defId)?.rarity;
  if (
    canHaggle &&
    rarity &&
    decision.reaction !== 'steal' &&
    wantsToHaggle(rarity, customer, rng)
  ) {
    visit.haggle = rollHaggle(item, price, customer, rng, defs);
    if (visit.haggle) return visit;
  }
  if (decision.buys) {
    const page = state.priceBook[item.defId];
    page.sold = (page.sold ?? 0) + 1;
    state.displaySlots[slot] = null;
    state.money += price;
    state.stats.totalEarned += price;
  }
  visit.buys = decision.buys;
  return visit;
}

/** The shop opens once per day (one run = one day). */
export function canOpenShop(state: GameState): boolean {
  return state.lastShopDay < state.day;
}

/** Marks today's shop day as used. Returns false if it was already used. */
export function openShop(state: GameState): boolean {
  if (!canOpenShop(state)) return false;
  state.lastShopDay = state.day;
  return true;
}

/**
 * When customers walk in during a shop day, in ms from the start: random gaps
 * of CUSTOMER_GAP_MS, the first after one gap, all before `durationMs`.
 */
export function customerArrivals(rng: Rng, durationMs: number): number[] {
  const [min, max] = CUSTOMER_GAP_MS;
  const times: number[] = [];
  let t = rng.int(min, max);
  while (t < durationMs) {
    times.push(t);
    t += rng.int(min, max);
  }
  return times;
}

/** How the player sorts storage (the backroom) on screen. */
export type StorageSort = 'newest' | 'rarity';

/**
 * Storage's order on screen. 'newest' (the default): newest finds first, so
 * the last run's items are top-left, rarest first within the same day.
 * 'rarity': rarest first, newest first within the same rarity. Returns a new
 * array.
 */
export function backroomOrder(
  items: readonly ItemInstance[],
  sort: StorageSort = 'newest',
  defs: readonly ItemDef[] = ITEMS,
): ItemInstance[] {
  if (sort === 'rarity') {
    const rank = (item: ItemInstance) => {
      const def = defs.find((d) => d.id === item.defId);
      if (!def)
        throw new Error(`backroomOrder: unknown item id "${item.defId}"`);
      return RARITIES.indexOf(def.rarity);
    };
    return [...items].sort(
      (a, b) => rank(b) - rank(a) || b.foundDay - a.foundDay,
    );
  }
  const byRarity = sortByRarity(items, {}, defs);
  return byRarity.sort((a, b) => b.foundDay - a.foundDay);
}
