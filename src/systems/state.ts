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

import type { ItemInstance } from '../types/items';
import { STARTING_DETECTOR_ID } from '../data/detectors';
import { DEFAULT_MUSIC_VOLUME, DEFAULT_SFX_VOLUME } from './audioSettings';

/** The save format version. Bump it whenever GameState's shape changes. */
export const SAVE_VERSION = 5;

/** An item on a shop shelf, with the price the player chose. */
export interface DisplayedItem {
  item: ItemInstance;
  /** Whole dollars. 0 = no price set yet: customers skip it. */
  price: number;
}

/**
 * What the player has learned about one kind of item from customer reactions (C8).
 * Prices are stored as a fraction of the real value (price ÷ value), so what was learned on a
 * worn item also works for a mint one. The screen turns them back into dollars.
 */
export interface PriceNotes {
  /** The highest price that was called "a steal". */
  stealMax?: number;
  /** The lowest and highest prices that were called "fair". */
  fairMin?: number;
  fairMax?: number;
  /** The lowest price that was called "pricey". */
  priceyMin?: number;
  /** The lowest price that was called "way too pricey". */
  tooPriceyMin?: number;
  /** The last asking price the player set for this kind of item, in dollars. */
  lastPrice?: number;
  /** How many of this kind customers have bought (E5). Narrows its appraisal range. */
  sold?: number;
}

/** The haggle that beat its asking price by the most dollars (E4). */
export interface BestDeal {
  /** Which kind of item (ItemDef.id). */
  defId: string;
  /** What the client paid. */
  price: number;
  /** The shelf price when the haggle started. */
  asking: number;
}

export interface GameStats {
  runs: number;
  itemsFound: number;
  totalEarned: number;
  /** Haggles that ended in a sale (E4). */
  hagglesWon: number;
  /** Haggling clients who stormed out (E4). */
  hagglesLost: number;
  /** null until a haggle sells above its asking price. */
  bestDeal: BestDeal | null;
}

export interface Settings {
  /** Silences music and effects together (the M key). */
  muted: boolean;
  /** 0–1, in steps of 0.1 (see systems/audioSettings.ts). */
  musicVolume: number;
  /** 0–1, in steps of 0.1. Every sound effect, the detector beep included. */
  sfxVolume: number;
  /** Turns off screen shake and flashes (see DESIGN.md, A10). */
  reduceMotion: boolean;
}

export interface GameState {
  version: number;
  money: number;
  day: number;
  /** Items waiting in the shop's storage. */
  backroom: ItemInstance[];
  /** One entry per shelf space; null means the slot is empty. */
  displaySlots: (DisplayedItem | null)[];
  /** The price notebook: what customers said, per item id (ItemDef.id). */
  priceBook: Record<string, PriceNotes>;
  /** The last day the shop was opened. It opens once per day. */
  lastShopDay: number;
  bagSize: number;
  purchasedUpgradeIds: string[];
  /** Detector models the player owns (DetectorDef ids, P2). Always has the starter. */
  ownedDetectorIds: string[];
  /** The detector used on runs. Always one of ownedDetectorIds. */
  equippedDetectorId: string;
  unlockedLocationIds: string[];
  /**
   * Customer types that are cross with the shop (E4): type → the last day they still visit
   * less, after one of them stormed out of a haggle. Past days are harmless.
   */
  angryUntil: Record<string, number>;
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
    priceBook: {},
    lastShopDay: 0,
    bagSize: STARTING_BAG_SIZE,
    purchasedUpgradeIds: [],
    ownedDetectorIds: [STARTING_DETECTOR_ID],
    equippedDetectorId: STARTING_DETECTOR_ID,
    unlockedLocationIds: [STARTING_LOCATION_ID],
    angryUntil: {},
    stats: {
      runs: 0,
      itemsFound: 0,
      totalEarned: 0,
      hagglesWon: 0,
      hagglesLost: 0,
      bestDeal: null,
    },
    settings: {
      muted: false,
      musicVolume: DEFAULT_MUSIC_VOLUME,
      sfxVolume: DEFAULT_SFX_VOLUME,
      reduceMotion: false,
    },
  };
}
