/**
 * Customers and the price notebook (C8). Pure rules, no Phaser, so they're
 * tested in pricing.test.ts.
 *
 * Rare-or-better items hide their real value: the player sets a price, each
 * customer reacts by comparing it with the value, and every reaction is
 * written in the price notebook, which turns into hints like "Fair ~$50-$60".
 * Common and uncommon items (AUTO_PRICED_RARITIES) show their value and go on
 * the shelf already priced.
 */
import {
  AUTO_PRICED_RARITIES,
  BUY_CHANCE,
  PRICE_REACTION_MAX,
  QUICK_PRICE_RATIO,
} from '../data/balance';
import { ITEMS } from '../data/items';
import type { ItemDef, ItemInstance } from '../types/items';
import type { Rng } from './rng';
import type { PriceNotes } from './state';
import { estimatedValue } from './value';

export type Reaction = 'steal' | 'fair' | 'pricey' | 'tooPricey';

/** What the customer says, by reaction. */
export const REACTION_TEXT: Record<Reaction, string> = {
  steal: 'What a steal!',
  fair: 'Fair price.',
  pricey: 'Hmm, pricey...',
  tooPricey: 'Way too pricey!',
};

/** True for items that are priced for you and show their value (common, uncommon). */
export function isAutoPriced(
  item: ItemInstance,
  defs: readonly ItemDef[] = ITEMS,
): boolean {
  const def = defs.find((d) => d.id === item.defId);
  if (!def) throw new Error(`isAutoPriced: unknown item id "${item.defId}"`);
  return AUTO_PRICED_RARITIES.includes(def.rarity);
}

/**
 * The price an item gets when it goes on a shelf: the last price you set for
 * that kind of item; else its value if it's auto-priced; else 0 (no price).
 */
export function startingPrice(
  item: ItemInstance,
  notes: PriceNotes | undefined,
  defs: readonly ItemDef[] = ITEMS,
): number {
  if (notes?.lastPrice !== undefined) return notes.lastPrice;
  return isAutoPriced(item, defs) ? estimatedValue(item, {}, defs) : 0;
}

/** The reaction to a price, from price ÷ the item's value. */
export function reactionFor(ratio: number): Reaction {
  if (ratio <= PRICE_REACTION_MAX.steal) return 'steal';
  if (ratio <= PRICE_REACTION_MAX.fair) return 'fair';
  if (ratio <= PRICE_REACTION_MAX.pricey) return 'pricey';
  return 'tooPricey';
}

export interface Verdict {
  reaction: Reaction;
  buys: boolean;
  /** The price ÷ the value: what gets written in the notebook. */
  ratio: number;
}

/**
 * One customer looks at an item priced at `price` dollars. The reaction is
 * always the same for the same price; one roll decides whether they buy.
 */
export function judgePrice(
  item: ItemInstance,
  price: number,
  rng: Rng,
  defs: readonly ItemDef[] = ITEMS,
): Verdict {
  const ratio = price / estimatedValue(item, {}, defs);
  const reaction = reactionFor(ratio);
  return { reaction, buys: rng.float() < BUY_CHANCE[reaction], ratio };
}

/**
 * Writes a reaction into a notebook page, keeping the tightest bounds seen.
 * Returns a new page (the old one isn't changed).
 */
export function recordReaction(
  notes: PriceNotes = {},
  reaction: Reaction,
  ratio: number,
): PriceNotes {
  const next = { ...notes };
  const max = (a: number | undefined) =>
    a === undefined ? ratio : Math.max(a, ratio);
  const min = (a: number | undefined) =>
    a === undefined ? ratio : Math.min(a, ratio);
  switch (reaction) {
    case 'steal':
      next.stealMax = max(next.stealMax);
      break;
    case 'fair':
      next.fairMin = min(next.fairMin);
      next.fairMax = max(next.fairMax);
      break;
    case 'pricey':
      next.priceyMin = min(next.priceyMin);
      break;
    case 'tooPricey':
      next.tooPriceyMin = min(next.tooPriceyMin);
      break;
  }
  return next;
}

/** A notebook fraction turned into dollars for this particular item. */
function dollars(
  item: ItemInstance,
  ratio: number,
  defs: readonly ItemDef[],
): number {
  return Math.max(1, Math.round(ratio * estimatedValue(item, {}, defs)));
}

/**
 * The one-line hint on an item card: what the notebook knows, in dollars for
 * this item (its condition included), or "Value ???" when nothing is known.
 */
export function valueHint(
  item: ItemInstance,
  notes: PriceNotes | undefined,
  defs: readonly ItemDef[] = ITEMS,
): string {
  if (isAutoPriced(item, defs)) {
    return `Value ~$${estimatedValue(item, {}, defs)}`;
  }
  if (!notes) return 'Value ???';
  const $ = (ratio: number) => dollars(item, ratio, defs);
  if (notes.fairMin !== undefined && notes.fairMax !== undefined) {
    const low = $(notes.fairMin);
    const high = $(notes.fairMax);
    return low === high ? `Fair ~$${low}` : `Fair ~$${low}-$${high}`;
  }
  const below = notes.stealMax;
  const above = notes.priceyMin ?? notes.tooPriceyMin;
  if (below !== undefined && above !== undefined) {
    return `Fair: $${$(below)}-$${$(above)}`;
  }
  if (below !== undefined) return `Worth over $${$(below)}`;
  if (above !== undefined) return `Worth under $${$(above)}`;
  return 'Value ???';
}

/** The full notebook page for an item, one line per thing learned, in dollars. */
export function notebookLines(
  item: ItemInstance,
  notes: PriceNotes | undefined,
  defs: readonly ItemDef[] = ITEMS,
): string[] {
  if (!notes) return [];
  const $ = (ratio: number) => dollars(item, ratio, defs);
  const lines: string[] = [];
  if (notes.stealMax !== undefined) {
    lines.push(`Steal at $${$(notes.stealMax)}`);
  }
  if (notes.fairMin !== undefined && notes.fairMax !== undefined) {
    const low = $(notes.fairMin);
    const high = $(notes.fairMax);
    lines.push(low === high ? `Fair at $${low}` : `Fair at $${low}-$${high}`);
  }
  if (notes.priceyMin !== undefined) {
    lines.push(`Pricey at $${$(notes.priceyMin)}`);
  }
  if (notes.tooPriceyMin !== undefined) {
    lines.push(`Too pricey at $${$(notes.tooPriceyMin)}`);
  }
  return lines;
}

export type QuickPrice = keyof typeof QUICK_PRICE_RATIO;

/**
 * The prices behind the Bargain / Fair / High buttons (E1), in dollars for
 * this item, or null for a button that can't be used yet.
 *
 * - Common and uncommon (value shown): QUICK_PRICE_RATIO of the value.
 * - Rare and better (value hidden): what the price notebook knows, so the
 *   buttons never give the value away. Bargain is the highest price called a
 *   steal, Fair the highest called fair, High the lowest called pricey. Each
 *   stays null until a customer has said it.
 */
export function quickPrices(
  item: ItemInstance,
  notes: PriceNotes | undefined,
  defs: readonly ItemDef[] = ITEMS,
): Record<QuickPrice, number | null> {
  const $ = (ratio: number | undefined) =>
    ratio === undefined ? null : dollars(item, ratio, defs);
  if (isAutoPriced(item, defs)) {
    return {
      bargain: $(QUICK_PRICE_RATIO.bargain),
      fair: $(QUICK_PRICE_RATIO.fair),
      high: $(QUICK_PRICE_RATIO.high),
    };
  }
  return {
    bargain: $(notes?.stealMax),
    fair: $(notes?.fairMax),
    high: $(notes?.priceyMin),
  };
}

/**
 * The price as a whole percentage of the item's value (105 for $105 on a
 * $100 item), or null for rare-or-better items, whose value stays hidden.
 */
export function valuePercent(
  item: ItemInstance,
  price: number,
  defs: readonly ItemDef[] = ITEMS,
): number | null {
  if (!isAutoPriced(item, defs)) return null;
  return Math.round((price / estimatedValue(item, {}, defs)) * 100);
}

/** What the notebook's verdict line says, by reaction. */
export const VERDICT_TEXT: Record<Reaction, string> = {
  steal: 'Steal',
  fair: 'Fair',
  pricey: 'Pricey',
  tooPricey: 'Too pricey!',
};

/**
 * What the notebook already knows about asking `price` for this item, or null
 * if nothing recorded covers that price yet. Reactions only get worse as the
 * price rises, so a price at or above one called "too pricey" is too pricey,
 * at or below one called "a steal" is a steal, and so on.
 */
export function notebookVerdict(
  item: ItemInstance,
  price: number,
  notes: PriceNotes | undefined,
  defs: readonly ItemDef[] = ITEMS,
): Reaction | null {
  if (!notes || price <= 0) return null;
  const ratio = price / estimatedValue(item, {}, defs);
  if (notes.tooPriceyMin !== undefined && ratio >= notes.tooPriceyMin) {
    return 'tooPricey';
  }
  if (notes.priceyMin !== undefined && ratio >= notes.priceyMin) {
    return 'pricey';
  }
  if (
    notes.fairMin !== undefined &&
    notes.fairMax !== undefined &&
    ratio >= notes.fairMin &&
    ratio <= notes.fairMax
  ) {
    return 'fair';
  }
  if (notes.stealMax !== undefined && ratio <= notes.stealMax) return 'steal';
  return null;
}

/**
 * Drops notebook entries that disagree with the reaction rules (reactionFor).
 * Saves from before reactions were exact could hold a price noted as both
 * "fair" and "pricey"; each stored fraction is checked again, so only true
 * notes stay. Returns a new page.
 */
export function cleanNotes(notes: PriceNotes): PriceNotes {
  const next: PriceNotes = { ...notes };
  const check = (key: keyof PriceNotes, reaction: Reaction) => {
    const value = next[key];
    if (value !== undefined && reactionFor(value) !== reaction) {
      delete next[key];
    }
  };
  check('stealMax', 'steal');
  check('fairMin', 'fair');
  check('fairMax', 'fair');
  check('priceyMin', 'pricey');
  check('tooPriceyMin', 'tooPricey');
  // A fair range needs both ends: if one was dropped, use the other for both.
  next.fairMin ??= next.fairMax;
  next.fairMax ??= next.fairMin;
  if (next.fairMin === undefined) {
    delete next.fairMin;
    delete next.fairMax;
  }
  return next;
}
