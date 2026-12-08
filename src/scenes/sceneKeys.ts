/**
 * Every scene's name, in one place, so a typo is a type error instead of a
 * scene that silently never starts.
 *
 * Flow: Boot -> Preload -> Title -> Shop -> LocationSelect -> Run -> RunSummary -> Shop
 * Upgrades (C9), Detectors (P2) and Book (P6) are opened from Shop and return to it.
 * UI is an overlay (the HUD) that runs on top of the others from Shop onward.
 * Dig is an overlay Run launches on top of itself for one dig; Bag is one for
 * looking in the bag or choosing what to drop when it's full. Confirm (C10) is
 * a yes/no question over the run: "End the run now?" and "Bag full".
 * Hint (R2) is an overlay over those with the tutorial's hint bubbles.
 * Pause (A8) is an overlay on top of everything, opened with P from Shop on.
 * Settings (R1) is opened from Title or Pause and goes back there; Credits from
 * Title. Character (who to play as) comes between Title's New game and Shop.
 * MenuConfirm is a second Confirm for menus (Title, Pause and buying), so it
 * can't replace a question the paused run has open.
 * Rotate (M1) covers everything on a phone held upright.
 */
import type { Bag } from '../systems/bag';
import type { DigResult } from '../systems/dig';
import type { RunStats } from '../systems/runSummary';
import type { ItemDef, ItemInstance } from '../types/items';
import type { Edges } from './layout';

export const SceneKey = {
  Boot: 'Boot',
  Preload: 'Preload',
  Title: 'Title',
  Credits: 'Credits',
  Character: 'Character',
  Shop: 'Shop',
  Upgrades: 'Upgrades',
  Detectors: 'Detectors',
  Book: 'Book',
  LocationSelect: 'LocationSelect',
  Run: 'Run',
  RunSummary: 'RunSummary',
  Dig: 'Dig',
  Bag: 'Bag',
  Confirm: 'Confirm',
  UI: 'UI',
  Hint: 'Hint',
  Pause: 'Pause',
  Settings: 'Settings',
  MenuConfirm: 'MenuConfirm',
  Rotate: 'Rotate',
  OtherTab: 'OtherTab',
} as const;

export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

/**
 * Data handed to LocationSelect and Detectors (P5). The map opens Detectors
 * with the place that needs one, and gets it back to select it again.
 */
export interface MapData {
  /** The selected location on the map. */
  mapLocationId?: string;
}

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
  /** Names of the collection sets these finds completed (P6). */
  completedSets: string[];
  /** What those sets give, in the same order (P10), e.g. "Glass Cabinet: ...". */
  setRewards?: string[];
  /** Time left on the clock when the run ended, in ms; 0 when it ran out (C10). */
  remainingMs: number;
}

/** What the book hands back to the shop, so it looks the way it was left. */
export interface FromBook {
  /** The shop appears under the closing book, so it doesn't fade in. */
  fromBook: true;
}

/** Data handed from Run to the Dig overlay. */
export interface DigData {
  /** Shown in the title only. */
  depthCm: number;
  /** Its `digSteps` sets the number of steps (P13); its rarity stays hidden. */
  item: ItemDef;
  /** The location's ground (P4): harder ground moves the cursor faster. */
  groundHardness: number;
  /** It can't end below this condition, nor break (R2's first find). 0 = no limit. */
  minCondition: number;
  /** The needle is slow until the first hit (R2's first find). */
  slowStart: boolean;
  /** The run's time left, in ms; the run clock keeps ticking during a dig. */
  remainingMs: () => number;
  /** Where the player is drawn on screen (A12: the dial keeps clear of him). */
  playerOnScreen: () => Edges;
  /** The item is coming out of the ground: the player holds it up. */
  onReveal: () => void;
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

/** Data handed to Pause when it takes over scenes that are already paused. */
export interface PauseData {
  pausedKeys?: string[];
}

/** Data handed to Settings: where Back goes (with Pause's scenes, if any). */
export interface SettingsData extends PauseData {
  returnTo: 'Title' | 'Pause';
}

/** Data handed from Run to the Confirm overlay (C10). */
export interface ConfirmData {
  title: string;
  /** A second, dimmer line under the title. */
  message?: string;
  yesLabel: string;
  noLabel: string;
  /**
   * Yes can't be undone: No is the orange button and Yes the red one (R1).
   */
  destructive?: boolean;
  /** A box to tick under the buttons, e.g. "Don't ask again". */
  checkboxLabel?: string;
  /**
   * Called once when it closes: true for yes, false for no (or Esc), and
   * whether the box was ticked.
   */
  onDone: (yes: boolean, ticked: boolean) => void;
}
