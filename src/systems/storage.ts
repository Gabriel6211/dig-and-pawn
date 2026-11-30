/**
 * Where save data physically goes. The game only talks to this interface, so
 * a future desktop (Electron/Steam) build can write to a file instead of the
 * browser's localStorage without touching any game code.
 *
 * Saves are stored as strings under a key; save.ts decides what's in them.
 */
export interface StorageAdapter {
  /** The stored string, or null if there is none (or it can't be read). */
  load(key: string): string | null;
  /** Returns false if the write failed (storage full, blocked, ...). */
  save(key: string, data: string): boolean;
  clear(key: string): void;
}

/**
 * Browser storage. Every call is wrapped in try/catch: localStorage can throw
 * when it's disabled (some privacy settings), full, or blocked in an iframe.
 * A failed save must never crash the game.
 */
export class LocalStorageAdapter implements StorageAdapter {
  load(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      console.warn('[save] could not read localStorage', error);
      return null;
    }
  }

  save(key: string, data: string): boolean {
    try {
      window.localStorage.setItem(key, data);
      return true;
    } catch (error) {
      console.warn('[save] could not write localStorage', error);
      return false;
    }
  }

  clear(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      console.warn('[save] could not clear localStorage', error);
    }
  }
}

/** Keeps saves in memory only. Used by tests. */
export class MemoryStorageAdapter implements StorageAdapter {
  readonly data = new Map<string, string>();

  load(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  save(key: string, data: string): boolean {
    this.data.set(key, data);
    return true;
  }

  clear(key: string): void {
    this.data.delete(key);
  }
}
