import Phaser from 'phaser';
import { t } from '../i18n';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import {
  createHeading,
  createMenuButton,
  drawTicket,
  PAPER,
} from '../ui/menuStyle';
import { bodyFontFor, PIXEL_FONT, PIXEL_FONT_MID } from '../ui/pixelFont';
import { px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';

/** Layout in 960x540 design pixels, multiplied by the UI scale. */
const PANEL_WIDTH = 480;
const PANEL_HEIGHT = 216;
const PAD = 24;

/**
 * "Open in another tab" (C8 follow-up): covers the game for good once a newer
 * tab took over the save (see systems/tabGuard.ts). Everything under it is
 * paused and this tab no longer saves; the only way on is to reload, which
 * loads the newest save and makes this tab the one that saves.
 */
export class OtherTabScene extends Phaser.Scene {
  private hasFont = false;

  constructor() {
    super(SceneKey.OtherTab);
  }

  create(): void {
    const k = uiScale(this.scale.width, this.scale.height);
    const s = (n: number) => px(n, k);
    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.78);
    dim.setOrigin(0).setInteractive(); // nothing underneath can be clicked
    // The fonts load in Boot; a tab can be taken over before that.
    this.hasFont = [PIXEL_FONT, PIXEL_FONT_MID].every((key) =>
      this.cache.bitmapFont.exists(key),
    );
    if (!this.hasFont) {
      onLayout(this, (width, height) => dim.setSize(width, height));
      return;
    }

    const ticket = this.add.graphics();
    const panel = this.add.container(0, 0, [ticket]);
    const title = createHeading(this, 0, s(38), t('otherTab.title'), 14, k);
    const font = bodyFontFor(10 * k);
    const lines = [t('otherTab.message'), t('otherTab.message2')].map(
      (line, i) =>
        this.add
          .bitmapText(0, s(70 + i * 22), font.font, line, font.size)
          .setTint(PAPER.label),
    );
    const play = createMenuButton(this, 0, s(PANEL_HEIGHT - 52), k, {
      label: t('otherTab.play'),
      look: 'orange',
      width: 208,
      height: 52,
      cap: 14,
      onClick: () => window.location.reload(),
    });
    panel.add([title, ...lines, play]);
    new Menu(this, [play]);

    onLayout(this, (width, height) => {
      dim.setSize(width, height);
      const widest = Math.max(title.width, ...lines.map((l) => l.width));
      const panelWidth = Math.max(
        s(PANEL_WIDTH),
        Math.ceil(widest) + 2 * s(PAD),
      );
      const panelHeight = s(PANEL_HEIGHT);
      ticket.clear();
      drawTicket(ticket, 0, 0, panelWidth, panelHeight, k);
      title.x = Math.floor((panelWidth - title.width) / 2);
      for (const line of lines) {
        line.x = Math.floor((panelWidth - line.width) / 2);
      }
      play.x = Math.floor(panelWidth / 2);
      const safe = safeArea(width, height, k);
      panel.setPosition(
        safe.x + Math.floor((safe.width - panelWidth) / 2),
        safe.y + Math.floor((safe.height - panelHeight) / 2),
      );
    });
  }

  /** Opened before Boot loaded the fonts: draw again once they're in. */
  update(): void {
    if (
      !this.hasFont &&
      [PIXEL_FONT, PIXEL_FONT_MID].every((key) =>
        this.cache.bitmapFont.exists(key),
      )
    ) {
      this.scene.restart();
    }
  }
}
