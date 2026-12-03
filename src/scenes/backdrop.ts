import Phaser from 'phaser';
import { SceneKey } from './sceneKeys';

/** Texture key of the blurred screen behind the book, Detectors and the skill tree. */
const BACKDROP = 'blurred-backdrop';

/**
 * Takes a picture of the game as it is now and keeps it blurred, then calls
 * `done` (a frame later). Not if the scene stopped meanwhile; if it was paused,
 * once it resumes.
 * Shrinking a picture and stretching it back smoothly blurs it, on every
 * browser.
 */
export function captureBackdrop(scene: Phaser.Scene, done: () => void): void {
  // The tutorial's bubble (R2) belongs to this screen, not to what's next.
  const { scene: scenes } = scene;
  scenes.setVisible(false, SceneKey.Hint);
  scene.game.renderer.snapshot((picture) => {
    scenes.setVisible(true, SceneKey.Hint);
    const paused = scene.scene.isPaused();
    if (!scene.scene.isActive() && !paused) return;
    if (picture instanceof HTMLImageElement) setBackdrop(scene, picture);
    if (!paused) {
      done();
      return;
    }
    const { RESUME, SHUTDOWN } = Phaser.Scenes.Events;
    scene.events.once(RESUME, done);
    scene.events.once(SHUTDOWN, () => scene.events.off(RESUME, done));
  });
}

function setBackdrop(scene: Phaser.Scene, picture: HTMLImageElement): void {
  let source: HTMLImageElement | HTMLCanvasElement = picture;
  for (const part of [2, 4, 8, 4]) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(picture.width / part));
    canvas.height = Math.max(1, Math.ceil(picture.height / part));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    source = canvas;
  }
  if (scene.textures.exists(BACKDROP)) scene.textures.remove(BACKDROP);
  scene.textures
    .addCanvas(BACKDROP, source as HTMLCanvasElement)
    ?.setFilter(Phaser.Textures.FilterMode.LINEAR);
}

/** The backdrop image, if there is one (see captureBackdrop). */
export function addBackdrop(
  scene: Phaser.Scene,
): Phaser.GameObjects.Image | null {
  return scene.textures.exists(BACKDROP)
    ? scene.add.image(0, 0, BACKDROP).setOrigin(0)
    : null;
}
