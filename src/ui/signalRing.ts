import Phaser from 'phaser';
import { PALETTE } from '../art/palette';
import { COLORS } from './colors';
import { PIXEL_FONT } from './pixelFont';
import { RING_RX, RING_RY, ringAlpha, ringPixels } from './signalRingShape';

const hex = (css: string) => parseInt(css.slice(1), 16);
/** The ring while searching: near-white, so it shows on sand and grass. */
const SEARCH_COLOR = hex(PALETTE.W);
/** Space between the ring's bottom and the target ID under it. */
const ID_GAP = 3;

/**
 * The run's signal meter (SIGNAL): a pixel ring on the ground around the
 * player's feet (shape and pulse in signalRingShape.ts). It flashes on every
 * detector beep, so it speeds up with the beeps, and turns gold in dig range.
 * The target ID guess (P2) sits under it. Each ring pixel has a dark one
 * under it, so it reads on any ground.
 *
 * Make it before the player sprite, so it's drawn under the feet.
 */
export class SignalRing extends Phaser.GameObjects.Container {
  private readonly search: Phaser.GameObjects.Graphics;
  private readonly dig: Phaser.GameObjects.Graphics;
  private readonly idText: Phaser.GameObjects.BitmapText;

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);
    this.search = drawRing(scene, SEARCH_COLOR);
    this.dig = drawRing(scene, COLORS.gold);
    this.idText = new Phaser.GameObjects.BitmapText(
      scene,
      0,
      RING_RY + 2 + ID_GAP,
      PIXEL_FONT,
      '',
    )
      .setOrigin(0.5, 0)
      .setTint(COLORS.gold);
    this.add([this.search, this.dig, this.idText]);
    scene.add.existing(this);
  }

  /**
   * Shows a reading at the feet (`x`, `y`). `periodMs` is the gap between
   * beeps; `idGuess` is null without the target ID feature.
   */
  show(
    x: number,
    y: number,
    strength: number,
    canDig: boolean,
    idGuess: string | null,
    timeMs: number,
    periodMs: number,
  ): this {
    this.setPosition(Math.round(x), Math.round(y));
    const alpha = ringAlpha(strength, canDig, timeMs, periodMs);
    this.search.setVisible(!canDig).setAlpha(alpha);
    this.dig.setVisible(canDig);
    this.idText
      .setText(idGuess?.toUpperCase() ?? '')
      .setVisible(idGuess !== null && strength > 0);
    return this.setVisible(true);
  }

  /** The ring's box around (x, y), for the tutorial's ring (R2). */
  get box(): { left: number; top: number; right: number; bottom: number } {
    return {
      left: this.x - RING_RX - 1,
      top: this.y - RING_RY - 1,
      right: this.x + RING_RX + 2,
      bottom: this.y + RING_RY + 3,
    };
  }
}

/** The ring, three pixels thick, over a dark copy one pixel lower. */
function drawRing(
  scene: Phaser.Scene,
  color: number,
): Phaser.GameObjects.Graphics {
  const pixels = [
    ...ringPixels(RING_RX, RING_RY),
    ...ringPixels(RING_RX - 1, RING_RY - 1),
    ...ringPixels(RING_RX - 2, RING_RY - 2),
  ];
  const g = new Phaser.GameObjects.Graphics(scene);
  g.fillStyle(COLORS.ink);
  for (const [x, y] of pixels) g.fillRect(x, y + 1, 1, 1);
  g.fillStyle(color);
  for (const [x, y] of pixels) g.fillRect(x, y, 1, 1);
  return g;
}
