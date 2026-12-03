import Phaser from 'phaser';
import { px, uiScale } from '../scenes/layout';
import { HUD_CENTRE_Y } from './hud';
import { PIXEL_FONT_BLOCK, pixelFontSize } from './pixelFont';
import { pauseButtonSize } from './pauseButton';
import { pixelFrame, SHOP_THEME } from './shopTheme';

/** Space around the icon and the dark well. */
const PAD = 8;
const ICON_GAP = 8;
/** Space left and right of the number in its well. */
const WELL_PAD = 8;
/** Wooden rim above and below the well. */
const WELL_RIM = 4;

/**
 * A wooden plaque in the top band (A15), like the shop's money: an icon and a
 * number in a dark well, as tall as the pause button. x is its left edge
 * (outline included). Call resize() from the scene's layout.
 */
export class HudPlaque extends Phaser.GameObjects.Container {
  readonly label: Phaser.GameObjects.BitmapText;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly image: Phaser.GameObjects.Image;
  /** The well is as wide as the number with every digit at its widest. */
  private readonly measure: Phaser.GameObjects.BitmapText;

  constructor(scene: Phaser.Scene, icon: string, tint: number) {
    super(scene, 0, HUD_CENTRE_Y);
    const text = () =>
      scene.make
        .bitmapText({ font: PIXEL_FONT_BLOCK, text: '' }, false)
        .setTint(tint);
    this.frame = scene.make.graphics({}, false);
    this.label = text();
    this.measure = text().setVisible(false);
    this.image = scene.make.image({ key: icon }, false).setOrigin(0);
    this.add([this.frame, this.image, this.label, this.measure]);
    scene.add.existing(this);
    this.resize();
  }

  setText(text: string): this {
    if (text === this.label.text) return this;
    this.label.setText(text);
    this.measure.setText(text.replace(/\d/g, '0'));
    return this.resize();
  }

  setTint(tint: number): this {
    this.label.setTint(tint);
    return this;
  }

  /** Fits it to the window: its box is exactly the pause button's height. */
  resize(): this {
    const { width: screenW, height: screenH } = this.scene.scale;
    const box = pauseButtonSize(screenW, screenH);
    const line = Math.max(2, px(2, uiScale(screenW, screenH)));
    const unit = box >= 36 ? 3 : 2;
    const size = pixelFontSize(unit);
    this.label.setFontSize(size);
    this.measure.setFontSize(size);
    const icon = 8 * unit;
    const top = -Math.floor(box / 2);
    const middle = top + Math.floor(box / 2);
    this.image
      .setScale(unit)
      .setPosition(line + PAD, middle - Math.floor(icon / 2));
    const wellX = line + PAD + icon + ICON_GAP;
    const wellWidth = Math.ceil(this.measure.width) + 2 * WELL_PAD;
    const boxWidth = wellX + wellWidth + PAD - line;
    pixelFrame(
      this.frame.clear(),
      line,
      top,
      boxWidth,
      box,
      SHOP_THEME.wood,
      line,
    );
    const wellTop = top + line + WELL_RIM;
    const wellHeight = box - 2 * (line + WELL_RIM);
    this.frame
      .fillStyle(SHOP_THEME.ink)
      .fillRect(wellX, wellTop, wellWidth, wellHeight)
      .fillStyle(0x000000, 0.5)
      .fillRect(wellX, wellTop, wellWidth, line);
    this.label.setPosition(
      wellX + Math.floor((wellWidth - this.label.width) / 2),
      wellTop + Math.floor((wellHeight - 7 * unit) / 2),
    );
    return this.setSize(boxWidth + 2 * line, box + 2 * line);
  }
}
