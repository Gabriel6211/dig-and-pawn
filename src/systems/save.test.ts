import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_MUSIC_VOLUME, DEFAULT_SFX_VOLUME } from './audioSettings';
import { GameStore } from './gameStore';
import {
  BACKUP_KEY,
  exportSave,
  importSave,
  loadGame,
  migrate,
  MIGRATIONS,
  REMOVED_UPGRADE_COSTS,
  runMigrations,
  SAVE_KEY,
  saveGame,
  type Migration,
} from './save';
import { UPGRADES } from '../data/upgrades';
import { createNewGame, SAVE_VERSION, type GameState } from './state';
import { MemoryStorageAdapter, type StorageAdapter } from './storage';

/** A game with some progress in every field, so round-trips check them all. */
function playedGame(): GameState {
  const item = {
    uid: 'i1',
    defId: 'bottle-cap',
    condition: 80,
    foundAt: 'beach',
    foundDay: 2,
  };
  return {
    ...createNewGame(),
    money: 1234,
    day: 5,
    backroom: [item],
    displaySlots: [{ item: { ...item, uid: 'i2' }, price: 40 }, null, null],
    discovered: { 'bottle-cap': 80, penny: null },
    bagSize: 8,
    purchasedUpgradeIds: ['bag-1'],
    ownedDetectorIds: ['rusty', 'deep'],
    equippedDetectorId: 'deep',
    unlockedLocationIds: ['beach', 'park'],
    stats: { runs: 4, itemsFound: 9, totalEarned: 2000, totalTips: 35 },
    shopGoal: {
      day: 5,
      status: 'accepted',
      kind: 'earn',
      target: 120,
      progress: 40,
    },
    perkPoints: { goodName: 3, wordOfMouth: 1 },
    onboarding: { seen: ['run-walk'], skipped: true },
    settings: {
      muted: true,
      musicVolume: 0.3,
      sfxVolume: 1,
      reduceMotion: false,
      confirmPurchases: false,
      language: 'es',
      storageSort: 'rarity',
    },
  };
}

// Silence the expected "[save] ..." warnings in test output.
vi.spyOn(console, 'warn').mockImplementation(() => {});

describe('save and load', () => {
  it('starts a new game when there is no save', () => {
    const { state, status } = loadGame(new MemoryStorageAdapter());
    expect(status).toBe('new');
    expect(state).toEqual(createNewGame());
  });

  it('gets back exactly what was saved', () => {
    const storage = new MemoryStorageAdapter();
    expect(saveGame(storage, playedGame())).toBe(true);
    const { state, status } = loadGame(storage);
    expect(status).toBe('loaded');
    expect(state).toEqual(playedGame());
  });

  it('round-trips through the game store', () => {
    const storage = new MemoryStorageAdapter();
    const first = new GameStore(storage);
    first.load();
    first.update((s) => {
      s.money += 500;
    });
    first.save();

    const second = new GameStore(storage);
    expect(second.load()).toBe('loaded');
    expect(second.get().money).toBe(500);
  });
});

describe('migration', () => {
  it('loads a version 1 save', () => {
    const v1 = { ...playedGame(), version: 1 };
    expect(migrate(v1)).toEqual(playedGame());
  });

  it('fills fields missing from an older save with new-game values', () => {
    const v1 = { version: 1, money: 50, stats: { runs: 3 } };
    expect(migrate(v1)).toEqual({
      ...createNewGame(),
      money: 50,
      onboarding: { seen: [], skipped: true }, // a game under way (R2)
      stats: { ...createNewGame().stats, runs: 3 },
    });
  });

  it('runs every step from the save version up to the target', () => {
    const steps: Record<number, Migration> = {
      1: (save) => ({ ...save, coins: save.money }),
      2: (save) => ({ ...save, gems: 0 }),
    };
    expect(runMigrations({ version: 1, money: 7 }, steps, 3)).toEqual({
      version: 3,
      money: 7,
      coins: 7,
      gems: 0,
    });
    // A version 2 save only needs the second step.
    expect(runMigrations({ version: 2, money: 7 }, steps, 3)).toEqual({
      version: 3,
      money: 7,
      gems: 0,
    });
  });

  it('v1 -> v2 (C8) adds an empty price notebook and an unused shop day', () => {
    const v1 = { ...playedGame(), version: 1 } as Record<string, unknown>;
    delete v1.priceBook;
    delete v1.lastShopDay;
    const state = migrate(v1);
    expect(state?.priceBook).toEqual({});
    expect(state?.lastShopDay).toBe(0);
  });

  it('v2 -> v3 (A8) adds default volumes and keeps the other settings', () => {
    const v2 = {
      ...playedGame(),
      version: 2,
      settings: { muted: true, reduceMotion: true },
    };
    expect(migrate(v2)?.settings).toEqual({
      muted: true,
      musicVolume: DEFAULT_MUSIC_VOLUME,
      sfxVolume: DEFAULT_SFX_VOLUME,
      reduceMotion: true,
      confirmPurchases: true, // newer saves without it ask too
      language: null,
      storageSort: 'newest',
    });
  });

  it('v3 -> v4 (P2) gives an old save the starting detector', () => {
    const v3 = { ...playedGame(), version: 3 } as Record<string, unknown>;
    delete v3.ownedDetectorIds;
    delete v3.equippedDetectorId;
    const state = migrate(v3);
    expect(state?.ownedDetectorIds).toEqual(['rusty']);
    expect(state?.equippedDetectorId).toBe('rusty');
  });

  it('v4 -> v5 (E3) loads shelf items without look counters', () => {
    const base = playedGame();
    const v4 = {
      ...base,
      version: 4,
      displaySlots: [{ item: base.backroom[0], price: 40 }, null, null],
    };
    expect(migrate(v4)?.displaySlots[0]).toEqual({
      item: base.backroom[0],
      price: 40,
    });
  });

  it('keeps shelf look and pass counters (E3) through a save and load', () => {
    const base = playedGame();
    const game = {
      ...base,
      displaySlots: [
        { item: base.backroom[0], price: 40, looks: 3, passes: 2 },
        null,
        null,
      ],
    };
    expect(migrate(JSON.parse(JSON.stringify(game)))).toEqual(game);
  });

  it('rejects a shelf item whose look counter is not a number', () => {
    const base = playedGame();
    const game = {
      ...base,
      displaySlots: [{ item: base.backroom[0], price: 40, looks: 'lots' }],
    };
    expect(migrate(JSON.parse(JSON.stringify(game)))).toBeNull();
  });

  it('v5 -> v6 (E7) starts an old save with no tips', () => {
    const v5 = { ...playedGame(), version: 5 } as Record<string, unknown>;
    v5.stats = { runs: 4, itemsFound: 9, totalEarned: 2000 };
    const state = migrate(v5);
    expect(state?.stats).toEqual({
      runs: 4,
      itemsFound: 9,
      totalEarned: 2000,
      totalTips: 0,
    });
  });

  it('v6 -> v7 (P6) works out what an old save has found', () => {
    const v6 = { ...playedGame(), version: 6 } as Record<string, unknown>;
    delete v6.discovered;
    v6.priceBook = { quarter: { sold: 1 }, 'bottle-cap': { lastPrice: 1 } };
    const state = migrate(v6);
    expect(state?.discovered).toEqual({ 'bottle-cap': 80, quarter: null });
  });

  it('drops unknown detectors and never equips one that is not owned', () => {
    const save = {
      ...playedGame(),
      ownedDetectorIds: ['deep', 'gone', 'deep'],
      equippedDetectorId: 'pro',
    };
    const state = migrate(save);
    expect(state?.ownedDetectorIds).toEqual(['rusty', 'deep']);
    expect(state?.equippedDetectorId).toBe('rusty');
  });

  it('keeps the chosen volumes through a save and load', () => {
    const game = playedGame();
    expect(migrate(JSON.parse(JSON.stringify(game)))?.settings).toEqual(
      game.settings,
    );
  });

  it('drops a language it does not know and keeps the rest of the save', () => {
    const game = {
      ...playedGame(),
      settings: { ...playedGame().settings, language: 'xx' },
    };
    const state = migrate(JSON.parse(JSON.stringify(game)));
    expect(state?.settings.language).toBeNull();
    expect(state?.money).toBe(1234);
  });

  it('snaps a stored volume outside 0–1 back into range', () => {
    const game = {
      ...playedGame(),
      settings: { ...playedGame().settings, musicVolume: 3, sfxVolume: -1 },
    };
    const settings = migrate(JSON.parse(JSON.stringify(game)))?.settings;
    expect(settings?.musicVolume).toBe(1);
    expect(settings?.sfxVolume).toBe(0);
  });

  it('keeps the price notebook through a save and load', () => {
    const game = {
      ...playedGame(),
      priceBook: {
        'gold-chain': { fairMin: 0.9, fairMax: 1.05, lastPrice: 104 },
      },
      lastShopDay: 3,
    };
    expect(migrate(JSON.parse(JSON.stringify(game)))).toEqual(game);
  });

  it('drops old price notes that disagree with the reaction rules', () => {
    const game = {
      ...playedGame(),
      priceBook: {
        'gold-chain': { fairMin: 1.09, fairMax: 1.09, priceyMin: 1.09 },
      },
    };
    expect(migrate(JSON.parse(JSON.stringify(game)))?.priceBook).toEqual({
      'gold-chain': { fairMin: 1.09, fairMax: 1.09 },
    });
  });

  it('keeps appraised items and sale counts (E5) through a save and load', () => {
    const base = playedGame();
    const game = {
      ...base,
      backroom: [{ ...base.backroom[0], appraised: true }],
      priceBook: { 'gold-chain': { fairMin: 1, fairMax: 1, sold: 3 } },
    };
    expect(migrate(JSON.parse(JSON.stringify(game)))).toEqual(game);
  });

  it('rejects an item whose appraised flag is not true or false', () => {
    const base = playedGame();
    const game = {
      ...base,
      backroom: [{ ...base.backroom[0], appraised: 'yes' }],
    };
    expect(migrate(JSON.parse(JSON.stringify(game)))).toBeNull();
  });

  it('v10 -> v11 (C8) sorts an old save newest first, keeping its settings', () => {
    const v10Settings: Partial<GameState['settings']> = {
      ...playedGame().settings,
    };
    delete v10Settings.storageSort;
    const v10 = { ...playedGame(), version: 10, settings: v10Settings };
    expect(MIGRATIONS[10](v10).settings).toEqual({
      ...v10Settings,
      storageSort: 'newest',
    });
    expect(migrate(v10)?.settings).toEqual({
      ...v10Settings,
      storageSort: 'newest',
    });
    // A v10 save with no settings at all still loads, with new-game ones.
    const bare = { ...playedGame(), version: 10, settings: undefined };
    expect(migrate(bare)?.settings.storageSort).toBe('newest');
  });

  it('v11 -> v12 (E11) refunds Appraisal and drops its levels', () => {
    const game = playedGame();
    const v11 = {
      ...game,
      version: 11,
      money: 100,
      purchasedUpgradeIds: ['bag-1', 'appraisal-1', 'appraisal-2'],
    };
    expect(MIGRATIONS[11](v11)).toMatchObject({
      money: 100 + 60 + 210,
      purchasedUpgradeIds: ['bag-1'],
    });
    const loaded = migrate(v11);
    expect(loaded?.money).toBe(370);
    expect(loaded?.purchasedUpgradeIds).toEqual(['bag-1']);
    // Without Appraisal nothing changes.
    expect(MIGRATIONS[11]({ ...v11, purchasedUpgradeIds: ['bag-1'] })).toEqual({
      ...v11,
      purchasedUpgradeIds: ['bag-1'],
    });
  });

  it("keeps a notebook page's last sale price (E11)", () => {
    const game = playedGame();
    game.priceBook['gold-chain'] = { sold: 2, lastSold: 85 };
    expect(migrate(JSON.parse(JSON.stringify(game)))?.priceBook).toMatchObject({
      'gold-chain': { sold: 2, lastSold: 85 },
    });
  });

  it('v12 -> v13 (P10) refunds Velvet Displays and the Glass Cabinet', () => {
    const v12 = {
      ...playedGame(),
      version: 12,
      money: 100,
      purchasedUpgradeIds: [
        'shelf-1',
        'velvet-1',
        'velvet-2',
        'shelf-2',
        'cabinet-1',
      ],
    };
    const loaded = migrate(v12);
    expect(loaded?.money).toBe(100 + 280 + 620 + 760);
    expect(loaded?.purchasedUpgradeIds).toEqual(['shelf-1', 'shelf-2']);
    // Nothing removed, nothing refunded.
    const plain = { ...v12, purchasedUpgradeIds: ['bag-1'] };
    expect(migrate(plain)?.money).toBe(100);
    expect(migrate(plain)?.purchasedUpgradeIds).toEqual(['bag-1']);
  });

  it('every refunded upgrade is gone from the tree', () => {
    for (const id of Object.keys(REMOVED_UPGRADE_COSTS)) {
      expect(UPGRADES.some((u) => u.id === id)).toBe(false);
    }
  });

  it('keeps the storage sort through a save and load', () => {
    const storage = new MemoryStorageAdapter();
    saveGame(storage, playedGame());
    expect(loadGame(storage).state.settings.storageSort).toBe('rarity');
  });

  it('drops a storage sort it does not know and keeps the rest of the save', () => {
    const game = playedGame();
    const odd = {
      ...game,
      settings: { ...game.settings, storageSort: 'price' },
    };
    expect(migrate(odd)).toEqual({
      ...game,
      settings: { ...game.settings, storageSort: 'newest' },
    });
  });

  it('v11 -> v12 (E9) gives an old save no goal and no perk points', () => {
    const v11: Partial<GameState> = { ...playedGame(), version: 11 };
    delete v11.shopGoal;
    delete v11.perkPoints;
    expect(migrate(v11)).toEqual({
      ...playedGame(),
      shopGoal: null,
      perkPoints: {},
    });
  });

  it('keeps the shop goal and perk points through a save and load', () => {
    const storage = new MemoryStorageAdapter();
    saveGame(storage, playedGame());
    const { state } = loadGame(storage);
    expect(state.shopGoal).toEqual(playedGame().shopGoal);
    expect(state.perkPoints).toEqual(playedGame().perkPoints);
  });

  it('drops a goal or perks it does not know and keeps the rest of the save', () => {
    const game = playedGame();
    const odd = {
      ...game,
      shopGoal: { ...game.shopGoal, kind: 'juggle' },
      perkPoints: { goodName: 3, wordOfMouth: 1, luck: 4, collectors: -1 },
    };
    expect(migrate(odd)).toEqual({ ...game, shopGoal: null });
  });

  it('rejects a save with no way to migrate it', () => {
    expect(runMigrations({ version: 1 }, {}, 2)).toBeNull();
  });
});

describe('a broken save falls back to a new game', () => {
  const broken: [string, string][] = [
    ['invalid JSON', '{"money": 12'],
    ['not an object', '"hello"'],
    ['null', 'null'],
    ['an array', '[1, 2]'],
    ['no version', '{"money": 10}'],
    ['a version from a newer game', JSON.stringify({ version: 999 })],
    ['a wrong field type', JSON.stringify({ version: 1, money: 'lots' })],
    ['a non-finite number', '{"version": 1, "money": 1e999}'],
    ['a bad item', JSON.stringify({ version: 1, backroom: [{ uid: 'x' }] })],
    [
      'a bad price note',
      JSON.stringify({ version: 2, priceBook: { ring: { fairMin: 'x' } } }),
    ],
    [
      'an unknown price note field',
      JSON.stringify({ version: 2, priceBook: { ring: { guess: 1 } } }),
    ],
  ];

  it.each(broken)('%s', (_name, text) => {
    const storage = new MemoryStorageAdapter();
    storage.save(SAVE_KEY, text);
    const { state, status } = loadGame(storage);
    expect(status).toBe('recovered');
    expect(state).toEqual(createNewGame());
    // The broken text is kept, not lost.
    expect(storage.load(BACKUP_KEY)).toBe(text);
  });

  it('keeps working when storage fails', () => {
    const failing: StorageAdapter = {
      load: () => null,
      save: () => false,
      clear: () => {},
    };
    const store = new GameStore(failing);
    expect(store.load()).toBe('new');
    expect(store.save()).toBe(false);
  });
});

describe('export and import', () => {
  it('imports what it exported', () => {
    const code = exportSave(playedGame());
    expect(code).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(importSave(code)).toEqual(playedGame());
  });

  it('copes with non-ASCII text and surrounding whitespace', () => {
    const game = { ...createNewGame(), unlockedLocationIds: ['plage-été'] };
    expect(importSave(`  ${exportSave(game)}\n`)).toEqual(game);
  });

  it.each(['', 'not base64!!', btoa('{"money": 5}'), btoa('garbage')])(
    'rejects %j',
    (code) => {
      expect(importSave(code)).toBeNull();
    },
  );
});

describe('game store', () => {
  it('tells subscribers about changes until they unsubscribe', () => {
    const store = new GameStore(new MemoryStorageAdapter());
    const seen: number[] = [];
    const unsubscribe = store.subscribe((s) => seen.push(s.money));
    store.update((s) => {
      s.money = 10;
    });
    unsubscribe();
    store.update((s) => {
      s.money = 20;
    });
    expect(seen).toEqual([10]);
  });

  it('reset starts a new game and saves it', () => {
    const storage = new MemoryStorageAdapter();
    const store = new GameStore(storage);
    store.load(); // it only saves after loading
    store.replace(playedGame());
    store.save();
    store.reset();
    const fresh = {
      ...createNewGame(),
      upcomingEvents: store.get().upcomingEvents, // random (P8)
    };
    expect(store.get()).toEqual(fresh);
    expect(loadGame(storage).state).toEqual(fresh);
  });

  it('keeps the chosen character, and gives older saves the default', () => {
    const game = { ...createNewGame(), character: 'female' as const };
    expect(migrate(game)?.character).toBe('female');
    const old = { ...game, version: 9, character: undefined };
    expect(migrate(old)?.character).toBe('male');
    expect(migrate({ ...game, character: 'robot' })?.character).toBe('male');
  });

  it('new games use the current save version', () => {
    expect(createNewGame().version).toBe(SAVE_VERSION);
  });
});
