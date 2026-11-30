/**
 * All of the player's progress lives in ONE plain object: GameState.
 *
 * Scenes read it and change it through the game store (gameStore.ts); nothing
 * else keeps progress of its own. Because it's plain data (numbers, strings,
 * arrays, no classes), saving is just JSON.stringify and tests can build any
 * situation by hand.
 *
 * Changing this shape? Bump SAVE_VERSION and add a step in save.ts's
 * MIGRATIONS so older saves still load.
 */

/** The save format version. Bump it whenever GameState's shape changes. */
export const SAVE_VERSION = 1;

/**
 * One found item, as stored in the save.
 * Placeholder until F6 defines the real ItemInstance; F6 replaces this type.
 */
export interface SavedItem {
  /** Unique id of this one item. */
  uid: string;
  /** Which item definition it is (an ItemDef id from src/data). */
  defId: string;
  /** 0-100, set by the dig. */
  condition: number;
  /** Location id where it was found. */
  foundAt: string;
  /** Day number when it was found. */
  foundDay: number;
}

/** An item on a shop shelf, with the price the player chose. */
export interface DisplayedItem {
  item: SavedItem;
  price: number;
}

export interface GameStats {
  runs: number;
  itemsFound: number;
  totalEarned: number;
}

export interface Settings {
  muted: boolean;
  /** Turns off screen shake and flashes (see DESIGN.md, A10). */
  reduceMotion: boolean;
}

export interface GameState {
  version: number;
  money: number;
  day: number;
  /** Items waiting in the shop's storage. */
  backroom: SavedItem[];
  /** One entry per shelf space; null means the slot is empty. */
  displaySlots: (DisplayedItem | null)[];
  bagSize: number;
  purchasedUpgradeIds: string[];
  unlockedLocationIds: string[];
  stats: GameStats;
  settings: Settings;
}

export const STARTING_BAG_SIZE = 6;
export const STARTING_DISPLAY_SLOTS = 3;
export const STARTING_LOCATION_ID = 'beach';

/** A fresh game: no money, day 1, only the beach unlocked. */
export function createNewGame(): GameState {
  return {
    version: SAVE_VERSION,
    money: 0,
    day: 1,
    backroom: [],
    displaySlots: Array.from({ length: STARTING_DISPLAY_SLOTS }, () => null),
    bagSize: STARTING_BAG_SIZE,
    purchasedUpgradeIds: [],
    unlockedLocationIds: [STARTING_LOCATION_ID],
    stats: { runs: 0, itemsFound: 0, totalEarned: 0 },
    settings: { muted: false, reduceMotion: false },
  };
}
