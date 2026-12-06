/**
 * The one place the live GameState lives while the game runs.
 *
 * - Scenes READ with gameStore.get() and CHANGE things with
 *   gameStore.update(state => { state.money += 10 }).
 * - Anything that shows state (like the HUD's money) calls subscribe() to
 *   redraw whenever it changes.
 * - Saving happens automatically on scene changes, when the window loses
 *   focus and when the page is closed or reloaded (see main.ts and
 *   scenes/transition.ts), so scenes don't need to call save() themselves.
 */
import {
  deserialize,
  loadGame,
  PREVIOUS_KEY,
  saveGame,
  serialize,
  type LoadStatus,
} from './save';
import type { CharacterId } from '../data/characters';
import { planEvents } from './dailyEvents';
import { createRng } from './rng';
import { createNewGame, hasProgress, type GameState } from './state';
import { LocalStorageAdapter, type StorageAdapter } from './storage';

type Listener = (state: Readonly<GameState>) => void;

export class GameStore {
  private state: GameState = createNewGame();
  private readonly listeners = new Set<Listener>();
  private readonly storage: StorageAdapter;
  private status: LoadStatus | null = null;
  /** Another tab took over the save (tabGuard.ts): never write again. */
  private lockedOut = false;

  constructor(storage: StorageAdapter) {
    this.storage = storage;
  }

  /** Read the saved game (or start a new one). Call once, at boot. */
  load(): LoadStatus {
    const { state, status } = loadGame(this.storage);
    this.status = status;
    this.replace(state);
    return status;
  }

  /** How load() went, or null before it ran. */
  get loadStatus(): LoadStatus | null {
    return this.status;
  }

  /**
   * Write the current state to storage. Returns false if that failed.
   * Does nothing before load(): until then the state is an empty new game, and
   * leaving the page while it loads must not write that over the real save (R1).
   */
  save(): boolean {
    if (this.status === null || this.lockedOut) return false;
    return saveGame(this.storage, this.state);
  }

  /**
   * Stops all saving until the page is reloaded: another tab now plays this
   * save (see tabGuard.ts). The game keeps running; nothing it does is kept.
   */
  lockOut(): void {
    this.lockedOut = true;
  }

  get isLockedOut(): boolean {
    return this.lockedOut;
  }

  get(): Readonly<GameState> {
    return this.state;
  }

  /** Change the state, then tell every subscriber. */
  update(change: (state: GameState) => void): void {
    change(this.state);
    this.notify();
  }

  /** Swap in a whole new state (used by import and reset). */
  replace(state: GameState): void {
    // Days missing from the calendar (P8): a new game, or an older save.
    planEvents(state, createRng(Date.now() >>> 0));
    this.state = state;
    this.notify();
  }

  /**
   * New game (R1), as the chosen character: keeps the settings. The
   * old game is copied to PREVIOUS_KEY first; if that fails, nothing changes
   * and this returns false.
   */
  newGame(character: CharacterId): boolean {
    const old = this.state;
    if (this.lockedOut) return false;
    if (hasProgress(old) && !this.storage.save(PREVIOUS_KEY, serialize(old))) {
      return false;
    }
    this.replace({
      ...createNewGame(),
      character,
      settings: { ...old.settings },
    });
    this.save();
    return true;
  }

  /** The game New game replaced (R1), or null if none is kept or it can't be read. */
  previousGame(): GameState | null {
    const text = this.storage.load(PREVIOUS_KEY);
    return text === null ? null : deserialize(text);
  }

  /**
   * Brings back the game New game replaced, keeping today's settings. The
   * current game takes its place as the previous one, so this can be undone
   * the same way; one with no progress is simply dropped. Returns false, and
   * changes nothing, if there's no usable copy or the swap can't be written.
   */
  restorePrevious(): boolean {
    const previous = this.previousGame();
    if (!previous || this.lockedOut) return false;
    const current = this.state;
    if (!hasProgress(current)) {
      this.storage.clear(PREVIOUS_KEY);
    } else if (!this.storage.save(PREVIOUS_KEY, serialize(current))) {
      return false;
    }
    this.replace({ ...previous, settings: { ...current.settings } });
    this.save();
    return true;
  }

  /** Throw away all progress and start a new game, saved straight away. */
  reset(): void {
    this.replace(createNewGame());
    this.save();
  }

  /** Call `listener` on every change. Returns a function that unsubscribes. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) listener(this.state);
  }
}

/** The game's store, saving to the browser's localStorage. */
export const gameStore = new GameStore(new LocalStorageAdapter());
