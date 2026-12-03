import Phaser from 'phaser';
import { applyCursor } from './cursor';

/** Says whether a click would do something right now. */
type When = () => boolean;

const always: When = () => true;

/** Every clickable object. Weak: destroyed objects drop out by themselves. */
const clickables = new WeakMap<Phaser.GameObjects.GameObject, When>();
/** Scenes where a click anywhere counts, like the dig. */
const clickableScenes = new WeakMap<Phaser.Scene, When>();

/**
 * Makes `object` clickable: the hand cursor shows over it while `when` is true.
 * Every clickable thing goes through here.
 *
 * - `onClick` runs on pointerdown. Leave it out when the object has its own
 *   press and release handling (Button).
 * - An object that needs its own hit area or a drop zone calls setInteractive
 *   first; the others get the default one.
 */
export function makeClickable<T extends Phaser.GameObjects.GameObject>(
  object: T,
  {
    onClick,
    when = always,
  }: { onClick?: (pointer: Phaser.Input.Pointer) => void; when?: When } = {},
): T {
  if (!object.input) object.setInteractive();
  if (onClick) object.on('pointerdown', onClick);
  clickables.set(object, when);
  return object;
}

/** The hand shows anywhere in `scene` while `when` is true. */
export function makeSceneClickable(scene: Phaser.Scene, when: When): void {
  clickableScenes.set(scene, when);
}

/** What the mouse is over in one scene. */
export interface HoverLayer {
  /** The top interactive object's `when`; null if that object isn't clickable. */
  object?: When | null;
  /** The scene's own `when`, if a click anywhere in it counts. */
  anywhere?: When;
}

/**
 * Whether a click would do something. Layers go from the top scene down, and
 * the first one with an object under the mouse decides, as that object (even
 * a plain backdrop) keeps clicks from what's below.
 */
export function wantsHand(layers: Iterable<HoverLayer>): boolean {
  for (const { object, anywhere } of layers) {
    if (anywhere?.()) return true;
    if (object !== undefined) return object?.() ?? false;
  }
  return false;
}

/**
 * Picks the cursor once per frame. Phaser's own useHandCursor only changes it
 * when the mouse enters or leaves an object, so it would stay wrong when a
 * button is disabled, or a panel opens, under a still mouse.
 */
export function watchCursor(game: Phaser.Game): void {
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    applyCursor(game, wantsHand(hoverLayers(game)) ? 'hand' : 'arrow');
  });
}

function* hoverLayers(game: Phaser.Game): Generator<HoverLayer> {
  const pointer = game.input.mousePointer;
  if (!pointer) return;
  // Top scene first, the order Phaser hands out clicks in.
  for (const scene of game.scene.getScenes(false, true)) {
    const { input } = scene;
    if (!input?.isActive()) continue; // paused, or not running
    const hits = input.hitTestPointer(pointer);
    // hitTestPointer also collects drop zones, which Phaser only clears on
    // the next mouse event: without this they'd pile up every frame.
    const { _tempZones } = input as unknown as { _tempZones?: unknown[] };
    if (_tempZones) _tempZones.length = 0;
    input.sortGameObjects(hits, pointer);
    const top = hits[0];
    yield {
      object: top && (clickables.get(top) ?? null),
      anywhere: clickableScenes.get(scene),
    };
  }
}
