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
  /** 1 = Beach. Higher tiers cost more and hold better loot. */
  tier: number;
  /** Money needed to unlock it. 0 = unlocked from the start. */
  unlockCost: number;
  /** Multiplies the run length: 1 = unchanged, 0.8 = 20% shorter. */
  runSecondsModifier: number;
  /** How many hits a soil tile takes in the dig minigame. 1 = soft sand. */
  groundHardness: number;
  /** How many buried targets a run spawns. */
  targetCount: number;
  lootTable: LootTable;
  /** Chance (0–1) that a target is junk, rolled before rarity. */
  junkRatio: number;
}
