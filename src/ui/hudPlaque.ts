import Phaser from 'phaser';
import { HUD_CENTRE_Y, HUD_PLAQUE_HEIGHT } from './hud';
import { PIXEL_FONT_BLOCK, pixelFontSize } from './pixelFont';
import { pixelFrame, SHOP_THEME } from './shopTheme';

const LINE = 2;
const PAD = 10;
const ICON_SCALE = 3;
const ICON = 8 * ICON_SCALE;
const ICON_GAP = 8;
/** The dark well the number sits in. */
const WELL_PAD = 10;
const WELL_HEIGHT = 32;
/** Font pixels of the number, and its capitals' height. */
const TEXT_SCALE = 3;
const TEXT_CAP = 7 * TEXT_SCALE;

/**
 * A wooden plaque in the top band (A15), like the shop's money: an icon and a
 * number in a dark well. x is its left edge (outline included).
 */
export class HudPlaque extends Phaser.GameObjects.Container {
  readonly label: Phaser.GameObjects.BitmapText;
  private readonly frame: Phaser.GameObjects.Graphics;
  /** The well is as wide as the number with every digit at its widest. */
  private readonly measure: Phaser.GameObjects.BitmapText;

  constructor(scene: Phaser.Scene, icon: string, tint: number) {
    super(scene, 0, HUD_CENTRE_Y);
    const size = pixelFontSize(TEXT_SCALE);
    const text = () =>
      scene.make
        .bitmapText({ font: PIXEL_FONT_BLOCK, text: '', size }, false)
        .setTint(tint);
    this.frame = scene.make.graphics({}, false);
    this.label = text();
    this.measure = text().setVisible(false);
    const image = scene.make
      .image({ x: LINE + PAD, y: -ICON / 2, key: icon }, false)
      .setOrigin(0)
      .setScale(ICON_SCALE);
    this.add([this.frame, image, this.label, this.measure]);
    scene.add.existing(this);
  }

  setText(text: string): this {
    if (text === this.label.text) return this;
    this.label.setText(text);
    this.measure.setText(text.replace(/\d/g, '0'));
    const wellX = LINE + PAD + ICON + ICON_GAP;
    const wellWidth = Math.ceil(this.measure.width) + 2 * WELL_PAD;
    const width = wellX + wellWidth + PAD + LINE;
    const top = -HUD_PLAQUE_HEIGHT / 2;
    pixelFrame(
      this.frame.clear(),
      LINE,
      top + LINE,
      width - 2 * LINE,
      HUD_PLAQUE_HEIGHT - 2 * LINE,
      SHOP_THEME.wood,
      LINE,
    );
    this.frame
      .fillStyle(SHOP_THEME.ink)
      .fillRect(wellX, -WELL_HEIGHT / 2, wellWidth, WELL_HEIGHT)
      .fillStyle(0x000000, 0.5)
      .fillRect(wellX, -WELL_HEIGHT / 2, wellWidth, LINE);
    this.label.setPosition(
      wellX + Math.floor((wellWidth - this.label.width) / 2),
      -Math.floor(TEXT_CAP / 2),
    );
    return this.setSize(width, HUD_PLAQUE_HEIGHT);
  }

  setTint(tint: number): this {
    this.label.setTint(tint);
    return this;
  }
}
