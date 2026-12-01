/**
 * Haggling (E4): a client makes an offer on a rare-or-better shelf item and
 * you negotiate. Pure rules, no Phaser, so they're tested in haggle.test.ts.
 *
 * It's a small state machine: a haggle is 'open' until one move ends it.
 *
 *   open --counter at or under their max--> sold (at your price)
 *   open --counter over their max--------> open (patience drops; they may raise)
 *                                    \---> angry (patience ran out)
 *   open --accept their offer------------> sold (at their offer)
 *   open --decline-----------------------> declined (they leave calmly)
 *
 * The client has a hidden max price. Each counter above it costs patience,
 * more the greedier it is. When you come down (counter below your last
 * price), they raise their offer part of the way to their max.
 *
 * Every move returns a new Haggle and leaves the old one untouched.
 */
import {
  ANGRY_DAYS,
  ANGRY_VISIT_FACTOR,
  HAGGLE_RARITIES,
  HAGGLE_TYPES,
} from '../data/balance';
import { ITEMS } from '../data/items';
import type { ItemDef, ItemInstance, Rarity } from '../types/items';
import { CUSTOMER_TYPE_IDS, type CustomerType } from './customers';
import type { Rng } from './rng';
import type { GameState } from './state';
import { estimatedValue } from './value';

export type HaggleStatus = 'open' | 'sold' | 'declined' | 'angry';

/** What the client did on the last move, for the mood line. */
export type HaggleMove = 'start' | 'raise' | 'hold' | 'end';

export interface Haggle {
  customer: CustomerType;
  item: ItemInstance;
  /** The shelf price when the haggle started. */
  asking: number;
  /** The most they'll pay. Hidden from the player. */
  max: number;
  /** What they offer right now. */
  offer: number;
  /** Your last price: the asking price, then each counter. */
  lastAsk: number;
  /** 1 = calm, 0 = gone. */
  patience: number;
  status: HaggleStatus;
  /** The sale price once sold, else null. */
  price: number | null;
  lastMove: HaggleMove;
}

/** Below this, patience counts as run out (guards against 0.0000001 left). */
const PATIENCE_EPSILON = 1e-9;

/** True if a customer of `type` haggles over an item of `rarity` (one rng roll for rare+). */
export function wantsToHaggle(
  rarity: Rarity,
  type: CustomerType,
  rng: Rng,
): boolean {
  if (!HAGGLE_RARITIES.includes(rarity)) return false;
  return rng.float() < HAGGLE_TYPES[type].chance;
}

/** A haggle with known numbers. Tests use it directly; rollHaggle picks the numbers. */
export function startHaggle(opts: {
  customer: CustomerType;
  item: ItemInstance;
  asking: number;
  max: number;
  offer: number;
}): Haggle {
  return {
    ...opts,
    lastAsk: opts.asking,
    patience: 1,
    status: 'open',
    price: null,
    lastMove: 'start',
  };
}

/**
 * Rolls a client's hidden max and opening offer for `item` (two rng rolls)
 * and starts the haggle. Returns null when their opening offer already
 * reaches the asking price: then there's nothing to haggle, they just buy.
 */
export function rollHaggle(
  item: ItemInstance,
  asking: number,
  customer: CustomerType,
  rng: Rng,
  defs: readonly ItemDef[] = ITEMS,
): Haggle | null {
  const value = estimatedValue(item, {}, defs);
  const t = HAGGLE_TYPES[customer];
  const between = ([lo, hi]: readonly [number, number]) =>
    lo + (hi - lo) * rng.float();
  const max = Math.max(1, Math.round(value * between(t.max)));
  const offer = Math.max(1, Math.floor(max * between(t.opening)));
  if (offer >= asking) return null;
  return startHaggle({ customer, item, asking, max, offer });
}

/** The client buys at `price`. */
function sell(h: Haggle, price: number): Haggle {
  return { ...h, status: 'sold', price, lastMove: 'end' };
}

/**
 * You ask `price` (whole dollars). At or under their max they buy at it; at or
 * under their offer they buy at their offer. Above their max they lose
 * patience, and if you came down they raise their offer.
 */
export function counterOffer(h: Haggle, price: number): Haggle {
  if (h.status !== 'open') return h;
  const ask = Math.max(1, Math.round(price));
  if (ask <= h.offer) return sell(h, h.offer);
  if (ask <= h.max) return sell(h, ask);

  const { cost, raise } = HAGGLE_TYPES[h.customer];
  const over = ask / h.max - 1;
  const patience = h.patience - (cost.base + cost.greed * over);
  if (patience <= PATIENCE_EPSILON) {
    return {
      ...h,
      patience: 0,
      lastAsk: ask,
      status: 'angry',
      lastMove: 'end',
    };
  }
  const cameDown = ask < h.lastAsk;
  const offer = cameDown
    ? Math.min(
        h.max,
        Math.max(h.offer + 1, Math.floor(h.offer + raise * (h.max - h.offer))),
      )
    : h.offer;
  return {
    ...h,
    patience,
    offer,
    lastAsk: ask,
    lastMove: cameDown ? 'raise' : 'hold',
  };
}

/** You take their current offer. */
export function acceptOffer(h: Haggle): Haggle {
  return h.status === 'open' ? sell(h, h.offer) : h;
}

/** You say no thanks; they leave calmly and the item stays on the shelf. */
export function declineHaggle(h: Haggle): Haggle {
  return h.status === 'open'
    ? { ...h, status: 'declined', lastMove: 'end' }
    : h;
}

/** How the client feels, for the mood line's colour. */
export type Mood = 'happy' | 'calm' | 'impatient' | 'cross' | 'angry';

export function haggleMood(h: Haggle): Mood {
  if (h.status === 'sold') return 'happy';
  if (h.status === 'angry') return 'angry';
  if (h.patience > 0.6) return 'calm';
  if (h.patience > 0.3) return 'impatient';
  return 'cross';
}

const OPENING_LINES: Record<CustomerType, string> = {
  tourist: 'Ooh, nice! Would you take less?',
  collector: "A fine piece. Let's talk price.",
  bargainHunter: "Let's see what we can work out.",
};

/** The client's short line, hinting at their mood. */
export function haggleLine(h: Haggle): string {
  switch (h.status) {
    case 'sold':
      return h.price !== null && h.price > h.asking
        ? 'Worth every penny. Deal!'
        : 'Deal! Pleasure doing business.';
    case 'angry':
      return "Forget it! I'm out of here!";
    case 'declined':
      return 'Suit yourself.';
    default:
      break;
  }
  const mood = haggleMood(h);
  if (h.lastMove === 'start') return OPENING_LINES[h.customer];
  if (h.lastMove === 'raise') {
    return mood === 'calm'
      ? 'Alright, I can go a bit higher.'
      : "Fine... but that's about my limit.";
  }
  if (mood === 'calm') return "Hmm, that's too rich for me.";
  if (mood === 'impatient') return "You're testing my patience.";
  return 'Last chance, friend.';
}

/**
 * Writes a finished haggle into the save: a sale takes the item off shelf
 * `slot` and pays you (counting for the notebook and the best deal); an angry
 * exit makes that type visit less for ANGRY_DAYS days. Returns false if a
 * sale couldn't happen because the shelf no longer holds that item.
 */
export function settleHaggle(
  state: GameState,
  slot: number,
  h: Haggle,
): boolean {
  if (h.status === 'angry') {
    state.angryUntil[h.customer] = state.day + ANGRY_DAYS;
    state.stats.hagglesLost++;
    return true;
  }
  if (h.status !== 'sold' || h.price === null) return true;
  const shelf = state.displaySlots[slot];
  if (!shelf || shelf.item.uid !== h.item.uid) return false;
  state.displaySlots[slot] = null;
  state.money += h.price;
  state.stats.totalEarned += h.price;
  state.stats.hagglesWon++;
  const page = (state.priceBook[h.item.defId] ??= {});
  page.sold = (page.sold ?? 0) + 1;
  const gain = h.price - h.asking;
  const best = state.stats.bestDeal;
  if (gain > 0 && (!best || gain > best.price - best.asking)) {
    state.stats.bestDeal = {
      defId: h.item.defId,
      price: h.price,
      asking: h.asking,
    };
  }
  return true;
}

/** Each customer type's visit weight multiplier today: lower while they're angry. */
export function visitFactors(
  state: Readonly<GameState>,
): Record<CustomerType, number> {
  return Object.fromEntries(
    CUSTOMER_TYPE_IDS.map((type) => {
      const until = state.angryUntil[type];
      const angry = until !== undefined && state.day <= until;
      return [type, angry ? ANGRY_VISIT_FACTOR : 1];
    }),
  ) as Record<CustomerType, number>;
}
