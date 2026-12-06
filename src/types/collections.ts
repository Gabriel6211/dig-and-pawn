import type { Modifier } from './upgrades';

/**
 * A collection set (P6). Its items are every ItemDef whose setId is this id.
 * Finding each of them once grants the reward for good.
 */
export interface CollectionSetDef {
  id: string;
  name: string;
  /** The book page it's shown on; all its items are found there. */
  locationId: string;
  /** What the reward does, in plain words, shown in the book. */
  rewardText: string;
  /** Not displaySlots: new shelves are only added when an upgrade is bought. */
  effects: readonly Modifier[];
  /**
   * Furniture the reward puts in the shop (P10): the Glass Cabinet or red
   * velvet on the display cases, once skill-tree upgrades.
   */
  shopDecor?: ShopDecor;
}

/** Shop furniture a completed set can unlock (P10). */
export type ShopDecor = 'cabinet' | 'velvet';
