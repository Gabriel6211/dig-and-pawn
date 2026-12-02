import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import type { SceneKey } from './sceneKeys';

/** How long each half of a transition takes (fade out, then fade in). */
const FADE_MS = 200;

/** Scenes that are currently fading out, so a second click is ignored. */
const leaving = new WeakSet<Phaser.Scene>();

/** Call at the end of create(): the scene appears from black. */
export function fadeIn(scene: Phaser.Scene): void {
  scene.cameras.main.fadeIn(FADE_MS, 0, 0, 0);
}

/**
 * Fade this scene to black, then switch to another scene (passing `data` to
 * its init()). Clicks and key presses during the fade do nothing, so a
 * double-click can't start two transitions.
 *
 * Only this scene's camera fades: overlays like the HUD stay visible.
 *
 * Every scene change autosaves, since all of them come through here.
 */
export function fadeTo(
  scene: Phaser.Scene,
  key: SceneKey,
  // Not undefined: Phaser would then hand the scene its previous data again.
  data: object = {},
): void {
  if (leaving.has(scene)) return;
  leaving.add(scene);
  gameStore.save();
  // Phaser reuses the same scene object next time it starts, so clear the flag
  // when this run of the scene ends.
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => leaving.delete(scene));

  const camera = scene.cameras.main;
  camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () =>
    scene.scene.start(key, data),
  );
  camera.fadeOut(FADE_MS, 0, 0, 0);
}
