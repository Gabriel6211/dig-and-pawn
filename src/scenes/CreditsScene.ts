import Phaser from 'phaser';
import creditsFile from '../../CREDITS.md?raw';
import { t } from '../i18n';
import { parseCredits } from '../systems/credits';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { PIXEL_FONT } from '../ui/pixelFont';
import { SHOP_THEME } from '../ui/shopTheme';
import {
  fontSize,
  MIN_HEIGHT,
  MIN_WIDTH,
  px,
  safeArea,
  uiScale,
} from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// Sizes in pixels of the 960x540 design, scaled by the UI scale k (layout.ts).
const MARGIN = 120;
/** The list shows between these; solid strips hide it above and below. */
const TOP = 72;
const BOTTOM = 460;
const LINE_GAP = 14;
const HEADING_GAP = 32;
/** Pixels scrolled per second with the arrow keys held. */
const KEY_SPEED = 400;

/**
 * The credits (R1), built from CREDITS.md when the game is built ("?raw" makes
 * Vite import a file's text). Scrolls with the wheel, by dragging, or with the
 * arrow keys.
 */
export class CreditsScene extends Phaser.Scene {
  private scroll = 0;
  private k = 1;

  constructor() {
    super(SceneKey.Credits);
  }

  create(): void {
    const k = uiScale(this.scale.width, this.scale.height);
    this.k = k;
    this.scroll = 0;
    const s = (n: number) => px(n, k);
    this.cameras.main.setBackgroundColor(SHOP_THEME.tray);

    const width = s(MIN_WIDTH - 2 * MARGIN);
    const list = this.add.container();
    let y = 0;
    for (const { kind, text } of parseCredits(creditsFile)) {
      if (kind === 'title') continue; // the screen has its own title
      if (kind === 'heading' && y > 0) y += s(HEADING_GAP - LINE_GAP);
      const label = this.add
        .bitmapText(0, y, PIXEL_FONT, text, fontSize(8, k))
        .setTint(kind === 'heading' ? COLORS.gold : COLORS.text)
        .setMaxWidth(width);
      list.add(label);
      y += Math.ceil(label.height) + s(LINE_GAP);
    }
    const visible = s(BOTTOM - TOP);
    const maxScroll = Math.max(0, y - s(LINE_GAP) - visible);

    const strips = this.add.graphics();
    const title = this.add
      .bitmapText(0, 0, PIXEL_FONT, t('credits.title'), fontSize(8, k))
      .setTint(COLORS.gold);
    const bar = this.add.graphics();
    const leave = () => fadeTo(this, SceneKey.Title);
    const back = new Button(this, 0, 0, {
      label: t('common.back'),
      width: s(256),
      height: s(40),
      fontSize: fontSize(8, k),
      k,
      onClick: leave,
    });
    new Menu(this, [back], { arrowKeys: false });

    let safe = safeArea(this.scale.width, this.scale.height, k);
    const place = () => {
      this.scroll = Phaser.Math.Clamp(this.scroll, 0, maxScroll);
      list.setPosition(
        safe.x + s(MARGIN),
        safe.y + s(TOP) - Math.round(this.scroll),
      );
      bar.clear();
      if (maxScroll === 0) return;
      const thumb = Math.round((visible * visible) / (visible + maxScroll));
      const x = safe.x + s(MIN_WIDTH - MARGIN + 24);
      const top = safe.y + s(TOP);
      bar.fillStyle(COLORS.barEmpty).fillRect(x, top, s(6), visible);
      bar
        .fillStyle(COLORS.line)
        .fillRect(
          x,
          top + Math.round(((visible - thumb) * this.scroll) / maxScroll),
          s(6),
          thumb,
        );
    };
    const scrollBy = (amount: number) => {
      this.scroll += amount;
      place();
    };

    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (_p: unknown, _over: unknown, _dx: number, dy: number) => scrollBy(dy),
    );
    this.input.on(
      Phaser.Input.Events.POINTER_MOVE,
      (pointer: Phaser.Input.Pointer) => {
        if (pointer.isDown) scrollBy(pointer.prevPosition.y - pointer.y);
      },
    );
    const keyboard = this.input.keyboard;
    const K = Phaser.Input.Keyboard.KeyCodes;
    const up = keyboard?.addKey(K.UP);
    const down = keyboard?.addKey(K.DOWN);
    const step = (_time: number, delta: number) => {
      const dir = Number(down?.isDown ?? false) - Number(up?.isDown ?? false);
      if (dir !== 0) scrollBy((dir * s(KEY_SPEED) * delta) / 1000);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, step);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.UPDATE, step),
    );
    keyboard?.on('keydown-ESC', (event: KeyboardEvent) => {
      if (!event.repeat) leave();
    });

    onLayout(this, (screenWidth, screenHeight) => {
      if (Math.abs(uiScale(screenWidth, screenHeight) - this.k) > 0.001) {
        this.scene.restart();
        return;
      }
      safe = safeArea(screenWidth, screenHeight, k);
      const top = safe.y + s(TOP) - s(4);
      const bottom = safe.y + s(BOTTOM);
      strips
        .clear()
        .fillStyle(SHOP_THEME.tray)
        .fillRect(0, 0, screenWidth, top)
        .fillRect(0, bottom, screenWidth, screenHeight - bottom);
      title.setPosition(
        safe.x + Math.floor((safe.width - title.width) / 2),
        safe.y + s(32),
      );
      back.setPosition(safe.x + s(MIN_WIDTH / 2), safe.y + s(MIN_HEIGHT - 44));
      place();
    });
    fadeIn(this);
  }
}
