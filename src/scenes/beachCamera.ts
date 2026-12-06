import Phaser from 'phaser';
import { beachZoom } from '../systems/scaling';
import { onLayout } from './resize';

/**
 * Makes the beach bigger on phones (M1), and returns the current zoom.
 *
 * The whole game shares one canvas zoom that must fit the 960x540 design, so
 * on a phone every game pixel is a third of a CSS pixel and the player is
 * tiny. The Run scene's main camera zooms in by a whole number (beachZoom),
 * which keeps pixels square. Desktop and tablets stay at 1.
 *
 * A camera's zoom also scales things pinned to the screen (scrollFactor 0:
 * the timer, the bag, End run, the found-item card). So while zoomed, a
 * second camera with no zoom draws those, and the main camera skips them.
 * Which camera draws what is sorted again every frame, because the HUD
 * rebuilds some of its parts (End run on resize, the card on each find).
 */
export function installBeachZoom(scene: Phaser.Scene): () => number {
  const main = scene.cameras.main;
  let hud: Phaser.Cameras.Scene2D.Camera | null = null;

  const pinned = (object: Phaser.GameObjects.GameObject) =>
    (object as unknown as { scrollFactorX?: number }).scrollFactorX === 0;
  const sort = () => {
    if (!hud) return;
    for (const object of scene.children.list) {
      object.cameraFilter = pinned(object) ? main.id : hud.id;
    }
  };

  onLayout(scene, (width, height) => {
    const zoom = beachZoom(scene.scale.zoom);
    main.setZoom(zoom);
    if (zoom > 1 && !hud) {
      hud = scene.cameras.add(0, 0, width, height, false, 'hud');
    } else if (zoom === 1 && hud) {
      scene.cameras.remove(hud);
      hud = null;
      for (const object of scene.children.list) object.cameraFilter = 0;
    }
    hud?.setSize(width, height);
  });
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, sort);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.PRE_RENDER, sort);
    if (hud) scene.cameras.remove(hud);
    hud = null;
  });
  return () => main.zoom;
}
