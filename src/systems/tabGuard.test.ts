import { describe, expect, it } from 'vitest';
import { GameStore } from './gameStore';
import { BACKUP_KEY, SAVE_KEY, PREVIOUS_KEY } from './save';
import { MemoryStorageAdapter } from './storage';
import { claimSave, newTabId, TAB_KEY, takenByOtherTab } from './tabGuard';

describe('takenByOtherTab', () => {
  const me = 'tab-a';

  it('stops this tab when another one opens', () => {
    expect(takenByOtherTab({ key: TAB_KEY, newValue: 'tab-b' }, me)).toBe(true);
  });

  it('stops this tab when another one saves', () => {
    expect(takenByOtherTab({ key: SAVE_KEY, newValue: '{}' }, me)).toBe(true);
    expect(takenByOtherTab({ key: null, newValue: null }, me)).toBe(true);
  });

  it('ignores its own id and other keys', () => {
    expect(takenByOtherTab({ key: TAB_KEY, newValue: me }, me)).toBe(false);
    for (const key of [PREVIOUS_KEY, BACKUP_KEY, 'something-else']) {
      expect(takenByOtherTab({ key, newValue: 'x' }, me)).toBe(false);
    }
  });
});

describe('claimSave', () => {
  it('writes a fresh id under the tab key', () => {
    const storage = new MemoryStorageAdapter();
    const a = newTabId();
    const b = newTabId();
    expect(a).not.toBe(b);
    claimSave(storage, a);
    expect(storage.load(TAB_KEY)).toBe(a);
  });
});

describe('a locked-out game store', () => {
  it('never writes again, so it cannot overwrite the newer tab', () => {
    const storage = new MemoryStorageAdapter();
    const store = new GameStore(storage);
    store.load();
    store.update((s) => {
      s.money = 50;
    });
    expect(store.save()).toBe(true);
    storage.save(SAVE_KEY, 'the other tab'); // the newer tab saved
    store.lockOut();
    store.update((s) => {
      s.money = 999;
    });
    expect(store.save()).toBe(false);
    store.reset();
    expect(storage.load(SAVE_KEY)).toBe('the other tab');
    expect(store.isLockedOut).toBe(true);
  });
});
