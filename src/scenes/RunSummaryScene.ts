import Phaser from 'phaser';
import { t } from '../i18n';
import { itemName } from '../i18n/content';
import { estimateFor, estimateText } from '../systems/appraisal';
import { gameStore } from '../systems/gameStore';
import { endedEarlyText, sortByRarity } from '../systems/runSummary';
import { conditionText } from '../ui/conditionText';
import { COLORS, paletteColor, RARITY_COLORS } from '../ui/colors';
import { itemDefOf } from '../ui/itemCard';
import { Menu } from '../ui/Menu';
import {
  createHeading,
  createMenuButton,
  drawBarcode,
  drawDashes,
  drawTicket,
  PAPER,
} from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import { sceneBand } from '../ui/hud';
import { addBackdrop } from './backdrop';
import {
  COMPACT_HEIGHT,
  COMPACT_WIDTH,
  MIN_WIDTH,
  px,
  sceneFit,
} from './layout';
import { onLayout } from './resize';
import { SceneKey, type RunSummaryData } from './sceneKeys';
import { fadeTo } from './transition';

/**
 * The item list: left edge, right edge and row height, in pixels of the
 * 960x540 design (scaled by the UI scale k, see layout.ts). Wide enough for a
 * range like "Est. $1200-$3400" on the right (E5).
 */
const LIST_LEFT = 160;
const LIST_RIGHT = MIN_WIDTH - 160;
const CONDITION_X = 440;
const ROW_HEIGHT = 24;
const LIST_TOP = 136;
/** More rows than this and the rest become "+N more", so the button never moves off-screen. */
const MAX_ROWS = 8;
/** The window everything sits in (design pixels): the list plus a margin. */
const WINDOW_PAD = 40;
const WINDOW = {
  x: LIST_LEFT - WINDOW_PAD,
  y: 40,
  width: LIST_RIGHT - LIST_LEFT + 2 * WINDOW_PAD,
  height: 476,
};

/**
 * What you found on the run (C7), rarest first, with its total value and the
 * run's stats, on a ticket over a blurred picture of the run (A15). The finds are already in the backroom when this opens (see
 * RunScene.endRun()); "Back to shop" just goes back.
 */
export class RunSummaryScene extends Phaser.Scene {
  private summary: RunSummaryData = {
    locationName: '?',
    day: 1,
    items: [],
    stats: { targetsDug: 0, itemsBroken: 0 },
    completedSets: [],
    remainingMs: 0,
  };
  /** UI scale (see sceneFit in layout.ts); the layout is rebuilt when it changes. */
  private k = 1;
  private compact = false;

  constructor() {
    super(SceneKey.RunSummary);
  }

  init(data: Partial<RunSummaryData>): void {
    this.summary = {
      locationName: data.locationName ?? '?',
      day: data.day ?? 1,
      items: data.items ?? [],
      stats: data.stats ?? { targetsDug: 0, itemsBroken: 0 },
      completedSets: data.completedSets ?? [],
      setRewards: data.setRewards ?? [],
      remainingMs: data.remainingMs ?? 0,
    };
  }

  create(): void {
    this.cameras.main.setBackgroundColor(paletteColor('e'));
    const fit = sceneFit(this);
    const k = fit.k;
    this.k = k;
    this.compact = fit.compact;
    if (fit.compact) {
      this.createPhone();
      return;
    }
    /** A design length (960x540 pixels) at this UI scale. */
    const s = (n: number) => px(n, k);
    const backdrop = addBackdrop(this);
    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.45).setOrigin(0);
    // Everything sits in a container on the (scaled) safe area, so children
    // use design coordinates passed through s().
    const content = this.add.container();
    const g = this.add.graphics();
    content.add(g);
    drawTicket(
      g,
      s(WINDOW.x),
      s(WINDOW.y),
      s(WINDOW.width),
      s(WINDOW.height),
      k,
    );
    const left = s(LIST_LEFT);
    const right = s(LIST_RIGHT);
    const font = bodyFontFor(10 * k);
    const text = (x: number, y: number, value: string, tint: number) => {
      const t = this.add
        .bitmapText(s(x), s(y), font.font, value, font.size)
        .setTint(tint);
      content.add(t);
      return t;
    };
    const centred = (y: number, value: string, tint: number) => {
      const t = this.add
        .bitmapText(0, s(y), font.font, value, font.size)
        .setTint(tint);
      t.x = Math.floor((s(MIN_WIDTH) - t.width) / 2);
      content.add(t);
    };
    /** Text whose right edge is at `right`, on a whole pixel. */
    const rightAligned = (
      right: number,
      y: number,
      value: string,
      tint: number,
    ) => {
      const t = text(0, y, value, tint);
      t.x = Math.floor(s(right) - t.width);
      return t;
    };

    const { items, stats } = this.summary;
    content.add(
      createHeading(
        this,
        s(MIN_WIDTH / 2),
        s(70),
        t('summary.title'),
        20,
        k,
        PAPER.red,
      ),
    );
    drawDashes(g, left, s(116), right - left, s(8), s(4));
    centred(
      94,
      t('summary.day', {
        day: this.summary.day,
        place: this.summary.locationName,
      }),
      PAPER.label,
    );

    const sorted = sortByRarity(items);
    if (sorted.length === 0) {
      centred(LIST_TOP, t('summary.empty'), PAPER.label);
    }
    const shown = sorted.length > MAX_ROWS ? MAX_ROWS - 1 : sorted.length;
    sorted.slice(0, shown).forEach((item, i) => {
      const y = LIST_TOP + i * ROW_HEIGHT;
      const def = itemDefOf(item);
      // A square in the rarity's colour: coloured names fade on paper.
      g.fillStyle(PAPER.border).fillRect(left, s(y - 1), s(12), s(12));
      g.fillStyle(RARITY_COLORS[def.rarity]);
      g.fillRect(left + s(2), s(y + 1), s(12) - 2 * s(2), s(12) - 2 * s(2));
      text(LIST_LEFT + 22, y, itemName(def), PAPER.value);
      const condition = text(
        CONDITION_X,
        y,
        conditionText(item.condition),
        PAPER.label,
      );
      // Rare-or-better values are hidden (C8): show the appraisal range (E5).
      const estimate = estimateFor(gameStore.get(), item);
      const value = rightAligned(
        LIST_RIGHT,
        y,
        estimateText(estimate, item),
        estimate.kind === 'exact' ? PAPER.value : PAPER.label,
      );
      const start = Math.ceil(condition.x + condition.width) + s(8);
      drawDashes(g, start, s(y + 8), value.x - s(8) - start, s(2), s(2));
    });
    let rows = Math.max(1, shown);
    if (sorted.length > shown) {
      text(
        LIST_LEFT,
        LIST_TOP + shown * ROW_HEIGHT,
        t('dayReport.more', { count: sorted.length - shown }),
        PAPER.label,
      );
      rows++;
    }

    // A tear line under the list, then the count.
    const lineY = LIST_TOP + rows * ROW_HEIGHT + 4;
    drawDashes(g, left, s(lineY), right - left, s(8), s(4));
    text(
      LIST_LEFT,
      lineY + 16,
      t('summary.toStorage', { count: items.length }),
      PAPER.value,
    );
    // Ended with the button or Esc (C10): how much time was left. Shown only.
    const early = endedEarlyText(this.summary.remainingMs);
    if (early) rightAligned(LIST_RIGHT, lineY + 16, early, PAPER.value);

    centred(
      384,
      t('summary.stats', {
        dug: stats.targetsDug,
        broken: stats.itemsBroken,
      }),
      PAPER.label,
    );

    const { completedSets } = this.summary;
    if (completedSets.length > 0) {
      centred(
        404,
        t('summary.setComplete', { sets: completedSets.join(', ') }),
        PAPER.red,
      );
      // What the set gives (P10): the selling perks are set rewards now, so
      // the moment you earn one is worth spelling out.
      const rewards = this.summary.setRewards ?? [];
      if (rewards.length > 0) centred(424, rewards.join(' / '), PAPER.red);
    }

    const back = createMenuButton(this, s(MIN_WIDTH / 2), s(474), k, {
      label: t('dayReport.back'),
      look: 'orange',
      width: 280,
      height: 52,
      cap: 14,
      onClick: () => fadeTo(this, SceneKey.Shop),
    });
    drawBarcode(g, left, s(474), s(24), Math.max(1, Math.round(2 * k)));
    content.add(back);
    new Menu(this, [back]);
    this.finish(backdrop, dim, content);
  }

  /**
   * Places the screen on every resize, then fades it in. A different UI
   * scale, or switching between the phone and desktop layouts, needs every
   * size redone: then it rebuilds the screen.
   */
  private finish(
    backdrop: ReturnType<typeof addBackdrop>,
    dim: Phaser.GameObjects.Rectangle,
    content: Phaser.GameObjects.Container,
    /** The phone layout's top edge, under the band (else the safe area's). */
    top?: () => number,
  ): void {
    onLayout(this, (width, height) => {
      const fit = sceneFit(this);
      if (fit.compact !== this.compact || Math.abs(fit.k - this.k) > 0.001) {
        this.scene.restart(this.summary);
        return;
      }
      content.setPosition(fit.safe.x, top ? top() : fit.safe.y);
      backdrop?.setDisplaySize(width, height);
      dim.setSize(width, height);
    });
    for (const layer of [dim, content]) layer.setAlpha(0);
    this.tweens.add({ targets: [dim, content], alpha: 1, duration: 200 });
  }

  /**
   * The phone layout (M4), in the 480x224 phone design: the ticket fills the
   * screen; the title and the day on one row, the finds across the whole
   * width, then the counts beside a big Back to shop button.
   */
  private createPhone(): void {
    const k = this.k;
    const s = (n: number) => px(n, k);
    const backdrop = addBackdrop(this);
    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.45).setOrigin(0);
    const content = this.add.container();
    const g = this.add.graphics();
    content.add(g);
    // Under the top band, so the money and pause don't cover the title.
    const band = sceneBand(this);
    const room = (this.scale.height - band.height - band.margin) / k;
    const box = {
      x: 6,
      y: 6,
      w: COMPACT_WIDTH - 12,
      h: Math.floor(Math.min(COMPACT_HEIGHT - 12, room)),
    };
    drawTicket(g, s(box.x), s(box.y), s(box.w), s(box.h), k);
    const LEFT = box.x + 14;
    const RIGHT = box.x + box.w - 14;
    const font = bodyFontFor(8 * k);
    const add = (x: number, y: number, value: string, tint: number) => {
      const label = this.add
        .bitmapText(s(x), s(y), font.font, value, font.size)
        .setTint(tint);
      content.add(label);
      return label;
    };
    const atRight = (x: number, y: number, value: string, tint: number) => {
      const label = add(0, y, value, tint);
      label.x = Math.floor(s(x) - label.width);
      return label;
    };

    const { items, stats, completedSets } = this.summary;
    const title = createHeading(
      this,
      0,
      s(22),
      t('summary.title'),
      12,
      k,
      PAPER.red,
    );
    title.x = s(LEFT);
    content.add(title);
    atRight(
      RIGHT,
      18,
      t('summary.day', {
        day: this.summary.day,
        place: this.summary.locationName,
      }),
      PAPER.label,
    );
    drawDashes(g, s(LEFT), s(36), s(RIGHT - LEFT), s(8), s(4));

    // The finds: as many rows as fit above the footer, then "+N more".
    const ROW = 16;
    const TOP = 42;
    const FOOTER = box.y + box.h - 40;
    // Extra lines under the finds (the footer has no room for them).
    const lines: { text: string; tint: number }[] = [];
    const early = endedEarlyText(this.summary.remainingMs);
    if (early) lines.push({ text: early, tint: PAPER.value });
    if (completedSets.length > 0) {
      lines.push({
        text: t('summary.setComplete', { sets: completedSets.join(', ') }),
        tint: PAPER.red,
      });
    }
    const maxRows = Math.floor((FOOTER - 4 - TOP) / ROW) - lines.length;
    const sorted = sortByRarity(items);
    if (sorted.length === 0) add(LEFT, TOP, t('summary.empty'), PAPER.label);
    const shown = sorted.length > maxRows ? maxRows - 1 : sorted.length;
    const conditionX = LEFT + Math.round((RIGHT - LEFT) * 0.45);
    sorted.slice(0, shown).forEach((item, i) => {
      const y = TOP + i * ROW;
      const def = itemDefOf(item);
      g.fillStyle(PAPER.border).fillRect(s(LEFT), s(y - 1), s(10), s(10));
      g.fillStyle(RARITY_COLORS[def.rarity]);
      g.fillRect(s(LEFT) + s(2), s(y + 1), s(10) - 2 * s(2), s(10) - 2 * s(2));
      add(LEFT + 16, y, itemName(def), PAPER.value);
      const condition = add(
        conditionX,
        y,
        conditionText(item.condition),
        PAPER.label,
      );
      const estimate = estimateFor(gameStore.get(), item);
      const value = atRight(
        RIGHT,
        y,
        estimateText(estimate, item),
        estimate.kind === 'exact' ? PAPER.value : PAPER.label,
      );
      const start = Math.ceil(condition.x + condition.width) + s(6);
      drawDashes(g, start, s(y + 6), value.x - s(6) - start, s(2), s(2));
    });
    let row = Math.max(1, shown);
    if (sorted.length > shown) {
      add(
        LEFT,
        TOP + shown * ROW,
        t('dayReport.more', { count: sorted.length - shown }),
        PAPER.label,
      );
      row++;
    }
    for (const line of lines)
      add(LEFT, TOP + row++ * ROW, line.text, line.tint);

    // Footer: the counts on the left, the button on the right.
    drawDashes(g, s(LEFT), s(FOOTER), s(RIGHT - LEFT), s(8), s(4));
    add(
      LEFT,
      FOOTER + 8,
      t('summary.toStorage', { count: items.length }),
      PAPER.value,
    );
    add(
      LEFT,
      FOOTER + 22,
      t('summary.stats', { dug: stats.targetsDug, broken: stats.itemsBroken }),
      PAPER.label,
    );
    const BUTTON = { width: 150, height: 30 };
    const back = createMenuButton(
      this,
      s(RIGHT - BUTTON.width / 2),
      s(FOOTER + 6 + BUTTON.height / 2),
      k,
      {
        label: t('dayReport.back'),
        look: 'orange',
        width: BUTTON.width,
        height: BUTTON.height,
        cap: 10,
        onClick: () => fadeTo(this, SceneKey.Shop),
      },
    );
    content.add(back);
    new Menu(this, [back]);
    this.finish(backdrop, dim, content, () => band.height - s(box.y));
  }
}
