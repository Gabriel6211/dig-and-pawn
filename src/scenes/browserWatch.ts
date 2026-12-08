import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { LocalStorageAdapter } from '../systems/storage';
import { claimSave, newTabId, takenByOtherTab } from '../systems/tabGuard';
import { isTouchDevice, needsRotate } from '../ui/touch';
import { togglePause } from './PauseScene';
import { SceneKey } from './sceneKeys';

/**
 * What the browser does around the game, mostly for phones and tablets (M1).
 * main.ts calls this once.
 *
 * - Held upright on a touch device: pause the game as P would (a run, a
 *   shop day), and cover it with the Rotate screen until it's turned sideways.
 * - Hidden (another tab or app, the screen locked): save, and pause a run so
 *   the player comes back to the pause menu, not to a clock already running.
 *   Phaser stops its own loop while the page is hidden, but iOS often skips
 *   'pagehide' when switching apps, so the save can't wait for that.
 * - iPhone audio: after an app switch or a call, iOS can leave the sound
 *   "interrupted"; it's resumed when the page shows and on the next touch.
 * - No browser menu on the canvas: not the long-press one by touch, and not
 *   the right-click one. While that menu is open the page misses key-ups, so
 *   a walk key let go then stayed held and the player ran off on his own.
 *   No pinch zoom on iOS either (it ignores the viewport tag's no-zoom;
 *   style.css does the rest).
 * - Another tab of the game: the newest one owns the save, the older ones
 *   stop saving and say so (systems/tabGuard.ts).
 */
export function watchBrowser(game: Phaser.Game): void {
  watchOtherTabs(game);

  const checkOrientation = () => {
    const { width, height } = document.documentElement.getBoundingClientRect();
    const upright = needsRotate(width, height, isTouchDevice());
    // Paused counts too: a paused scene is still drawn.
    const showing =
      game.scene.isActive(SceneKey.Rotate) ||
      game.scene.isPaused(SceneKey.Rotate);
    if (upright && !showing) {
      pauseGame(game);
      game.scene.start(SceneKey.Rotate);
    } else if (!upright && showing) {
      game.scene.stop(SceneKey.Rotate);
    }
  };
  game.events.once(Phaser.Core.Events.READY, checkOrientation);
  window.addEventListener('resize', checkOrientation);
  window.addEventListener('orientationchange', checkOrientation);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      gameStore.save();
      pauseRun(game);
    } else {
      resumeAudio(game);
    }
  });
  window.addEventListener('pointerdown', () => resumeAudio(game), {
    capture: true,
    passive: true,
  });

  game.canvas.addEventListener('contextmenu', (event) =>
    event.preventDefault(),
  );
  // Safari's own pinch event; preventing it stops the page zooming.
  document.addEventListener('gesturestart', (event) => event.preventDefault());
}

/**
 * Claims the save for this tab, and steps aside for good when a newer tab
 * claims it or saves: no more saving, everything paused under the "Open in
 * another tab" screen. The 'storage' event only reaches the OTHER tabs.
 */
function watchOtherTabs(game: Phaser.Game): void {
  const tabId = newTabId();
  claimSave(new LocalStorageAdapter(), tabId);
  window.addEventListener('storage', (event) => {
    if (gameStore.isLockedOut || !takenByOtherTab(event, tabId)) return;
    if (!isLocalStorage(event.storageArea)) return; // sessionStorage: not ours
    gameStore.lockOut();
    for (const scene of game.scene.getScenes(true)) {
      if (scene.scene.key !== SceneKey.Rotate) scene.scene.pause();
    }
    game.sound.pauseAll();
    game.scene.start(SceneKey.OtherTab);
  });
}

function isLocalStorage(area: Storage | null): boolean {
  try {
    return area === window.localStorage;
  } catch {
    return false; // localStorage blocked: no save to share anyway
  }
}

/**
 * Opens the pause menu over a run that's being played. Only a run: coming
 * back from another tab to a pause menu over the shop would just be in the way.
 */
function pauseRun(game: Phaser.Game): void {
  if (game.scene.isActive(SceneKey.Run)) pauseGame(game);
}

/** Opens the pause menu, as P does, wherever the HUD is (Shop on). */
function pauseGame(game: Phaser.Game): void {
  if (
    game.scene.isActive(SceneKey.UI) &&
    !game.scene.isActive(SceneKey.Pause)
  ) {
    togglePause(game.scene.getScene(SceneKey.UI));
  }
}

/** Wakes Web Audio up again if iOS suspended or interrupted it. */
function resumeAudio(game: Phaser.Game): void {
  if (document.visibilityState !== 'visible') return;
  const sound = game.sound;
  if (sound.locked || !(sound instanceof Phaser.Sound.WebAudioSoundManager)) {
    return; // not unlocked by a first tap yet: Phaser does that itself
  }
  // 'interrupted' is Safari's own state; TypeScript only knows the standard ones.
  const state: string = sound.context.state;
  if (state === 'suspended' || state === 'interrupted') {
    void sound.context.resume().catch(() => undefined);
  }
}
