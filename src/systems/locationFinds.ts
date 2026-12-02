/**
 * What the location map (P5) says about a place, worked out from the book's
 * `discovered` (P6), so nothing extra is saved. Pure rules, tested in
 * locationFinds.test.ts. Junk never counts: some of it is shared between
 * places, so finding it somewhere says nothing about the others.
 */
import { ITEMS } from '../data/items';
import { RARITIES, type ItemDef, type Rarity } from '../types/items';
import { bookItems, isDiscovered } from './collection';
import type { GameState } from './state';

const rank = (def: ItemDef): number => RARITIES.indexOf(def.rarity);

const treasures = (locationId: string, defs: readonly ItemDef[]): ItemDef[] =>
  bookItems(locationId, defs).filter((def) => !def.junk);

/** A location's rare, epic and legendary items, rarest first. */
export function notableItems(
  locationId: string,
  defs: readonly ItemDef[] = ITEMS,
): ItemDef[] {
  return treasures(locationId, defs)
    .filter((def) => rank(def) >= RARITIES.indexOf('rare'))
    .sort((a, b) => rank(b) - rank(a));
}

export interface LocationFinds {
  found: number;
  total: number;
  /** The best rarity found there, or null when nothing was. */
  best: Rarity | null;
}

/** How many kinds of item were found at a location, and the best rarity. */
export function locationFinds(
  state: Readonly<GameState>,
  locationId: string,
  defs: readonly ItemDef[] = ITEMS,
): LocationFinds {
  const all = treasures(locationId, defs);
  const found = all.filter((def) => isDiscovered(state, def.id));
  const best = Math.max(-1, ...found.map(rank));
  return {
    found: found.length,
    total: all.length,
    best: best < 0 ? null : RARITIES[best],
  };
}
