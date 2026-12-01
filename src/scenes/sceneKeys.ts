/**
 * Every scene's name, in one place, so a typo is a type error instead of a
 * scene that silently never starts.
 *
 * Flow: Boot -> Preload -> Shop -> LocationSelect -> Run -> RunSummary -> Shop
 * Upgrades (C9) and Detectors (P2) are opened from Shop and return to it.
 * UI is an overlay (the HUD) that runs on top of the others from Shop onward.
 * Dig is an overlay Run launches on top of itself for one dig; Bag is one for
 * looking in the bag or choosing what to drop when it's full.
 * Pause (A8) is an overlay on top of everything, opened with P from Shop on.
 */
import type { Bag } from '../systems/bag';
import type { DigResult } from '../systems/dig';
import type { RunStats } from '../systems/runSummary';
import type { ItemDef, ItemInstance } from '../types/items';

export const SceneKey = {
  Boot: 'Boot',
  Preload: 'Preload',
  Shop: 'Shop',
  Upgrades: 'Upgrades',
  Detectors: 'Detectors',
  LocationSelect: 'LocationSelect',
  Run: 'Run',
  RunSummary: 'RunSummary',
  Dig: 'Dig',
  Bag: 'Bag',
  UI: 'UI',
  Pause: 'Pause',
} as const;

export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

/** Data handed from LocationSelect to Run. */
export interface RunData {
  /** A LocationDef id from src/data/locations.ts, e.g. 'beach'. */
  locationId: string;
}

/**
 * Data handed from Run to RunSummary. The items are already in the backroom
 * by then (finishRun()); the summary only shows them.
 */
export interface RunSummaryData {
  locationName: string;
  /** The day the run happened on (the save has already moved to the next). */
  day: number;
  /** What was in the bag at the end, in the order found. */
  items: ItemInstance[];
  stats: RunStats;
}

/** Data handed from Run to the Dig overlay. */
export interface DigData {
  /** Shown in the title only. */
  depthCm: number;
  /** Its rarity sets the number of steps. */
  item: ItemDef;
  /** The run's time left, in ms; the run clock keeps ticking during a dig. */
  remainingMs: () => number;
  /** Called once when the dig closes by itself or is abandoned. */
  onDone: (result: DigResult) => void;
}

/** Data handed from Run to the Bag overlay. */
export interface BagData {
  bag: Bag;
  /**
   * Set when a dig found this item but the bag is full: the overlay asks
   * which bag item to drop for it, or to discard it. Unset = just looking.
   */
  newItem?: ItemInstance;
  /** The run's time left, in ms; the run clock keeps ticking. */
  remainingMs: () => number;
  /** Called once when the overlay closes, with the bag as it is now. */
  onDone: (bag: Bag) => void;
}
