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

import type { DailyEventId } from '../types/dailyEvents';
import type { ItemInstance } from '../types/items';
import {
  STARTING_BAG_SIZE,
  STARTING_DISPLAY_SLOTS,
  STARTING_MONEY,
} from '../data/balance';
import { FIRST_DAY_EVENT_ID } from '../data/dailyEvents';
import { STARTING_DETECTOR_ID } from '../data/detectors';
import { DEFAULT_CHARACTER, type CharacterId } from '../data/characters';
import type { Language } from '../i18n';
import { DEFAULT_MUSIC_VOLUME, DEFAULT_SFX_VOLUME } from './audioSettings';
import type { StorageSort } from './shop';
import type { ShopGoal } from './shopGoals';
import type { PerkPoints } from './shopPerks';

/** The save format version. Bump it whenever GameState's shape changes. */
export const SAVE_VERSION = 14;

/** An item on a shop shelf, with the price the player chose. */
export interface DisplayedItem {
  item: ItemInstance;
  /** Whole dollars. 0 = no price set yet: customers skip it. */
  price: number;
  /**
   * How many customers looked at it, and how many of them didn't buy, at the
   * current price (E3). Changing the price starts both again from 0, so they
   * always describe the price on the tag. Missing = 0.
   */
  looks?: number;
  passes?: number;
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
  /** What a customer last paid for this kind of item, in dollars, tip not counted (E11). */
  lastSold?: number;
}

export interface GameStats {
  runs: number;
  itemsFound: number;
  /** Every dollar earned, tips included. */
  totalEarned: number;
  /** The part of totalEarned that came from customers' tips (E7). */
  totalTips: number;
}

export interface Settings {
  /** Silences music and effects together (the M key). */
  muted: boolean;
  /** 0–1, in steps of 0.1 (see systems/audioSettings.ts). */
  musicVolume: number;
  /** 0–1, in steps of 0.1. Every sound effect, the detector beep included. */
  sfxVolume: number;
  /** Turns off screen shake and flashes (A10). */
  reduceMotion: boolean;
  /** Asks before buying, until "Don't ask again" is ticked. */
  confirmPurchases: boolean;
  /** null = not chosen yet: follow the browser's language (T1). */
  language: Language | null;
  /** How the shop's storage is sorted (the S key), kept across reloads. */
  storageSort: StorageSort;
}

/** The tutorial's progress (R2, src/data/hints.ts). */
export interface Onboarding {
  /** Hint ids that were shown or aren't needed any more. */
  seen: string[];
  /** "Skip tutorial": no more hints. */
  skipped: boolean;
}

export interface GameState {
  version: number;
  /** Who the player is, chosen when the game starts. */
  character: CharacterId;
  money: number;
  day: number;
  /** What's special about today (P8). null = a plain day. */
  dailyEventId: DailyEventId | null;
  /** The calendar (P8): the events of the days to come, tomorrow first. */
  upcomingEvents: (DailyEventId | null)[];
  /** Items waiting in the shop's storage. */
  backroom: ItemInstance[];
  /** One entry per shelf space; null means the slot is empty. */
  displaySlots: (DisplayedItem | null)[];
  /** The price notebook: what customers said, per item id (ItemDef.id). */
  priceBook: Record<string, PriceNotes>;
  /** The last day the shop was opened. It opens once per day. */
  lastShopDay: number;
  /**
   * The latest daily shop goal and how far it got (E9). Only today's counts
   * (see todaysGoal); an older one is kept so tomorrow's is a different kind.
   */
  shopGoal: ShopGoal | null;
  /** Points towards each shop perk (E9), one per goal reached. */
  perkPoints: PerkPoints;
  /**
   * Every kind of item ever brought home (ItemDef ids, P6) and its best
   * condition; null = found before the book existed, condition unknown.
   */
  discovered: Record<string, number | null>;
  bagSize: number;
  purchasedUpgradeIds: string[];
  /** Detector models the player owns (DetectorDef ids, P2). Always has the starter. */
  ownedDetectorIds: string[];
  /** The detector used on runs. Always one of ownedDetectorIds. */
  equippedDetectorId: string;
  unlockedLocationIds: string[];
  stats: GameStats;
  onboarding: Onboarding;
  settings: Settings;
}

export const STARTING_LOCATION_ID = 'beach';

/** A fresh game: starting money (balance.ts), day 1, only the beach unlocked. */
export function createNewGame(): GameState {
  return {
    version: SAVE_VERSION,
    character: DEFAULT_CHARACTER,
    money: STARTING_MONEY,
    day: 1,
    dailyEventId: FIRST_DAY_EVENT_ID,
    upcomingEvents: [], // gameStore plans them
    backroom: [],
    displaySlots: Array.from({ length: STARTING_DISPLAY_SLOTS }, () => null),
    priceBook: {},
    lastShopDay: 0,
    shopGoal: null,
    perkPoints: {},
    discovered: {},
    bagSize: STARTING_BAG_SIZE,
    purchasedUpgradeIds: [],
    ownedDetectorIds: [STARTING_DETECTOR_ID],
    equippedDetectorId: STARTING_DETECTOR_ID,
    unlockedLocationIds: [STARTING_LOCATION_ID],
    stats: { runs: 0, itemsFound: 0, totalEarned: 0, totalTips: 0 },
    onboarding: { seen: [], skipped: false },
    settings: {
      muted: false,
      musicVolume: DEFAULT_MUSIC_VOLUME,
      sfxVolume: DEFAULT_SFX_VOLUME,
      reduceMotion: false,
      confirmPurchases: true,
      language: null,
      storageSort: 'newest',
    },
  };
}

/**
 * True once the player has done anything worth keeping (R1): the title screen
 * offers Continue and asks before starting over. Settings aren't progress.
 */
export function hasProgress(state: Readonly<GameState>): boolean {
  const fresh = createNewGame();
  const progress = (game: Readonly<GameState>) =>
    JSON.stringify([
      game.money,
      game.day,
      game.backroom,
      game.displaySlots,
      game.priceBook,
      game.lastShopDay,
      game.discovered,
      game.bagSize,
      game.purchasedUpgradeIds,
      game.ownedDetectorIds,
      game.equippedDetectorId,
      game.unlockedLocationIds,
      game.stats,
      game.perkPoints,
    ]);
  return progress(state) !== progress(fresh);
}
