import Phaser from 'phaser';
import { COLORS } from './colors';
import { PIXEL_FONT, TEXT_HEIGHT } from './pixelFont';
import { SHOP_THEME } from './shopTheme';
import {
  TAG_BAR_HEIGHT,
  TAG_BAR_WIDTH,
  TAG_GAP,
  TAG_LINE,
  TAG_PAD,
  tagBox,
  type TagBox,
} from './signalTagLayout';

/**
 * The run's signal meter (SIGNAL): see signalTagLayout.ts for what it shows
 * and where. Lives in the world; place() it every frame.
 */
export class SignalTag extends Phaser.GameObjects.Container {
  private readonly art: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.BitmapText;
  private strength = 0;
  private canDig = false;
  private box: TagBox = { x: 0, y: 0, width: 0, height: 0, below: false };

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);
    this.art = new Phaser.GameObjects.Graphics(scene);
    this.label = new Phaser.GameObjects.BitmapText(scene, 0, 0, PIXEL_FONT, '');
    this.add([this.art, this.label]);
    scene.add.existing(this);
  }

  /**
   * Shows a reading: `strength` 0–1, `canDig` in dig range, `idGuess` the
   * target ID text, or null without the feature (P2).
   */
  setReading(strength: number, canDig: boolean, idGuess: string | null): this {
    this.strength = strength;
    this.canDig = canDig;
    const text = canDig ? 'Dig here!' : (idGuess?.toUpperCase() ?? '');
    this.label
      .setText(text)
      .setTint(canDig ? SHOP_THEME.gold : SHOP_THEME.text);
    return this;
  }

  /** Puts the tag over the head (or under the feet near the top band). */
  place(
    head: { x: number; top: number; bottom: number },
    topLimit: number,
  ): this {
    const textWidth = this.label.text ? Math.ceil(this.label.width) : 0;
    this.box = tagBox(head, textWidth, topLimit);
    this.setPosition(this.box.x, this.box.y);
    this.draw();
    return this;
  }

  /** The tag's box, for the tutorial's ring (R2). */
  get bounds(): TagBox {
    return this.box;
  }

  private draw(): void {
    const { width, height } = this.box;
    const inner = TAG_PAD + TAG_LINE;
    const barY = Math.floor((height - TAG_BAR_HEIGHT) / 2);
    const fill = Math.round(this.strength * TAG_BAR_WIDTH);
    const wood = width - 2 * TAG_LINE;
    this.art
      .clear()
      // Ink outline, wood, and a darker line along the wood's bottom.
      .fillStyle(SHOP_THEME.ink)
      .fillRect(0, 0, width, height)
      .fillStyle(SHOP_THEME.wood)
      .fillRect(TAG_LINE, TAG_LINE, wood, height - 2 * TAG_LINE)
      .fillStyle(SHOP_THEME.woodDark)
      .fillRect(TAG_LINE, height - 2 * TAG_LINE, wood, TAG_LINE)
      // The bar's sunken well, then the fill.
      .fillStyle(SHOP_THEME.ink)
      .fillRect(inner, barY, TAG_BAR_WIDTH, TAG_BAR_HEIGHT)
      .fillStyle(this.canDig ? COLORS.gold : COLORS.barFull)
      .fillRect(inner, barY, fill, TAG_BAR_HEIGHT);
    this.label.setPosition(
      inner + TAG_BAR_WIDTH + TAG_GAP,
      Math.floor((height - TEXT_HEIGHT) / 2),
    );
  }
}
