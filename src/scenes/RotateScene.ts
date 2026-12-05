import Phaser from 'phaser';
import { t } from '../i18n';
import { COLORS } from '../ui/colors';
import { bodyFontFor, PIXEL_FONT, PIXEL_FONT_MID } from '../ui/pixelFont';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';

/** How tall the title's capitals look on the phone, in CSS pixels. */
const TITLE_CSS = 18;
const BODY_CSS = 12;
/** The phone drawing's short side, in CSS pixels. */
const PHONE_CSS = 44;

/**
 * "Turn your phone sideways" (M1): covers the whole game while a phone or
 * tablet is held upright, and catches every tap so nothing underneath is
 * pressed by accident. browserWatch.ts starts and stops it;
 * a run is paused first, so its clock doesn't run behind this screen.
 *
 * Sizes are in CSS pixels, not the 960x540 design: upright, the game area is
 * huge in game pixels (about 1179x1980 on an iPhone) and each one is tiny.
 */
export class RotateScene extends Phaser.Scene {
  private hasFont = false;

  constructor() {
    super(SceneKey.Rotate);
  }

  create(): void {
    const backdrop = this.add
      .rectangle(0, 0, 1, 1, COLORS.shade)
      .setOrigin(0)
      .setInteractive();
    const phone = this.add.graphics();
    // The fonts load in Boot; before that the drawing alone has to do.
    const hasFont = this.fontsLoaded();
    this.hasFont = hasFont;
    const title = hasFont ? this.addText(t('rotate.title'), COLORS.text) : null;
    const body = hasFont
      ? this.addText(t('rotate.body'), COLORS.textDim)
      : null;

    onLayout(this, (width, height) => {
      backdrop.setSize(width, height);
      const cssZoom = this.scale.zoom > 0 ? this.scale.zoom : 1;
      const game = (css: number) => Math.round(css / cssZoom);
      const titleFont = bodyFontFor(game(TITLE_CSS));
      const bodyFont = bodyFontFor(game(BODY_CSS));
      title?.setFont(titleFont.font).setFontSize(titleFont.size);
      body?.setFont(bodyFont.font).setFontSize(bodyFont.size);
      const short = game(PHONE_CSS);
      const long = Math.round(short * 1.8);
      const gap = game(16);
      const blockHeight =
        long +
        (title ? gap + title.height : 0) +
        (body ? gap + body.height : 0);
      let y = Math.floor((height - blockHeight) / 2);
      this.drawPhones(phone, Math.floor(width / 2), y, short, long, game(3));
      y += long + gap;
      for (const text of [title, body]) {
        if (!text) continue;
        text.setPosition(Math.floor((width - text.width) / 2), y);
        y += text.height + gap;
      }
    });
  }

  /** Opened before Boot loaded the fonts: draw again once they're in. */
  update(): void {
    if (!this.hasFont && this.fontsLoaded()) {
      this.scene.restart();
    }
  }

  private fontsLoaded(): boolean {
    return [PIXEL_FONT, PIXEL_FONT_MID].every((key) =>
      this.cache.bitmapFont.exists(key),
    );
  }

  private addText(value: string, tint: number): Phaser.GameObjects.BitmapText {
    const font = bodyFontFor(7);
    return this.add.bitmapText(0, 0, font.font, value, font.size).setTint(tint);
  }

  /**
   * An upright phone (dim), an arrow, and the same phone on its side (lit),
   * the upright one's top at `top`, the whole drawing centred on `centreX`.
   */
  private drawPhones(
    g: Phaser.GameObjects.Graphics,
    centreX: number,
    top: number,
    short: number,
    long: number,
    line: number,
  ): void {
    g.clear();
    const gap = short;
    const left = Math.floor(centreX - (short + gap + long) / 2);
    g.lineStyle(line, COLORS.textDim);
    g.strokeRect(left, top, short, long);
    g.lineStyle(line, COLORS.gold);
    g.strokeRect(
      left + short + gap,
      top + Math.floor((long - short) / 2),
      long,
      short,
    );
    const arrowY = top + Math.floor(long / 2);
    const head = Math.floor(gap / 4);
    const from = left + short + head;
    const to = left + short + gap - head;
    g.lineStyle(line, COLORS.text);
    g.lineBetween(from, arrowY, to, arrowY);
    g.lineBetween(to - head, arrowY - head, to, arrowY);
    g.lineBetween(to - head, arrowY + head, to, arrowY);
  }
}
