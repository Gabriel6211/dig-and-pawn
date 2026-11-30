import Phaser from 'phaser';

/**
 * Runs `layout(width, height)` now and again whenever the game area is resized,
 * until the scene shuts down. Use it to position things (see layout.ts).
 */
export function onLayout(
  scene: Phaser.Scene,
  layout: (width: number, height: number) => void,
): void {
  layout(scene.scale.width, scene.scale.height);
  const handler = (size: Phaser.Structs.Size) =>
    layout(size.width, size.height);
  scene.scale.on(Phaser.Scale.Events.RESIZE, handler);
  // The scale manager belongs to the whole game, not the scene, so stop
  // listening on shutdown or this scene's old objects keep being moved.
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
    scene.scale.off(Phaser.Scale.Events.RESIZE, handler),
  );
}
