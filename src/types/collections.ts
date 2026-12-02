import type { Modifier } from './upgrades';

/**
 * A collection set (P6). Its items are every ItemDef whose setId is this id.
 * Keeping one of each in the personal collection grants the reward for good.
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
}
