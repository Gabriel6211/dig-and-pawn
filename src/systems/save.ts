/**
 * Turning GameState into a saved string and back, safely.
 *
 * Loading never trusts what's stored: the text may be from an older version of
 * the game, edited by hand, cut off half-way, or just garbage. So loading is:
 *
 *   text --JSON.parse--> unknown data --migrate()--> a valid GameState
 *                                         (or null = can't be used)
 *
 * If a save can't be used, the game starts fresh, but the broken text is first
 * copied to BACKUP_KEY so it isn't lost for good.
 */
import { CALENDAR_DAYS } from '../data/balance';
import { DEFAULT_CHARACTER, isCharacterId } from '../data/characters';
import { dailyEventById } from './dailyEvents';
import {
  createNewGame,
  SAVE_VERSION,
  type DisplayedItem,
  type GameState,
  type PriceNotes,
} from './state';
import type { ItemInstance } from '../types/items';
import {
  clampVolume,
  DEFAULT_MUSIC_VOLUME,
  DEFAULT_SFX_VOLUME,
} from './audioSettings';
import { isLanguage } from '../i18n';
import { cleanNotes } from './pricing';
import { discoveredFrom } from './collection';
import { readDetectors } from './detectors';
import { isStorageSort } from './shop';
import { isGoalStatus, isShopGoalKind, type ShopGoal } from './shopGoals';
import { isShopPerkId, type PerkPoints } from './shopPerks';
import type { StorageAdapter } from './storage';

export const SAVE_KEY = 'dig-and-pawn.save';
/** Where an unreadable save is kept, in case it can be fixed by hand later. */
export const BACKUP_KEY = 'dig-and-pawn.save.broken';

/** The game that "New game" replaced (R1), in case it's wanted back. */
export const PREVIOUS_KEY = 'dig-and-pawn.save.previous';

/** A migration step turns a save of version N into version N + 1. */
export type Migration = (
  save: Record<string, unknown>,
) => Record<string, unknown>;

/**
 * MIGRATIONS[n] upgrades a version-n save to version n + 1. When GameState
 * changes, bump SAVE_VERSION and add a step here.
 */
export const MIGRATIONS: Record<number, Migration> = {
  // v2 (C8): the price notebook and the once-a-day shop.
  1: (save) => ({ ...save, priceBook: {}, lastShopDay: 0 }),
  // v3 (A8): music and effects volumes. A save with no settings at all is
  // left alone; readState() gives it every new-game setting.
  2: (save) =>
    isRecord(save.settings)
      ? {
          ...save,
          settings: {
            musicVolume: DEFAULT_MUSIC_VOLUME,
            sfxVolume: DEFAULT_SFX_VOLUME,
            ...save.settings,
          },
        }
      : save,
  // v4 (P2): owned and equipped detectors. Nothing to change: readState()
  // gives a save without them the starting detector.
  3: (save) => save,
  // v5 (E3): look and pass counters on shelf items. Nothing to change: a
  // shelf item without them has 0 of each.
  4: (save) => save,
  // v6 (E7): stats.totalTips. Nothing to change: readState() gives a save
  // without it 0 tips.
  5: (save) => save,
  // v7 (P6): discovered. Nothing to change: readState() works
  // out what a save without it must have found.
  6: (save) => save,
  // v8 (P8): dailyEventId and upcomingEvents. Nothing to change: today is a
  // plain day (unless it's day 1), and gameStore plans the days to come.
  7: (save) => save,
  // v9 (R2): onboarding. Nothing to change: readState() works out whether a
  // save without it needs the tutorial.
  8: (save) => save,
  // v10: character. Nothing to change: readState() gives a save without it
  // the default one.
  9: (save) => save,
  // v11 (C8): the storage sort, until now forgotten on reload. Newest first,
  // as it always opened. A save with no settings is left alone, as in v3.
  10: (save) =>
    isRecord(save.settings)
      ? { ...save, settings: { storageSort: 'newest', ...save.settings } }
      : save,
  // v12 (E11): the Price Guide replaces Appraisal. Its levels leave the save
  // and their price goes back to the player. The notebook's new lastSold is
  // optional: kinds sold before this version show none until the next sale.
  11: refundAppraisal,
  // v13 (P10): Velvet Displays and the Glass Cabinet left the skill tree to
  // become collection rewards. A save that bought them gets back what it
  // paid; a set it already completed gives the perk straight away.
  12: refundRemovedUpgrades,
  // v14 (E9): the daily shop goal and shop perks. Nothing to change:
  // readState() gives a save without them no goal (one is picked in the
  // shop) and no perk points.
  13: (save) => save,
};

/** What Appraisal 1-3 cost when E11 removed them. */
const APPRAISAL_COSTS: Record<string, number> = {
  'appraisal-1': 60,
  'appraisal-2': 210,
  'appraisal-3': 1890,
};

function refundAppraisal(
  save: Record<string, unknown>,
): Record<string, unknown> {
  const ids = save.purchasedUpgradeIds;
  if (!Array.isArray(ids)) return save;
  const refund = ids.reduce<number>(
    (sum, id) => sum + (APPRAISAL_COSTS[id as string] ?? 0),
    0,
  );
  return {
    ...save,
    purchasedUpgradeIds: ids.filter((id) => !(id in APPRAISAL_COSTS)),
    money: isNumber(save.money) ? save.money + refund : save.money,
  };
}

/**
 * What each upgrade removed from the tree cost (P10), for refunds. Written
 * out here because upgrades.ts no longer has them.
 */
export const REMOVED_UPGRADE_COSTS: Readonly<Record<string, number>> = {
  'velvet-1': 280,
  'velvet-2': 620,
  'velvet-3': 1150,
  'cabinet-1': 760,
};

function refundRemovedUpgrades(
  save: Record<string, unknown>,
): Record<string, unknown> {
  const owned = save.purchasedUpgradeIds;
  if (!Array.isArray(owned) || !isNumber(save.money)) return save;
  const removed = (id: unknown) =>
    typeof id === 'string' && Object.hasOwn(REMOVED_UPGRADE_COSTS, id);
  const refund = owned
    .filter(removed)
    .reduce((sum: number, id: string) => sum + REMOVED_UPGRADE_COSTS[id], 0);
  return {
    ...save,
    money: save.money + refund,
    purchasedUpgradeIds: owned.filter((id) => !removed(id)),
  };
}

/** The text we store: plain JSON. */
export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

/** Parse stored text into a GameState, or null if it can't be used. */
export function deserialize(text: string): GameState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  return migrate(raw);
}

/**
 * Bring a save of any older version up to the current version and check every
 * field. Returns null for saves that can't be used: not an object, a missing
 * or unknown version (including one from a NEWER game version), or a field
 * with the wrong type.
 *
 * Fields that are simply missing get their new-game value, so a save that
 * predates a field still loads.
 */
export function migrate(raw: unknown): GameState | null {
  const current = runMigrations(raw, MIGRATIONS, SAVE_VERSION);
  if (!current) return null;
  try {
    return readState(current);
  } catch {
    return null;
  }
}

/**
 * Apply migration steps one version at a time until `target`. Exported (with
 * the steps as a parameter) so tests can check it with made-up migrations.
 */
export function runMigrations(
  raw: unknown,
  migrations: Record<number, Migration>,
  target: number,
): Record<string, unknown> | null {
  if (!isRecord(raw)) return null;
  const version = raw.version;
  if (!isNumber(version) || !Number.isInteger(version) || version < 1) {
    return null;
  }
  if (version > target) return null; // made by a newer game: don't guess
  let save = raw;
  for (let v = version; v < target; v++) {
    const step = migrations[v];
    if (!step) return null;
    save = { ...step(save), version: v + 1 };
  }
  return save;
}

export type LoadStatus =
  /** No save yet: a brand new game. */
  | 'new'
  /** The save loaded fine. */
  | 'loaded'
  /** A save existed but was unusable; it was backed up and a new game started. */
  | 'recovered';

export function loadGame(storage: StorageAdapter): {
  state: GameState;
  status: LoadStatus;
} {
  const text = storage.load(SAVE_KEY);
  if (text === null) return { state: createNewGame(), status: 'new' };

  const state = deserialize(text);
  if (state) return { state, status: 'loaded' };

  console.warn(`[save] save was unreadable; backed up to "${BACKUP_KEY}"`);
  storage.save(BACKUP_KEY, text);
  return { state: createNewGame(), status: 'recovered' };
}

export function saveGame(storage: StorageAdapter, state: GameState): boolean {
  return storage.save(SAVE_KEY, serialize(state));
}

/**
 * The save as one base64 string, easy to copy and paste (debug panel, bug
 * reports). base64 only makes it paste-friendly; it is not encryption.
 */
export function exportSave(state: GameState): string {
  const bytes = new TextEncoder().encode(serialize(state));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Read a string from exportSave(). Returns null if it isn't a usable save. */
export function importSave(code: string): GameState | null {
  try {
    const binary = atob(code.trim());
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return deserialize(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
}

// --- Field checks ---------------------------------------------------------
// read() returns a field's value if it has the right type, the new-game
// default if it's missing, and throws if it has the wrong type.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function arrayOf<T>(check: (value: unknown) => value is T) {
  return (value: unknown): value is T[] =>
    Array.isArray(value) && value.every(check);
}

const isStringArray = arrayOf(isString);

function isItemInstance(value: unknown): value is ItemInstance {
  return (
    isRecord(value) &&
    isString(value.uid) &&
    isString(value.defId) &&
    isNumber(value.condition) &&
    isString(value.foundAt) &&
    isNumber(value.foundDay) &&
    (value.appraised === undefined || isBoolean(value.appraised))
  );
}

function isDisplaySlot(value: unknown): value is DisplayedItem | null {
  return (
    value === null ||
    (isRecord(value) &&
      isItemInstance(value.item) &&
      isNumber(value.price) &&
      (value.looks === undefined || isNumber(value.looks)) &&
      (value.passes === undefined || isNumber(value.passes)))
  );
}

const NOTE_FIELDS = [
  'stealMax',
  'fairMin',
  'fairMax',
  'priceyMin',
  'tooPriceyMin',
  'lastPrice',
  'sold',
  'lastSold',
] as const;

/** One notebook page: only known fields, each a number if present. */
function isPriceNotes(value: unknown): value is PriceNotes {
  return (
    isRecord(value) &&
    Object.keys(value).every((key) =>
      (NOTE_FIELDS as readonly string[]).includes(key),
    ) &&
    NOTE_FIELDS.every((key) => value[key] === undefined || isNumber(value[key]))
  );
}

function isShopGoal(value: unknown): value is ShopGoal {
  return (
    isRecord(value) &&
    isNumber(value.day) &&
    isGoalStatus(value.status) &&
    isShopGoalKind(value.kind) &&
    isNumber(value.target) &&
    isNumber(value.progress)
  );
}

function readPerkPoints(raw: Record<string, unknown>): PerkPoints {
  const points: PerkPoints = {};
  for (const [id, value] of Object.entries(raw)) {
    if (isShopPerkId(id) && isNumber(value) && value > 0) {
      points[id] = Math.floor(value);
    }
  }
  return points;
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || isString(value);
}

function isPriceBook(value: unknown): value is Record<string, PriceNotes> {
  return isRecord(value) && Object.values(value).every(isPriceNotes);
}

function isDiscovered(value: unknown): value is Record<string, number | null> {
  return (
    isRecord(value) &&
    Object.values(value).every((best) => best === null || isNumber(best))
  );
}

function read<T>(
  source: Record<string, unknown>,
  key: string,
  check: (value: unknown) => value is T,
  fallback: T,
): T {
  const value = source[key];
  if (value === undefined) return fallback;
  if (!check(value)) throw new Error(`bad save field "${key}"`);
  return value;
}

function readState(raw: Record<string, unknown>): GameState {
  const fresh = createNewGame();
  const stats = read(raw, 'stats', isRecord, {});
  const settings = read(raw, 'settings', isRecord, {});
  const onboarding = read(raw, 'onboarding', isRecord, {});
  const backroom = read(
    raw,
    'backroom',
    arrayOf(isItemInstance),
    fresh.backroom,
  );
  const displaySlots = read(
    raw,
    'displaySlots',
    arrayOf(isDisplaySlot),
    fresh.displaySlots,
  );
  const priceBook = read(raw, 'priceBook', isPriceBook, fresh.priceBook);
  const money = read(raw, 'money', isNumber, fresh.money);
  const day = read(raw, 'day', isNumber, fresh.day);
  const unlockedLocationIds = read(
    raw,
    'unlockedLocationIds',
    isStringArray,
    fresh.unlockedLocationIds,
  );
  return {
    version: SAVE_VERSION,
    // A character this version doesn't have mustn't cost the whole save.
    character: isCharacterId(raw.character) ? raw.character : DEFAULT_CHARACTER,
    money,
    day,
    // An event that's no longer in the game becomes a plain day.
    dailyEventId:
      dailyEventById(
        read(
          raw,
          'dailyEventId',
          isStringOrNull,
          day === fresh.day ? fresh.dailyEventId : null,
        ),
      )?.id ?? null,
    upcomingEvents: read(raw, 'upcomingEvents', arrayOf(isStringOrNull), [])
      .map((id) => dailyEventById(id)?.id ?? null)
      .slice(0, CALENDAR_DAYS - 1),
    backroom,
    displaySlots,
    // Old notes that disagree with today's reaction rules are dropped.
    priceBook: Object.fromEntries(
      Object.entries(priceBook).map(([id, notes]) => [id, cleanNotes(notes)]),
    ),
    discovered: read(
      raw,
      'discovered',
      isDiscovered,
      discoveredFrom({ backroom, displaySlots, priceBook }),
    ),
    lastShopDay: read(raw, 'lastShopDay', isNumber, fresh.lastShopDay),
    // A goal this version can't read mustn't cost the whole save: a new one
    // is picked. Perks this version doesn't have are dropped.
    shopGoal: isShopGoal(raw.shopGoal) ? raw.shopGoal : null,
    perkPoints: readPerkPoints(read(raw, 'perkPoints', isRecord, {})),
    bagSize: read(raw, 'bagSize', isNumber, fresh.bagSize),
    purchasedUpgradeIds: read(
      raw,
      'purchasedUpgradeIds',
      isStringArray,
      fresh.purchasedUpgradeIds,
    ),
    ...readDetectors(
      read(raw, 'ownedDetectorIds', isStringArray, fresh.ownedDetectorIds),
      read(raw, 'equippedDetectorId', isString, fresh.equippedDetectorId),
    ),
    unlockedLocationIds,
    stats: {
      runs: read(stats, 'runs', isNumber, fresh.stats.runs),
      itemsFound: read(stats, 'itemsFound', isNumber, fresh.stats.itemsFound),
      totalEarned: read(
        stats,
        'totalEarned',
        isNumber,
        fresh.stats.totalEarned,
      ),
      totalTips: read(stats, 'totalTips', isNumber, fresh.stats.totalTips),
    },
    onboarding: {
      seen: read(onboarding, 'seen', isStringArray, fresh.onboarding.seen),
      skipped: read(
        onboarding,
        'skipped',
        isBoolean, // A game already under way when R2 came needs no tutorial.
        raw.onboarding === undefined && (day !== 1 || money > 0),
      ),
    },
    settings: {
      muted: read(settings, 'muted', isBoolean, fresh.settings.muted),
      musicVolume: clampVolume(
        read(settings, 'musicVolume', isNumber, fresh.settings.musicVolume),
      ),
      sfxVolume: clampVolume(
        read(settings, 'sfxVolume', isNumber, fresh.settings.sfxVolume),
      ),
      reduceMotion: read(
        settings,
        'reduceMotion',
        isBoolean,
        fresh.settings.reduceMotion,
      ),
      confirmPurchases: read(
        settings,
        'confirmPurchases',
        isBoolean,
        fresh.settings.confirmPurchases,
      ),
      // A language this version doesn't have mustn't cost the whole save.
      language: isLanguage(settings.language) ? settings.language : null,
      // Nor a sort it doesn't have.
      storageSort: isStorageSort(settings.storageSort)
        ? settings.storageSort
        : fresh.settings.storageSort,
    },
  };
}
