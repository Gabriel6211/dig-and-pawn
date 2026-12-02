import Phaser from 'phaser';

/**
 * Runs `layout(width, height)` now and again whenever the game area is resized,
 * until the scene shuts down. Use it to position things (see layout.ts).
 *
 * A paused scene waits until it resumes (R1): many layouts restart the scene
 * for a new UI scale, and a restart would start it running under the pause
 * menu. Going fullscreen from Settings does exactly that.
 */
export function onLayout(
  scene: Phaser.Scene,
  layout: (width: number, height: number) => void,
): void {
  layout(scene.scale.width, scene.scale.height);
  let pending = false;
  const handler = () => {
    pending = scene.scene.isPaused();
    if (!pending) layout(scene.scale.width, scene.scale.height);
  };
  const onResume = () => {
    if (pending) handler();
  };
  scene.events.on(Phaser.Scenes.Events.RESUME, onResume);
  scene.scale.on(Phaser.Scale.Events.RESIZE, handler);
  // The scale manager belongs to the whole game, not the scene, so stop
  // listening on shutdown or this scene's old objects keep being moved.
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.scale.off(Phaser.Scale.Events.RESIZE, handler);
    scene.events.off(Phaser.Scenes.Events.RESUME, onResume);
  });
}
