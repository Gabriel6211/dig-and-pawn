/**
 * One save, several tabs (C8 follow-up). Every open tab of the game keeps its
 * own copy of GameState and autosaves it under the same SAVE_KEY, so without
 * this the older tab would write its stale game over the newer one's.
 *
 * The rule: the newest tab owns the save. Each tab writes a random id under
 * TAB_KEY when it starts; the browser tells every OTHER tab about that write
 * (the window 'storage' event), and those tabs stop saving for good
 * (gameStore.lockOut()) and ask the player to reload if they want to play
 * there. A save written by another tab locks this one too, as a safety net.
 *
 * Why not load the other tab's save into this one instead? Scenes hold game
 * data of their own while they run (a run's bag, an open shop day), so
 * swapping the state under them could mix two games or lose finds without a
 * word. Stopping is always safe: nothing stale is written, and reloading
 * picks up the newest save.
 */
import { SAVE_KEY } from './save';
import type { StorageAdapter } from './storage';

export const TAB_KEY = 'dig-and-pawn.tab';

/** A new id for this tab: random, so two tabs never share one. */
export function newTabId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Tells the other tabs this one now owns the save. */
export function claimSave(storage: StorageAdapter, tabId: string): void {
  storage.save(TAB_KEY, tabId);
}

/**
 * Whether a 'storage' event (fired only in tabs that did NOT make the
 * change) means another tab is now playing: it claimed the save or wrote
 * it. `key` null means all of localStorage was cleared.
 */
export function takenByOtherTab(
  event: { key: string | null; newValue: string | null },
  tabId: string,
): boolean {
  if (event.key === null || event.key === SAVE_KEY) return true;
  return event.key === TAB_KEY && event.newValue !== tabId;
}
