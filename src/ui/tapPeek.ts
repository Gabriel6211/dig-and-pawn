import Phaser from 'phaser';
import { peekTap } from './gestures';

/**
 * The tap rule for one screen's hover details (M3). The mouse is left alone:
 * its hover shows the details and a click confirms, as before. With touch:
 * - `tap(pointer, key)` from the thing's pointerdown or pointerup: the first
 *   tap shows its details, the second confirms (tap returns true);
 * - a touch anywhere that isn't one of `zone()`'s objects closes the details;
 * - `hovers(pointer)` tells hover handlers to ignore touch: Phaser fires over
 *   when a finger lands and out when it lifts, which would hide the details
 *   again straight away.
 *
 * `show(key)` shows one thing's details, or none for null.
 */
export class TapPeek<K> {
  private shown: K | null = null;
  private readonly zones = new Set<Phaser.GameObjects.GameObject>();

  private readonly show: (key: K | null) => void;

  constructor(scene: Phaser.Scene, show: (key: K | null) => void) {
    this.show = show;
    // The scene's pointerdown comes after the objects' own, with what was hit.
    const onDown = (
      pointer: Phaser.Input.Pointer,
      hit: Phaser.GameObjects.GameObject[],
    ) => {
      if (pointer.wasTouch && !hit.some((object) => this.zones.has(object)))
        this.close();
    };
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, onDown);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      scene.input.off(Phaser.Input.Events.POINTER_DOWN, onDown),
    );
  }

  /** Taps on this object don't close the details. Returns it. */
  zone<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.zones.add(object);
    return object;
  }

  /** False for a touch, which hover handlers should ignore. */
  hovers(pointer?: Phaser.Input.Pointer): boolean {
    return !pointer?.wasTouch;
  }

  /** A tap on `key`: true when it confirms (always true for the mouse). */
  tap(pointer: Phaser.Input.Pointer, key: K): boolean {
    if (!pointer.wasTouch) return true;
    if (peekTap(this.shown, key) === 'confirm') return true;
    this.shown = key;
    this.show(key);
    return false;
  }

  /** Closes the details shown by a tap. */
  close(): void {
    if (this.shown === null) return;
    this.shown = null;
    this.show(null);
  }
}
