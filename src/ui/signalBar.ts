import Phaser from 'phaser';
import { COLORS } from './colors';
import { Panel } from './Panel';
import { PIXEL_FONT } from './pixelFont';

/** The bar's inside, in game pixels (the run isn't scaled by uiScale). */
export const BAR_WIDTH = 56;
export const BAR_HEIGHT = 6;
/** The sunken well reaches this far around the bar. */
const RIM = 2;
/** Space between the player's feet and the bar. */
const FEET_GAP = 6;

/**
 * The run's signal meter (SIGNAL): the usual sunken bar, but small and just
 * under the player's feet, so you never look away from them. It fills with
 * the strongest signal and turns gold in dig range. The target ID guess (P2)
 * sits under it. The run hides it while the dig, bag or a question is open.
 *
 * The owner tried and rejected a wooden tag over the head and a ring on the
 * ground; keep it this plain bar.
 */
export class SignalBar extends Phaser.GameObjects.Container {
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly idText: Phaser.GameObjects.BitmapText;

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);
    const well = new Panel(
      scene,
      -RIM,
      -RIM,
      BAR_WIDTH + 2 * RIM,
      BAR_HEIGHT + 2 * RIM,
      'inset',
    );
    this.fill = new Phaser.GameObjects.Rectangle(
      scene,
      0,
      0,
      0,
      BAR_HEIGHT,
      COLORS.barFull,
    ).setOrigin(0, 0);
    this.idText = new Phaser.GameObjects.BitmapText(
      scene,
      BAR_WIDTH / 2,
      BAR_HEIGHT + RIM + 3,
      PIXEL_FONT,
      '',
    )
      .setOrigin(0.5, 0)
      .setTint(COLORS.gold);
    this.add([well, this.fill, this.idText]);
    scene.add.existing(this);
  }

  /**
   * Shows a reading under the feet at (`x`, `y`). `idGuess` is null without
   * the target ID feature.
   */
  show(
    x: number,
    y: number,
    strength: number,
    canDig: boolean,
    idGuess: string | null,
  ): this {
    this.setPosition(
      Math.round(x - BAR_WIDTH / 2),
      Math.round(y + FEET_GAP + RIM),
    );
    this.fill
      .setSize(Math.round(strength * BAR_WIDTH), BAR_HEIGHT)
      .setFillStyle(canDig ? COLORS.gold : COLORS.barFull);
    this.idText
      .setText(idGuess?.toUpperCase() ?? '')
      .setVisible(idGuess !== null);
    return this.setVisible(true);
  }

  /** The bar and its well, for the tutorial's ring (R2). */
  get box(): { left: number; top: number; right: number; bottom: number } {
    return {
      left: this.x - RIM,
      top: this.y - RIM,
      right: this.x + BAR_WIDTH + RIM,
      bottom: this.y + BAR_HEIGHT + RIM,
    };
  }
}
