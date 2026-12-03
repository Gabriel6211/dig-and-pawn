import Phaser from 'phaser';

/** Texture key of the blurred screen behind the book and Detectors. */
const BACKDROP = 'blurred-backdrop';

/**
 * Takes a picture of the game as it is now and keeps it blurred, then calls
 * `done` (a frame later), unless the scene stopped or paused meanwhile.
 * Shrinking a picture and stretching it back smoothly blurs it, on every
 * browser.
 */
export function captureBackdrop(scene: Phaser.Scene, done: () => void): void {
  scene.game.renderer.snapshot((picture) => {
    if (!scene.scene.isActive()) return;
    if (picture instanceof HTMLImageElement) setBackdrop(scene, picture);
    done();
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
