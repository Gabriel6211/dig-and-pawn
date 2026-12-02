import {
  CONDITION_CURVE_EXPONENT,
  CONDITION_LABEL_MIN,
  MIN_ITEM_VALUE,
  RARITY_MULTIPLIER,
  SCRAP_VALUE_FACTOR,
  type ConditionLabel,
} from '../data/balance';
import { ITEMS } from '../data/items';
import type { ItemDef, ItemInstance } from '../types/items';

/**
 * Player bonuses that change what items are worth. getModifiers(state) (C9)
 * returns this field too, so its result can be passed straight in. No upgrade
 * changes sell prices yet (P3), so callers still pass {}.
 */
export interface ValueModifiers {
  /** Multiplies every item's value (shop upgrades). 1 = no bonus. */
  sellPriceMultiplier?: number;
}

/** Keeps a condition inside 0–100, so bad input can't make negative or extra value. */
function clampCondition(condition: number): number {
  return Math.min(100, Math.max(0, condition));
}

/** The label the player sees for a condition: Mint, Good, Worn, Damaged or Broken. */
export function conditionLabel(condition: number): ConditionLabel {
  const c = clampCondition(condition);
  if (c >= CONDITION_LABEL_MIN.Mint) return 'Mint';
  if (c >= CONDITION_LABEL_MIN.Good) return 'Good';
  if (c >= CONDITION_LABEL_MIN.Worn) return 'Worn';
  if (c >= CONDITION_LABEL_MIN.Damaged) return 'Damaged';
  return 'Broken';
}

/**
 * How much of its mint value an item keeps at this condition, from SCRAP_VALUE_FACTOR
 * (broken) to 1 (condition 100). Never goes down as condition goes up.
 */
export function conditionCurve(condition: number): number {
  const c = clampCondition(condition);
  return Math.max(SCRAP_VALUE_FACTOR, (c / 100) ** CONDITION_CURVE_EXPONENT);
}

/**
 * What a found item is worth, in whole dollars:
 * baseValue × RARITY_MULTIPLIER[rarity] × conditionCurve(condition) × sellPriceMultiplier.
 * The one place value is calculated: shop pricing, haggling and balancing all use it.
 * `items` is only there so tests can pass their own item list.
 */
export function estimatedValue(
  item: ItemInstance,
  modifiers: ValueModifiers = {},
  items: readonly ItemDef[] = ITEMS,
): number {
  const def = items.find((d) => d.id === item.defId);
  if (!def) throw new Error(`estimatedValue: unknown item id "${item.defId}"`);

  const value =
    def.baseValue *
    RARITY_MULTIPLIER[def.rarity] *
    conditionCurve(item.condition) *
    (modifiers.sellPriceMultiplier ?? 1);
  return Math.max(MIN_ITEM_VALUE, Math.round(value));
}

/**
 * What customers feel an item is worth (P3): its value, raised by the Velvet
 * Displays upgrade (`tolerance`, the priceTolerance modifier: 0.05 = 5% more).
 * Reactions, buy chances, tips and the price notebook all compare a price
 * with this, so with the upgrade every reaction moves up together: a price
 * that was "Hmm, pricey..." can become "Fair price.". The notebook stores
 * fractions of it, so pages learned before the upgrade move up in dollars
 * too and never contradict new reactions. Not rounded: it's only divided by.
 */
export function customerValue(
  item: ItemInstance,
  tolerance = 0,
  items: readonly ItemDef[] = ITEMS,
): number {
  return estimatedValue(item, {}, items) * (1 + tolerance);
}
