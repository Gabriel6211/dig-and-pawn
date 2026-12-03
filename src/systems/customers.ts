/**
 * Customers (E2): who walks into the shop and whether they buy. Pure rules,
 * no Phaser, so they're tested in customers.test.ts.
 *
 * Every customer sees the item's real value and reacts the same way to the
 * same price (reactionFor in pricing.ts), so the price notebook stays exact.
 * What differs is the chance to buy: an S-shaped (logistic) curve of
 * price ÷ value whose midpoint depends on the customer type and the item's
 * rarity. Steals always sell and "way too pricey" never does.
 */
import {
  BUY_CURVE_STEEPNESS,
  CUSTOMER_TYPES,
  PRICE_REACTION_MAX,
} from '../data/balance';
import { ITEMS } from '../data/items';
import type { ItemDef, ItemInstance, Rarity } from '../types/items';
import { reactionFor, REACTION_TEXT, type Reaction } from './pricing';
import type { Rng } from './rng';
import { customerValue } from './value';

export type CustomerType = keyof typeof CUSTOMER_TYPES;

export const CUSTOMER_TYPE_IDS = Object.keys(CUSTOMER_TYPES) as CustomerType[];

/** Names for the end-of-day report, singular and plural. */
export const CUSTOMER_TYPE_NAMES: Record<
  CustomerType,
  { one: string; many: string }
> = {
  tourist: { one: 'tourist', many: 'tourists' },
  collector: { one: 'collector', many: 'collectors' },
  bargainHunter: { one: 'bargain hunter', many: 'bargain hunters' },
};

/**
 * Why a customer bought or passed:
 * - `steal`: priced at or under a steal, so they always buy.
 * - `wantsIt`: the price roll went their way.
 * - `tooPricey`: way too pricey, so they never buy.
 * - `notMyThing`: they passed on a kind of item their type isn't into.
 * - `tooMuch`: they passed because of the price.
 */
export type Reason =
  'steal' | 'wantsIt' | 'tooPricey' | 'notMyThing' | 'tooMuch';

export interface Decision {
  buys: boolean;
  reason: Reason;
  /** The reaction (same for every customer), written in the price notebook. */
  reaction: Reaction;
  /** price ÷ the item's real value. */
  ratio: number;
  /** The chance they had to buy, 0 to 1. */
  chance: number;
}

/** Bonuses that change who walks in (P3). Leave a field out for none. */
export interface VisitorModifiers {
  /** Multiplies the collectors' weight (Glass Cabinet; 2 = twice as likely). */
  collectorWeight?: number;
  /** Multiplies the tourists' weight (a festival day, P8). */
  touristWeight?: number;
}

/**
 * Picks who walks in next, by CUSTOMER_TYPES weights; the Glass Cabinet (P3)
 * multiplies the collectors' weight, a festival (P8) the tourists'.
 */
export function pickCustomerType(
  rng: Rng,
  modifiers: VisitorModifiers = {},
): CustomerType {
  return rng.weighted(
    CUSTOMER_TYPE_IDS.map((value) => ({
      value,
      weight: customerShare(value, modifiers),
    })),
  );
}

/**
 * The share (0 to 1) of customers who are of `type`, e.g. collectors are 0.2
 * without upgrades and 1/3 with one Glass Cabinet.
 */
export function customerShare(
  type: CustomerType,
  modifiers: VisitorModifiers = {},
): number {
  const weight = (t: CustomerType) =>
    CUSTOMER_TYPES[t].weight *
    (t === 'collector' ? (modifiers.collectorWeight ?? 1) : 1) *
    (t === 'tourist' ? (modifiers.touristWeight ?? 1) : 1);
  const total = CUSTOMER_TYPE_IDS.reduce((sum, t) => sum + weight(t), 0);
  return weight(type) / total;
}

/**
 * The chance a customer of `type` buys an item of `rarity` at price ÷ value
 * `ratio`: 1 for a steal, 0 when way too pricey, the logistic curve between.
 */
export function buyChance(
  ratio: number,
  type: CustomerType,
  rarity: Rarity,
): number {
  if (ratio <= PRICE_REACTION_MAX.steal) return 1;
  if (ratio > PRICE_REACTION_MAX.pricey) return 0;
  const midpoint = CUSTOMER_TYPES[type].midpoint[rarity];
  return 1 / (1 + Math.exp(BUY_CURVE_STEEPNESS * (ratio - midpoint)));
}

/**
 * One customer of `type` looks at `item` priced at `price` dollars and
 * decides: buy or pass, and why. Uses one rng roll. `tolerance` is the
 * Velvet Displays bonus (P3, see customerValue).
 */
export function simulateCustomer(
  item: ItemInstance,
  price: number,
  type: CustomerType,
  rng: Rng,
  tolerance = 0,
  defs: readonly ItemDef[] = ITEMS,
): Decision {
  const def = defs.find((d) => d.id === item.defId);
  if (!def) {
    throw new Error(`simulateCustomer: unknown item id "${item.defId}"`);
  }
  const ratio = price / customerValue(item, tolerance, defs);
  const reaction = reactionFor(ratio);
  const chance = buyChance(ratio, type, def.rarity);
  const buys = rng.float() < chance;
  const notInto: readonly Rarity[] = CUSTOMER_TYPES[type].notInto;
  let reason: Reason;
  if (reaction === 'steal') reason = 'steal';
  else if (reaction === 'tooPricey') reason = 'tooPricey';
  else if (buys) reason = 'wantsIt';
  else reason = notInto.includes(def.rarity) ? 'notMyThing' : 'tooMuch';
  return { buys, reason, reaction, ratio, chance };
}

/** What the customer says in their speech bubble. */
export function decisionLine(reaction: Reaction, reason: Reason): string {
  switch (reason) {
    case 'wantsIt':
      return reaction === 'pricey'
        ? "Pricey, but I'll take it."
        : REACTION_TEXT[reaction];
    case 'notMyThing':
      return reaction === 'fair'
        ? 'Fair. Not my thing.'
        : 'Pricey. Not for me.';
    case 'tooMuch':
      return reaction === 'fair' ? 'Fair. Not today.' : REACTION_TEXT[reaction];
    default:
      return REACTION_TEXT[reaction];
  }
}
