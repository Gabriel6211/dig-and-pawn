/**
 * Tips (E7): a happy customer sometimes leaves a little extra on top of the
 * price. Pure, tested in tips.test.ts.
 *
 * Tips reward fair pricing: the cheaper the price compared with the item's
 * real value, the likelier a tip. Above TIP_MAX_RATIO (the top of "Fair
 * price.") nobody tips. Every number is in balance.ts.
 */
import {
  PRICE_REACTION_MAX,
  TIP_CHANCE_AT_FAIR,
  TIP_CHANCE_AT_STEAL,
  TIP_CHANCE_MULTIPLIER,
  TIP_MAX_RATIO,
  TIP_PERCENT,
  TIP_TYPE_MULTIPLIER,
} from '../data/balance';
import { ITEMS } from '../data/items';
import type { ItemDef, ItemInstance } from '../types/items';
import type { CustomerType } from './customers';
import type { Rng } from './rng';
import { customerValue } from './value';

/** Bonuses from upgrades. Leave a field out for "no bonus". */
export interface TipModifiers {
  /** Multiplies the chance of a tip (1 = unchanged): the Friendly shop perk (E9). */
  chanceMultiplier?: number;
  /**
   * The Velvet Displays bonus (P3, see customerValue): tips compare the price
   * with what the customer feels the item is worth, like their reaction.
   */
  priceTolerance?: number;
}

/**
 * The chance (0 to 1) that a customer of `type` tips on a sale at price ÷
 * value `ratio`: 0 above TIP_MAX_RATIO, then a straight line from
 * TIP_CHANCE_AT_FAIR up to TIP_CHANCE_AT_STEAL at a steal, times the type's
 * multiplier and any upgrade bonus, capped at 1.
 */
export function tipChance(
  ratio: number,
  type: CustomerType,
  modifiers: TipModifiers = {},
): number {
  if (ratio > TIP_MAX_RATIO) return 0;
  const steal = PRICE_REACTION_MAX.steal;
  // 0 at TIP_MAX_RATIO, 1 at a steal or cheaper.
  const cheapness = Math.min(
    1,
    (TIP_MAX_RATIO - ratio) / (TIP_MAX_RATIO - steal),
  );
  const base =
    TIP_CHANCE_AT_FAIR + (TIP_CHANCE_AT_STEAL - TIP_CHANCE_AT_FAIR) * cheapness;
  const multiplier =
    TIP_TYPE_MULTIPLIER[type] *
    TIP_CHANCE_MULTIPLIER *
    (modifiers.chanceMultiplier ?? 1);
  return Math.min(1, base * multiplier);
}

/**
 * Rolls a tip for a customer of `customerType` buying `item` at `price`
 * dollars: 0 for no tip, otherwise TIP_PERCENT of the price, rounded, at
 * least $1. Uses one rng roll, or two when they tip.
 */
export function rollTip(
  item: ItemInstance,
  price: number,
  customerType: CustomerType,
  modifiers: TipModifiers,
  rng: Rng,
  defs: readonly ItemDef[] = ITEMS,
): number {
  const ratio = price / customerValue(item, modifiers.priceTolerance, defs);
  if (rng.float() >= tipChance(ratio, customerType, modifiers)) return 0;
  const share =
    TIP_PERCENT.min + (TIP_PERCENT.max - TIP_PERCENT.min) * rng.float();
  return Math.max(1, Math.round(price * share));
}
