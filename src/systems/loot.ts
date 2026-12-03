import { DEPTH_RARITY_SHIFT, JUNK_FADE_DEPTH_CM } from '../data/balance';
import { ITEMS } from '../data/items';
import { RARITIES, type ItemDef, type Rarity } from '../types/items';
import type { LocationDef } from '../types/locations';
import type { Rng, WeightedEntry } from './rng';

/**
 * Bonuses that change what a target contains. getModifiers(state) can be
 * passed straight in.
 */
export interface LootModifiers {
  /** 0 (none) to 1 (perfect): the share of junk the detector filters out. */
  discrimination?: number;
  /** Multiplies a rarity's odds once per step above common (P8; 1 = unchanged). */
  rareFinds?: number;
}

/**
 * Rolls what one buried target contains. Pure: the same inputs and the same
 * rng seed always give the same item, which makes loot easy to test and balance.
 *
 * 1. Junk first: chance = location.junkRatio × (1 − discrimination), fading
 *    to 0 at JUNK_FADE_DEPTH_CM. Only junk buried at this depth can drop.
 * 2. Otherwise a rarity, by the location's weights, shifted up for deeper
 *    targets (see rarityWeightsAtDepth).
 * 3. Then one item of that rarity whose depthRange fits, each equally likely.
 *    If none of that rarity fits, the one buried closest to this depth.
 */
export function rollTarget(
  location: LocationDef,
  depthCm: number,
  modifiers: LootModifiers,
  rng: Rng,
  items: readonly ItemDef[] = ITEMS,
): ItemDef {
  const pool = lootPool(location, items);
  const fits = (item: ItemDef) =>
    item.depthRange[0] <= depthCm && depthCm <= item.depthRange[1];

  const discrimination = clamp01(modifiers.discrimination ?? 0);
  const junkChance =
    location.junkRatio *
    (1 - discrimination) *
    clamp01(1 - depthCm / JUNK_FADE_DEPTH_CM);
  const fittingJunk = pool.filter((item) => item.junk && fits(item));
  if (fittingJunk.length > 0 && rng.float() < junkChance) {
    return rng.pick(fittingJunk);
  }

  const treasure = pool.filter((item) => !item.junk);
  // Content validation guarantees every rarity with a weight has an item,
  // but a filter keeps a custom item list from crashing pick() below.
  const weights = rarityWeightsAtDepth(
    location,
    depthCm,
    modifiers.rareFinds,
  ).filter((entry) => treasure.some((item) => item.rarity === entry.value));
  if (weights.length === 0) {
    throw new Error(`rollTarget: location "${location.id}" has no treasure`);
  }
  const rarity = rng.weighted(weights);
  const ofRarity = treasure.filter((item) => item.rarity === rarity);
  const fitting = ofRarity.filter(fits);
  return fitting.length > 0
    ? rng.pick(fitting)
    : closestByDepth(ofRarity, depthCm);
}

/**
 * The location's rarity weights after the depth shift and lucky ground (P8). Rarities with weight 0
 * are left out. Exported so the debug panel and tests can show the odds.
 */
export function rarityWeightsAtDepth(
  location: LocationDef,
  depthCm: number,
  rareFinds = 1,
): WeightedEntry<Rarity>[] {
  const depth = Math.max(0, depthCm);
  return RARITIES.map((rarity, rank) => ({
    value: rarity,
    weight:
      (location.lootTable.rarityWeights[rarity] ?? 0) *
      (1 + DEPTH_RARITY_SHIFT * depth * rank) *
      rareFinds ** rank,
  })).filter((entry) => entry.weight > 0);
}

/** The location's items. Throws if it has none, since that's a content bug. */
function lootPool(location: LocationDef, items: readonly ItemDef[]): ItemDef[] {
  const ids = new Set(location.lootTable.itemIds);
  const pool = items.filter((item) => ids.has(item.id));
  if (pool.length === 0) {
    throw new Error(`rollTarget: location "${location.id}" has no items`);
  }
  return pool;
}

/** Fallback when no item of the rolled rarity is buried at this depth. */
function closestByDepth(items: readonly ItemDef[], depthCm: number): ItemDef {
  const distance = ({ depthRange: [min, max] }: ItemDef) =>
    depthCm < min ? min - depthCm : depthCm > max ? depthCm - max : 0;
  return items.reduce((best, item) =>
    distance(item) < distance(best) ? item : best,
  );
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
