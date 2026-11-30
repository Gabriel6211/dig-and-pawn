/**
 * Every scene's name, in one place, so a typo is a type error instead of a
 * scene that silently never starts.
 *
 * Flow: Boot -> Preload -> Shop -> LocationSelect -> Run -> RunSummary -> Shop
 * UI is an overlay (the HUD) that runs on top of the others from Shop onward.
 * Dig is an overlay Run launches on top of itself for one dig.
 */
import type { DigResult } from '../systems/dig';
import type { ItemDef } from '../types/items';

export const SceneKey = {
  Boot: 'Boot',
  Preload: 'Preload',
  Shop: 'Shop',
  LocationSelect: 'LocationSelect',
  Run: 'Run',
  RunSummary: 'RunSummary',
  Dig: 'Dig',
  UI: 'UI',
} as const;

export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

/** Data handed from LocationSelect to Run. */
export interface RunData {
  /** A LocationDef id from src/data/locations.ts, e.g. 'beach'. */
  locationId: string;
}

/** Data handed from Run to RunSummary. Placeholder until the real run exists. */
export interface RunSummaryData {
  locationName: string;
  itemsFound: number;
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
