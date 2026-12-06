import Phaser from 'phaser';
import { COLORS } from './colors';
import { Panel } from './Panel';
import { PIXEL_FONT, TEXT_HEIGHT } from './pixelFont';

/** The bar's inside, in game pixels (the run isn't scaled by uiScale). */
export const BAR_WIDTH = 56;
export const BAR_HEIGHT = 6;
/** The sunken well reaches this far around the bar. */
const RIM = 2;
/** Space between the player's feet and the bar. */
const FEET_GAP = 6;
/** Space between the bar's well and the target ID's well under it. */
const ID_GAP = 2;
/** Room around the target ID's letters inside its well. */
const ID_PAD_X = 4;
const ID_PAD_Y = 3;
/** Where the target ID's well starts, below the bar's top. */
const ID_TOP = BAR_HEIGHT + RIM + ID_GAP;

/**
 * How far below the player's feet the meter reaches, with the target ID.
 * RunScene keeps this much room at the map's bottom edge, so the meter
 * never hangs off the screen.
 */
export const SIGNAL_BAR_REACH =
  FEET_GAP + RIM + ID_TOP + TEXT_HEIGHT + 2 * ID_PAD_Y;

/**
 * The run's signal meter (SIGNAL): the usual sunken bar, but small and just
 * under the player's feet, so you never look away from them. It fills with
 * the strongest signal and turns gold in dig range. The target ID guess (P2)
 * sits under it in its own dark well: gold letters straight on the sand were
 * hard to read. The run hides it while the dig, bag or a question is open.
 *
 * The owner tried and rejected a wooden tag over the head and a ring on the
 * ground; keep it this plain bar.
 */
export class SignalBar extends Phaser.GameObjects.Container {
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly idText: Phaser.GameObjects.BitmapText;
  private readonly idWell: Panel;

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
    this.idWell = new Panel(scene, 0, ID_TOP, 1, 1, 'inset');
    this.idText = new Phaser.GameObjects.BitmapText(
      scene,
      BAR_WIDTH / 2,
      ID_TOP + ID_PAD_Y,
      PIXEL_FONT,
      '',
    )
      .setOrigin(0.5, 0)
      .setTint(COLORS.gold);
    this.add([well, this.fill, this.idWell, this.idText]);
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
    const text = idGuess?.toUpperCase() ?? '';
    if (text !== this.idText.text) {
      this.idText.setText(text);
      // Whole pixels, centred under the bar.
      const width = Math.round(this.idText.width) + 2 * ID_PAD_X;
      this.idWell
        .setX(Math.round((BAR_WIDTH - width) / 2))
        .resize(width, TEXT_HEIGHT + 2 * ID_PAD_Y);
      this.idText.setX(this.idWell.x + width / 2);
    }
    this.idText.setVisible(idGuess !== null);
    this.idWell.setVisible(idGuess !== null);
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
