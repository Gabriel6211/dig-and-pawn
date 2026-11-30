/**
 * Customers and the price notebook (C8). Pure rules, no Phaser, so they're
 * tested in pricing.test.ts.
 *
 * The player never sees an item's real value. They set a price, and each
 * customer reacts by comparing that price with the value THEY see (the real
 * value give or take CUSTOMER_VALUE_NOISE). Every reaction is written in the
 * price notebook, which turns into hints like "Fair ~$50-$60".
 */
import {
  BUY_CHANCE,
  CUSTOMER_VALUE_NOISE,
  PRICE_REACTION_MAX,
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

/** The reaction to a price, from price ÷ the value the customer sees. */
export function reactionFor(ratio: number): Reaction {
  if (ratio <= PRICE_REACTION_MAX.steal) return 'steal';
  if (ratio <= PRICE_REACTION_MAX.fair) return 'fair';
  if (ratio <= PRICE_REACTION_MAX.pricey) return 'pricey';
  return 'tooPricey';
}

export interface Verdict {
  reaction: Reaction;
  buys: boolean;
  /** The price ÷ the REAL value: what gets written in the notebook. */
  ratio: number;
}

/**
 * One customer looks at an item priced at `price` dollars. Uses two rolls:
 * how they see the value, then whether they buy.
 */
export function judgePrice(
  item: ItemInstance,
  price: number,
  rng: Rng,
  defs: readonly ItemDef[] = ITEMS,
): Verdict {
  const value = estimatedValue(item, {}, defs);
  const seen = value * (1 + (rng.float() * 2 - 1) * CUSTOMER_VALUE_NOISE);
  const reaction = reactionFor(price / seen);
  return {
    reaction,
    buys: rng.float() < BUY_CHANCE[reaction],
    ratio: price / value,
  };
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
