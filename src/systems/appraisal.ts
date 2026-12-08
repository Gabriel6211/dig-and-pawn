/**
 * Appraisal (E5): what the player can tell about an item's value. Pure rules,
 * no Phaser, so they're tested in appraisal.test.ts.
 *
 * Every item shows "Value ???" until the player buys its rarity's Price Guide
 * (E11): level 1 shows a rough range like "$40-$88", level 2 a close one and
 * level 3 the exact value. The range always contains the
 * real value, but not in the middle: each item keeps one fixed spot inside it
 * (picked from its uid), so the midpoint doesn't give the value away. The
 * range narrows around that spot with the guide's level and with every sale
 * of that kind of item, so a narrower range always sits inside the wider one.
 * A paid expert appraisal reveals one item's exact value, once the player
 * owns the Call an Expert skill (off Appraisal 1).
 */
import { t } from '../i18n';
import {
  APPRAISAL_MAX_SALES,
  APPRAISAL_MIN_WIDTH,
  APPRAISAL_SALE_NARROWING,
  EXPERT_APPRAISAL_FEE,
  MIN_ITEM_VALUE,
  PRICE_GUIDE_WIDTH,
} from '../data/balance';
import { ITEMS } from '../data/items';
import type { ItemDef, ItemInstance } from '../types/items';
import {
  guideLevel,
  isValueKnown,
  NO_GUIDE,
  priceGuide,
  type PriceGuide,
} from './pricing';
import { stableFraction } from './rng';
import type { GameState } from './state';
import { getModifiers } from './upgrades';
import { estimatedValue } from './value';

/** What the player knows about an item's value: exact, a range, or nothing yet. */
export type Estimate =
  | { kind: 'exact'; value: number }
  | { kind: 'range'; low: number; high: number }
  | { kind: 'unknown' };

/**
 * How wide the range is, as a fraction of the real value: PRICE_GUIDE_WIDTH
 * for the guide level (1 rough, 2 close), 10% narrower per sale (up to
 * APPRAISAL_MAX_SALES), never below APPRAISAL_MIN_WIDTH.
 */
export function rangeWidth(guide: 1 | 2, sold: number): number {
  const sales = Math.min(Math.max(0, sold), APPRAISAL_MAX_SALES);
  const width =
    PRICE_GUIDE_WIDTH[guide - 1] * (1 - APPRAISAL_SALE_NARROWING) ** sales;
  return Math.max(APPRAISAL_MIN_WIDTH, width);
}

/**
 * Where the real value sits inside this item's range: 0 = at the bottom, 1 =
 * at the top. Fixed per item. The ':appraisal' suffix keeps it unrelated to
 * the dealer cut, which uses the same uid.
 */
export function rangeSpot(item: ItemInstance): number {
  return stableFraction(`${item.uid}:appraisal`);
}

/**
 * The value range for an item, in whole dollars. It always contains the real
 * value: the bottom is rounded down and the top up.
 */
export function valueRange(
  item: ItemInstance,
  guide: 1 | 2,
  sold: number,
  defs: readonly ItemDef[] = ITEMS,
): { low: number; high: number } {
  const value = estimatedValue(item, defs);
  const width = rangeWidth(guide, sold);
  const spot = rangeSpot(item);
  return {
    low: Math.max(MIN_ITEM_VALUE, Math.floor(value * (1 - width * spot))),
    high: Math.ceil(value * (1 + width * (1 - spot))),
  };
}

/** What the player knows about this item's value right now. */
export function estimateFor(
  state: Readonly<GameState>,
  item: ItemInstance,
  defs: readonly ItemDef[] = ITEMS,
): Estimate {
  const guide = priceGuide(state);
  if (isValueKnown(item, guide, defs)) {
    return { kind: 'exact', value: estimatedValue(item, defs) };
  }
  // Price Guide level 1 shows a rough range, level 2 a close one (E11).
  const level = guideLevel(item, guide, defs);
  if (level < 1) return { kind: 'unknown' };
  const sold = state.priceBook[item.defId]?.sold ?? 0;
  return {
    kind: 'range',
    ...valueRange(item, level >= 2 ? 2 : 1, sold, defs),
  };
}

/** The estimate as text: "Value ???", "Est. $40-$95" or "Value $140". */
export function estimateText(estimate: Estimate): string {
  if (estimate.kind === 'unknown') return t('estimate.unknown');
  if (estimate.kind === 'range') {
    return t('estimate.range', { low: estimate.low, high: estimate.high });
  }
  return t('estimate.exact', { value: estimate.value });
}

/**
 * The player's best guess at the value: the exact value, the range's middle,
 * or null when they know nothing yet.
 */
export function estimateGuess(estimate: Estimate): number | null {
  if (estimate.kind === 'unknown') return null;
  return estimate.kind === 'exact'
    ? estimate.value
    : Math.round((estimate.low + estimate.high) / 2);
}

/** What an expert charges to appraise this item, or null if it can't be appraised. */
export function expertFee(
  item: ItemInstance,
  guide: PriceGuide = NO_GUIDE,
  defs: readonly ItemDef[] = ITEMS,
): number | null {
  if (isValueKnown(item, guide, defs)) return null;
  const def = defs.find((d) => d.id === item.defId);
  if (!def) throw new Error(`expertFee: unknown item id "${item.defId}"`);
  return EXPERT_APPRAISAL_FEE[def.rarity];
}

/** True once the player owns Call an Expert, so the shop offers expert appraisals. */
export function canCallExpert(state: Readonly<GameState>): boolean {
  return getModifiers(state).expertAppraisal > 0;
}

/** Why an item can't be appraised, or null when it can. */
export type AppraiseProblem =
  'locked' | 'not-found' | 'known' | 'not-enough-money';

/**
 * Pays an expert to appraise a backroom item: takes the fee and marks the item
 * appraised, so its exact value shows from now on. Changes `state` in place
 * (call it inside gameStore.update). Returns the problem instead when it can't.
 */
export function expertAppraise(
  state: GameState,
  uid: string,
  defs: readonly ItemDef[] = ITEMS,
): AppraiseProblem | null {
  if (!canCallExpert(state)) return 'locked';
  const item = state.backroom.find((i) => i.uid === uid);
  if (!item) return 'not-found';
  const fee = expertFee(item, priceGuide(state), defs);
  if (fee === null) return 'known';
  if (state.money < fee) return 'not-enough-money';
  state.money -= fee;
  item.appraised = true;
  return null;
}
