import { CALENDAR_DAYS } from '../data/balance';
import { describe, expect, it, vi } from 'vitest';
import { GameStore } from './gameStore';
import {
  BACKUP_KEY,
  deserialize,
  PREVIOUS_KEY,
  SAVE_KEY,
  serialize,
} from './save';
import { createNewGame, hasProgress, type GameState } from './state';
import { MemoryStorageAdapter } from './storage';

vi.spyOn(console, 'warn').mockImplementation(() => {});

function played(): GameState {
  const game = createNewGame();
  return {
    ...game,
    money: 840,
    day: 12,
    upcomingEvents: Array(CALENDAR_DAYS - 1).fill(null), // all planned (P8)
    settings: { ...game.settings, musicVolume: 0.2, reduceMotion: true },
  };
}

function loadedStore() {
  const storage = new MemoryStorageAdapter();
  storage.save(SAVE_KEY, serialize(played()));
  const store = new GameStore(storage);
  store.load();
  return { storage, store };
}

describe('save safety (R1)', () => {
  it('never writes before the save has loaded', () => {
    const storage = new MemoryStorageAdapter();
    const text = serialize(played());
    storage.save(SAVE_KEY, text);
    const store = new GameStore(storage);
    expect(store.save()).toBe(false);
    expect(storage.load(SAVE_KEY)).toBe(text);
    store.load();
    expect(store.save()).toBe(true);
  });

  it('keeps settings and a copy of the old game on New game', () => {
    const { storage, store } = loadedStore();
    expect(store.newGame('female')).toBe(true);
    expect(store.get()).toEqual({
      ...createNewGame(),
      character: 'female',
      upcomingEvents: store.get().upcomingEvents, // random (P8)
      settings: played().settings,
    });
    expect(deserialize(storage.load(PREVIOUS_KEY)!)).toEqual(played());
    expect(deserialize(storage.load(SAVE_KEY)!)).toEqual(store.get());
  });

  it('changes nothing when the old game cannot be copied', () => {
    const { storage, store } = loadedStore();
    const write = storage.save.bind(storage);
    storage.save = (key, data) => key !== PREVIOUS_KEY && write(key, data);
    expect(store.newGame('female')).toBe(false);
    expect(store.get()).toEqual(played());
    expect(deserialize(storage.load(SAVE_KEY)!)).toEqual(played());
  });

  it('restores the previous game, keeping settings, and keeps this one', () => {
    const { storage, store } = loadedStore();
    store.newGame('female');
    store.update((s) => {
      s.money = 7; // some progress in the new game
      s.settings.muted = true;
    });
    const newer = structuredClone(store.get());
    expect(store.previousGame()).toEqual(played());
    expect(store.restorePrevious()).toBe(true);
    const restored = { ...played(), settings: newer.settings };
    expect(store.get()).toEqual(restored);
    expect(deserialize(storage.load(SAVE_KEY)!)).toEqual(restored);
    expect(store.previousGame()).toEqual(newer);
  });

  it('drops a new game with no progress instead of keeping it', () => {
    const { storage, store } = loadedStore();
    store.newGame('female');
    expect(store.restorePrevious()).toBe(true);
    expect(store.get()).toEqual(played());
    expect(storage.load(PREVIOUS_KEY)).toBeNull();
    expect(store.restorePrevious()).toBe(false);
  });

  it('changes nothing without a usable previous game', () => {
    const { storage, store } = loadedStore();
    expect(store.restorePrevious()).toBe(false);
    storage.save(PREVIOUS_KEY, 'not a save');
    expect(store.previousGame()).toBeNull();
    expect(store.restorePrevious()).toBe(false);
    expect(store.get()).toEqual(played());
  });

  it('does not replace the copy with an empty game', () => {
    const { storage, store } = loadedStore();
    store.newGame('female');
    store.newGame('female');
    expect(deserialize(storage.load(PREVIOUS_KEY)!)).toEqual(played());
  });

  it('reports an unreadable save and keeps it', () => {
    const storage = new MemoryStorageAdapter();
    storage.save(SAVE_KEY, 'garbage');
    const store = new GameStore(storage);
    expect(store.loadStatus).toBeNull();
    store.load();
    expect(store.loadStatus).toBe('recovered');
    expect(storage.load(BACKUP_KEY)).toBe('garbage');
  });
});

describe('hasProgress', () => {
  it('ignores settings, also after a save and load', () => {
    const game = createNewGame();
    game.settings.muted = true;
    expect(hasProgress(game)).toBe(false);
    expect(hasProgress(deserialize(serialize(game))!)).toBe(false);
  });

  it('sees money, days and finds', () => {
    expect(hasProgress(played())).toBe(true);
    expect(hasProgress({ ...createNewGame(), day: 2 })).toBe(true);
    const game = createNewGame();
    game.stats.runs = 1;
    expect(hasProgress(game)).toBe(true);
    const book = { ...createNewGame(), discovered: { anything: null } };
    expect(hasProgress(book)).toBe(true);
  });
});
