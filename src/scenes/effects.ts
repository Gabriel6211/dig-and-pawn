import Phaser from 'phaser';
import type { PaletteKey } from '../art/palette';
import { gameStore } from '../systems/gameStore';
import { paletteColor } from '../ui/colors';

/**
 * Juice helpers (A10): small effects that make actions feel good. Which
 * effects play and how strong is decided in systems/juice.ts and
 * data/juice.ts; these only draw them.
 *
 * Shake and flash check "reduce motion" here, so no scene can forget to.
 */

/** A 1x1 white pixel; particles tint it and scale it to whole pixels. */
const PIXEL = 'fx-pixel';

function ensurePixel(scene: Phaser.Scene): void {
  if (scene.textures.exists(PIXEL)) return;
  const g = scene.make.graphics({}, false);
  g.fillStyle(0xffffff).fillRect(0, 0, 1, 1);
  g.generateTexture(PIXEL, 1, 1);
  g.destroy();
}

const reduceMotion = (): boolean => gameStore.get().settings.reduceMotion;

/** Shakes a camera, unless "reduce motion" is on. */
export function shake(
  camera: Phaser.Cameras.Scene2D.Camera,
  durationMs: number,
  intensity: number,
): void {
  if (reduceMotion() || durationMs <= 0 || intensity <= 0) return;
  camera.shake(durationMs, intensity);
}

/** A quick full-screen flash in `color`, unless "reduce motion" is on. */
export function flash(
  camera: Phaser.Cameras.Scene2D.Camera,
  durationMs: number,
  color: number,
): void {
  if (reduceMotion() || durationMs <= 0) return;
  camera.flash(
    durationMs,
    (color >> 16) & 0xff,
    (color >> 8) & 0xff,
    color & 0xff,
  );
}

export interface BurstOptions {
  count: number;
  /** Palette colours; each particle picks one. */
  colors: PaletteKey[];
  /** Size of one particle in screen pixels (whole number). */
  size: number;
  /** Launch speed range, pixels per second. */
  speed: [number, number];
  /** Launch angle range in degrees (Phaser: 0 = right, 90 = down). */
  angle?: [number, number];
  /** Downward pull, pixels per second². */
  gravity?: number;
  lifespanMs?: number;
  /** Drawn above everything else in the scene by default. */
  depth?: number;
}

/**
 * A one-shot burst of square pixel particles from (x, y): sand from a dig,
 * sparkles round a find, coins from a sale. They fade out rather than shrink,
 * so every particle stays a crisp square. Cleans itself up.
 */
export function burst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  options: BurstOptions,
): Phaser.GameObjects.Particles.ParticleEmitter | null {
  if (options.count <= 0) return null;
  ensurePixel(scene);
  const lifespan = options.lifespanMs ?? 600;
  const [minAngle, maxAngle] = options.angle ?? [0, 360];
  const emitter = scene.add.particles(x, y, PIXEL, {
    emitting: false,
    speed: { min: options.speed[0], max: options.speed[1] },
    angle: { min: minAngle, max: maxAngle },
    gravityY: options.gravity ?? 0,
    lifespan: { min: lifespan * 0.6, max: lifespan },
    scale: options.size,
    alpha: { start: 1, end: 0 },
    tint: options.colors.map(paletteColor),
  });
  emitter.setDepth(options.depth ?? 1000);
  emitter.explode(options.count);
  scene.time.delayedCall(lifespan + 100, () => emitter.destroy());
  return emitter;
}

/** Floats a placed text up by `rise` pixels while it fades, then destroys it. */
export function floatAway(
  scene: Phaser.Scene,
  text: Phaser.GameObjects.BitmapText,
  rise: number,
  durationMs = 1_000,
  delayMs = 0,
): void {
  scene.tweens.add({
    targets: text,
    y: text.y - rise,
    alpha: 0,
    delay: delayMs,
    duration: durationMs,
    ease: 'Quad.Out',
    onComplete: () => text.destroy(),
  });
}

/**
 * Pops a top-left-anchored object (like an ItemSlot) in from nothing to its
 * current scale, overshooting a little, around its centre. `size` is its
 * unscaled width and height. The scale moves in quarter steps of the final
 * scale so the pixel art stays even while it grows.
 */
export function popIn(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.Container,
  size: number,
  durationMs = 350,
): void {
  const final = target.scale;
  const cx = target.x + (size * final) / 2;
  const cy = target.y + (size * final) / 2;
  const step = final / 4;
  const place = (scale: number) => {
    target.setScale(scale);
    target.setPosition(
      Math.round(cx - (size * scale) / 2),
      Math.round(cy - (size * scale) / 2),
    );
  };
  const progress = { scale: 0 };
  place(step);
  scene.tweens.add({
    targets: progress,
    scale: final,
    duration: durationMs,
    ease: 'Back.Out',
    onUpdate: () =>
      place(Math.max(step, Math.round(progress.scale / step) * step)),
    onComplete: () => place(final),
  });
}

/**
 * A quick "bump": the object grows by `amount` and settles back to
 * `baseScale`. A bump during a bump restarts it instead of stacking.
 */
export function bump(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.Components.Transform,
  baseScale = 1,
  amount = 0.25,
  durationMs = 120,
): void {
  scene.tweens.killTweensOf(target);
  target.setScale(baseScale);
  scene.tweens.add({
    targets: target,
    scaleX: baseScale * (1 + amount),
    scaleY: baseScale * (1 + amount),
    duration: durationMs,
    yoyo: true,
    ease: 'Quad.Out',
  });
}
