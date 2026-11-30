/**
 * Every scene's name, in one place, so a typo is a type error instead of a
 * scene that silently never starts.
 *
 * Flow: Boot -> Preload -> Shop -> LocationSelect -> Run -> RunSummary -> Shop
 * UI is an overlay (the HUD) that runs on top of the others from Shop onward.
 */
export const SceneKey = {
  Boot: 'Boot',
  Preload: 'Preload',
  Shop: 'Shop',
  LocationSelect: 'LocationSelect',
  Run: 'Run',
  RunSummary: 'RunSummary',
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
