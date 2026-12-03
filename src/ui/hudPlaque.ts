import Phaser from 'phaser';
import { px, uiScale } from '../scenes/layout';
import { playSfx } from '../audio/audio';
import { makeClickable } from './clickable';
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

  private hitBox: Phaser.Geom.Rectangle | null = null;
  private lit = false;
  private readonly small: boolean;

  constructor(
    scene: Phaser.Scene,
    icon: string,
    tint: number,
    /** A smaller number: 2x text where the others have 3x. */
    small = false,
  ) {
    super(scene, 0, HUD_CENTRE_Y);
    this.small = small;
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

  /** Makes it a button that works while `when` is true. */
  onPress(when: () => boolean, act: () => void): this {
    this.hitBox = new Phaser.Geom.Rectangle();
    this.setInteractive(this.hitBox, Phaser.Geom.Rectangle.Contains);
    makeClickable(this, {
      when,
      onClick: () => {
        if (!when()) return;
        playSfx('uiClick');
        act();
      },
    });
    const light = (lit: boolean) => {
      this.lit = lit;
      this.resize();
    };
    this.on('pointerover', () => light(true));
    this.on('pointerout', () => light(false));
    return this.resize();
  }

  /** Fits it to the window: its box is exactly the pause button's height. */
  resize(): this {
    const { width: screenW, height: screenH } = this.scene.scale;
    const box = pauseButtonSize(screenW, screenH);
    const line = Math.max(2, px(2, uiScale(screenW, screenH)));
    const unit = box >= 36 ? 3 : 2;
    const textUnit = this.small ? 2 : unit;
    const size = pixelFontSize(textUnit);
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
    if (this.lit) {
      this.frame.fillStyle(0xffffff, 0.14).fillRect(line, top, boxWidth, box);
    }
    const wellTop = top + line + WELL_RIM;
    const wellHeight = box - 2 * (line + WELL_RIM);
    this.frame
      .fillStyle(SHOP_THEME.ink, 1)
      .fillRect(wellX, wellTop, wellWidth, wellHeight)
      .fillStyle(0x000000, 0.5)
      .fillRect(wellX, wellTop, wellWidth, line);
    this.label.setPosition(
      wellX + Math.floor((wellWidth - this.label.width) / 2),
      wellTop + Math.floor((wellHeight - 7 * textUnit) / 2),
    );
    const width = boxWidth + 2 * line;
    const height = box + 2 * line;
    this.setSize(width, height);
    // Phaser measures a container's hit area from half its size to the left
    // of x; our x is the left edge.
    this.hitBox?.setTo(width / 2, height / 2 + top - line, width, height);
    return this;
  }
}
