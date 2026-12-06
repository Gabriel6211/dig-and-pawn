import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { makeClickable } from './clickable';
import { HUD_CENTRE_Y, sceneBand } from './hud';
import { PIXEL_FONT_BLOCK, pixelFontSize } from './pixelFont';
import { pixelFrame, SHOP_THEME } from './shopTheme';

/** Space around the icon and the dark well (game pixels on desktop). */
const BOX_PAD = 8;
const BOX_ICON_GAP = 8;
/** Space left and right of the number in its well. */
const BOX_WELL_PAD = 8;
/** Wooden rim above and below the well. */
const BOX_WELL_RIM = 4;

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
    // Touch has no hover (M3): the tap opens an overlay that catches the
    // finger's lift, so the plaque would stay lit.
    this.on('pointerover', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.wasTouch) light(true);
    });
    this.on('pointerout', () => light(false));
    return this.resize();
  }

  /**
   * Fits it to the window: its box is exactly the pause button's height,
   * on the band's centre line (taller on phones, M4).
   */
  resize(): this {
    const band = sceneBand(this.scene);
    const { box, line, textScale } = band;
    const pad = (n: number) => Math.round(n * band.pad);
    const [padding, iconGap, wellPad, wellRim] = [
      pad(BOX_PAD),
      pad(BOX_ICON_GAP),
      pad(BOX_WELL_PAD),
      pad(BOX_WELL_RIM),
    ];
    this.y = band.centreY;
    const size = pixelFontSize(textScale);
    this.label.setFontSize(size);
    this.measure.setFontSize(size);
    const icon = 8 * band.iconUnit;
    const top = -Math.floor(box / 2);
    const middle = top + Math.floor(box / 2);
    this.image
      .setScale(band.iconUnit)
      .setPosition(line + padding, middle - Math.floor(icon / 2));
    const wellX = line + padding + icon + iconGap;
    const wellWidth = Math.ceil(this.measure.width) + 2 * wellPad;
    const boxWidth = wellX + wellWidth + padding - line;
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
    const wellTop = top + line + wellRim;
    const wellHeight = box - 2 * (line + wellRim);
    this.frame
      .fillStyle(SHOP_THEME.ink, 1)
      .fillRect(wellX, wellTop, wellWidth, wellHeight)
      .fillStyle(0x000000, 0.5)
      .fillRect(wellX, wellTop, wellWidth, line);
    this.label.setPosition(
      wellX + Math.floor((wellWidth - this.label.width) / 2),
      wellTop + Math.floor((wellHeight - 7 * textScale) / 2),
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
