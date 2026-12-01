import type { Rarity } from './items';

/** What a location can drop and how often. */
export interface LootTable {
  /**
   * Relative odds of each rarity once a target isn't junk. Only the ratios matter:
   * { common: 60, uncommon: 30, rare: 10 } means 60%, 30%, 10%. A rarity left out (or 0)
   * never drops here.
   */
  rarityWeights: Partial<Record<Rarity, number>>;
  /** Every item that can drop here, junk included. */
  itemIds: readonly string[];
}

/** A place to go detecting. */
export interface LocationDef {
  id: string;
  name: string;
  /** One short line for the location list, e.g. what you find there. */
  description: string;
  /** 1 = Beach. Higher tiers cost more and hold better loot. */
  tier: number;
  /** Money needed to unlock it. 0 = unlocked from the start. */
  unlockCost: number;
  /**
   * A detector you must own before you can unlock it (P4), e.g. 'deep'. Left out = money is
   * enough.
   */
  requiresDetectorId?: string;
  /** Multiplies the run length: 1 = unchanged, 0.8 = 20% shorter. */
  runSecondsModifier: number;
  /**
   * How hard the ground is to dig (P4): multiplies the dig cursor's speed, so harder ground
   * gives less time to hit each zone. 1 = soft beach sand, 1.2 = 20% faster.
   */
  groundHardness: number;
  /**
   * Colour the map is tinted with (P4), as 0xRRGGBB; 0xffffff = no tint. Until each location
   * has its own map (A9) they all reuse the beach's, and the tint tells them apart.
   */
  groundTint: number;
  /** How many buried targets a run spawns. */
  targetCount: number;
  lootTable: LootTable;
  /** Chance (0–1) that a target is junk, rolled before rarity. */
  junkRatio: number;
}
