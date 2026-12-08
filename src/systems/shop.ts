/**
 * Shelves and the shop day (C8). Pure rules, no Phaser, so they're tested in
 * shop.test.ts. Every function that takes `state` changes it in place, so call
 * it inside gameStore.update().
 */
import { CUSTOMER_GAP_MS, MAX_PRICE, SHOP_DAY_MS } from '../data/balance';
import { ITEMS } from '../data/items';
import { t } from '../i18n';
import { RARITIES, type ItemDef, type ItemInstance } from '../types/items';
import { simulateCustomer, type CustomerType, type Reason } from './customers';
import {
  priceGuide,
  recordReaction,
  startingPrice,
  type Reaction,
} from './pricing';
import type { Rng } from './rng';
import { sortByRarity } from './runSummary';
import type { DisplayedItem, GameState } from './state';
import { recordGoalProgress, type GoalProgress } from './shopGoals';
import { rollTip } from './tips';
import { getModifiers } from './upgrades';

/** A price the shop accepts: a whole number of dollars from 1 to MAX_PRICE. */
export function clampPrice(price: number): number {
  return Math.min(MAX_PRICE, Math.max(1, Math.round(price)));
}

/**
 * Moves a backroom item to a shelf, priced by startingPrice(): your last price
 * for that kind of item, its value if you know it (Price Guide 3 or an
 * expert, E11), or 0 (no price) for an item you've never priced. Goes on shelf `slot` if given (E1:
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
  const price = startingPrice(
    item,
    state.priceBook[item.defId],
    priceGuide(state),
    defs,
  );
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
 * Moves shelf `from`'s item onto shelf `to` (E1): onto an empty shelf it just
 * moves, onto a full one the two shelves swap. Each item keeps its price and
 * its look and pass counters. Returns false, changing nothing, if `from` is
 * empty, either shelf doesn't exist, or they are the same shelf.
 */
export function moveShelfItem(
  state: GameState,
  from: number,
  to: number,
): boolean {
  const slots = state.displaySlots;
  if (from === to || !slots[from] || slots[to] === undefined) return false;
  [slots[from], slots[to]] = [slots[to], slots[from]];
  return true;
}

/**
 * Sets a shelf's asking price (made whole and kept between $1 and MAX_PRICE)
 * and remembers it as the starting price for that kind of item. A new price
 * starts the shelf's look and pass counters again (E3). Returns the price
 * set, or null if the shelf is empty.
 */
export function setShelfPrice(
  state: GameState,
  slot: number,
  price: number,
): number | null {
  const shelf = state.displaySlots[slot];
  if (!shelf) return null;
  const newPrice = clampPrice(price);
  if (newPrice !== shelf.price) {
    delete shelf.looks;
    delete shelf.passes;
  }
  shelf.price = newPrice;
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
  /** Dollars the customer added on top of the price (E7). 0 = no tip, or no sale. */
  tip: number;
  /** How the sale moved today's shop goal (E9), or null if it didn't. */
  goal: GoalProgress | null;
}

/**
 * A customer of type `customer` looks at one shelf: they react to its price
 * (written in the notebook), are counted as a look (and a pass if they don't
 * buy, E3), and maybe buy it (simulateCustomer), which takes it off the shelf
 * and adds the money, plus a tip if they leave one (E7, rollTip). A sale
 * counts towards today's shop goal (E9). Returns null if the shelf has
 * nothing priced on it (sold or emptied since they picked it).
 */
export function customerVisit(
  state: GameState,
  slot: number,
  customer: CustomerType,
  rng: Rng,
  defs: readonly ItemDef[] = ITEMS,
): Visit | null {
  const shelf = state.displaySlots[slot];
  if (!shelf || shelf.price <= 0) return null;
  const { item, price } = shelf;
  const { priceTolerance, tipChance } = getModifiers(state);
  const decision = simulateCustomer(
    item,
    price,
    customer,
    rng,
    priceTolerance,
    defs,
  );
  state.priceBook[item.defId] = recordReaction(
    state.priceBook[item.defId],
    decision.reaction,
    decision.ratio,
  );
  shelf.looks = (shelf.looks ?? 0) + 1;
  if (!decision.buys) shelf.passes = (shelf.passes ?? 0) + 1;
  let tip = 0;
  if (decision.buys) {
    const page = state.priceBook[item.defId];
    page.sold = (page.sold ?? 0) + 1;
    page.lastSold = price;
    state.displaySlots[slot] = null;
    tip = rollTip(
      item,
      price,
      customer,
      { priceTolerance, chanceMultiplier: tipChance },
      rng,
      defs,
    );
    state.money += price + tip;
    state.stats.totalEarned += price + tip;
    state.stats.totalTips += tip;
  }
  const visit = {
    item,
    price,
    customer,
    reaction: decision.reaction,
    reason: decision.reason,
    buys: decision.buys,
    tip,
    goal: null,
  };
  return { ...visit, goal: recordGoalProgress(state, visit) };
}

/**
 * The look and pass counters shown when hovering a shelf (E3), e.g.
 * "4 looks, 3 passed" or "No looks yet at $90". Null for an empty shelf.
 */
export function shelfCountersLine(
  shelf: DisplayedItem | null | undefined,
): string | null {
  if (!shelf) return null;
  if (shelf.price <= 0) return t('shelf.noPrice');
  const looks = shelf.looks ?? 0;
  if (looks === 0) return t('shelf.noLooks', { price: shelf.price });
  const passes = shelf.passes ?? 0;
  return t('shelf.counters', { count: looks, passes });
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

/** About how many customers come in a full shop day without upgrades (~13). */
export const USUAL_CUSTOMERS_PER_DAY =
  SHOP_DAY_MS / ((CUSTOMER_GAP_MS[0] + CUSTOMER_GAP_MS[1]) / 2);

/**
 * When customers walk in during a shop day, in ms from the start: random gaps
 * of CUSTOMER_GAP_MS, the first after one gap, all before `durationMs`.
 * `extraPerDay` (Bright Lights, P3: the customersPerDay modifier) shrinks
 * every gap so about that many more customers come in a full day.
 */
export function customerArrivals(
  rng: Rng,
  durationMs: number,
  extraPerDay = 0,
): number[] {
  const [min, max] = CUSTOMER_GAP_MS;
  const scale =
    USUAL_CUSTOMERS_PER_DAY / (USUAL_CUSTOMERS_PER_DAY + extraPerDay);
  const gap = () => Math.round(rng.int(min, max) * scale);
  const times: number[] = [];
  let t = gap();
  while (t < durationMs) {
    times.push(t);
    t += gap();
  }
  return times;
}

/** How the player sorts storage (the backroom) on screen. */
export type StorageSort = 'newest' | 'rarity';

export function isStorageSort(value: unknown): value is StorageSort {
  return value === 'newest' || value === 'rarity';
}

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
  const byRarity = sortByRarity(items, defs);
  return byRarity.sort((a, b) => b.foundDay - a.foundDay);
}
