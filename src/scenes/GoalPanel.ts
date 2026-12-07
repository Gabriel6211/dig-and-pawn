import Phaser from 'phaser';
import { t } from '../i18n';
import {
  GOAL_PERK,
  goalFullText,
  goalProgressText,
  isGoalDone,
  offeredGoal,
  perkLevelsText,
  perkName,
  perkProgress,
  perkPointsText,
  todaysGoal,
} from '../systems/shopGoals';
import type { GameState } from '../systems/state';
import { activeBonuses } from '../systems/shopBonuses';
import { COLORS, paletteColor } from '../ui/colors';
import {
  createMenuButton,
  drawDashes,
  drawTicket,
  PAPER,
  TIP_WEIGHT,
} from '../ui/menuStyle';
import { drawPixelIcon } from '../ui/Button';
import { DAILY_EVENT_ICONS } from '../ui/dailyEventIcons';
import { type PixelIcon, SHOP_ICONS } from '../ui/shopTheme';
import { isTouchDevice } from '../ui/touch';
import type { ModifierStat } from '../types/upgrades';
import { bodyFontFor } from '../ui/pixelFont';
import { MIN_HEIGHT, MIN_WIDTH, px } from './layout';

// Design pixels of the 960x540 safe area; scaled by k with px().
const WIDTH = 600;
/** The goal page's paragraphs wrap to this. */
const GOAL_TEXT = 500;
/** The bonus list: its width, a row's height and its icon's size. */
const LIST_WIDTH = 420;
const ROW_HEIGHT = 26;
const ICON = 20;
const BAR = { width: 140, height: 10 };
/** The page tabs and the dashes under them, above the first paragraph. */
const HEADER = 76;
const PAD = 28;
const BUTTON = { width: 150, height: 44, gap: 16 };
const TAB = { width: 200, height: 34, gap: 10 };
const DONE_INK = paletteColor('F');

type Page = 'goal' | 'bonuses';

export interface GoalPanelOptions {
  state: Readonly<GameState>;
  /** The shop's UI scale. */
  k: number;
  /** Accept (true) or decline (false) today's offered goal. */
  onAnswer: (accept: boolean) => void;
  onClose: () => void;
}

/**
 * The shop's notice board (E9) as a paper note with two pages, in the paper
 * style of the day report:
 * - Today's goal: what it asks, how, and the perk it adds a point to. While
 *   it's offered: Accept or Decline (Enter accepts, Esc closes and keeps the
 *   offer). Otherwise how it's going, and Close.
 * - Bonuses: every bonus the player has now (upgrades, sets, perks, today's
 *   event), its total and where it comes from (activeBonuses).
 * The tabs on top (or the arrow keys) switch pages.
 *
 * Like CalendarPanel, a dark layer catches clicks, and the shop sends it
 * every key while it's open (handleKey).
 */
export class GoalPanel {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Container;
  private readonly options: GoalPanelOptions;
  private readonly offered: boolean;
  private page: Page = 'goal';
  private closed = false;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    options: GoalPanelOptions,
  ) {
    this.scene = scene;
    this.options = options;
    const { k } = options;
    const p = (length: number) => px(length, k);
    this.root = scene.add.container();
    parent.add(this.root);
    this.offered = offeredGoal(options.state) !== null;

    // A dark layer bigger than any screen, which eats clicks.
    const shade = scene.add
      .rectangle(
        -5000,
        -5000,
        10000 + p(MIN_WIDTH),
        10000 + p(MIN_HEIGHT),
        COLORS.shade,
        0.78,
      )
      .setOrigin(0)
      .setInteractive();
    this.body = scene.add.container();
    this.root.add([shade, this.body]);
    this.build();
    this.root.setAlpha(0);
    scene.tweens.add({ targets: this.root, alpha: 1, duration: 150 });
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  handleKey(event: KeyboardEvent): void {
    // The held key that opened it must not answer or close it.
    if (event.repeat) return;
    if (event.key === 'Escape') this.close();
    else if (['ArrowLeft', 'ArrowRight', 'Tab'].includes(event.key)) {
      event.preventDefault();
      this.show(this.page === 'goal' ? 'bonuses' : 'goal');
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (this.offered && this.page === 'goal') this.answer(true);
      else this.close();
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.scene.tweens.killTweensOf(this.root);
    this.root.destroy();
    this.options.onClose();
  }

  private show(page: Page): void {
    if (this.closed || page === this.page) return;
    this.page = page;
    this.build();
  }

  private answer(accept: boolean): void {
    this.options.onAnswer(accept);
    this.close();
  }

  /** (Re)draws the note for the current page. */
  private build(): void {
    const { scene } = this;
    const { k } = this.options;
    const p = (length: number) => px(length, k);
    this.body.removeAll(true);

    // Both pages are measured so the note keeps one size when switching.
    const goal = this.goalTexts();
    const bonuses = this.bonusRows();
    const [content, other] =
      this.page === 'goal' ? [goal, bonuses] : [bonuses, goal];
    for (const object of other.objects) object.destroy();
    const contentHeight = Math.max(goal.height, bonuses.height);
    const height =
      HEADER + Math.ceil(contentHeight / k) + 28 + BUTTON.height + PAD;
    const x = Math.floor((MIN_WIDTH - WIDTH) / 2);
    const y = Math.floor((MIN_HEIGHT - height) / 2);

    const paper = scene.add.graphics();
    drawTicket(paper, p(x), p(y), p(WIDTH), p(height), k);
    drawDashes(paper, p(x + PAD), p(y + 60), p(WIDTH - 2 * PAD), p(8), p(3));
    this.body.add(paper);

    const tabY = p(y + 34);
    const half = (TAB.width + TAB.gap) / 2;
    const tab = (centreX: number, label: string, page: Page) =>
      createMenuButton(scene, p(centreX), tabY, k, {
        label,
        look: this.page === page ? 'orange' : 'wood',
        width: TAB.width,
        height: TAB.height,
        cap: 12,
        onClick: () => this.show(page),
      });
    this.body.add([
      tab(MIN_WIDTH / 2 - half, t('board.goalTab'), 'goal'),
      tab(MIN_WIDTH / 2 + half, t('board.bonusTab'), 'bonuses'),
    ]);

    content.place(p(x + PAD), p(y + HEADER), p(WIDTH - 2 * PAD));
    this.body.add(content.objects);

    const buttonY = p(y + height - PAD - BUTTON.height / 2);
    const button = (
      centreX: number,
      label: string,
      look: 'orange' | 'wood',
      onClick: () => void,
    ) =>
      createMenuButton(scene, p(centreX), buttonY, k, {
        label,
        look,
        width: BUTTON.width,
        height: BUTTON.height,
        cap: 14,
        onClick,
      });
    if (this.offered && this.page === 'goal') {
      const gap = (BUTTON.width + BUTTON.gap) / 2;
      this.body.add([
        // Accept always on the right (owner's choice).
        button(MIN_WIDTH / 2 - gap, t('goal.decline'), 'wood', () =>
          this.answer(false),
        ),
        button(MIN_WIDTH / 2 + gap, t('goal.accept'), 'orange', () =>
          this.answer(true),
        ),
      ]);
    } else {
      this.body.add(
        button(MIN_WIDTH / 2, t('common.close'), 'orange', () => this.close()),
      );
    }
  }

  private text(value: string, cap: number, tint: number) {
    const font = bodyFontFor(cap * this.options.k);
    return this.scene.add
      .bitmapText(0, 0, font.font, value, font.size)
      .setTint(tint);
  }

  /** Today's goal: centred lines, each wrapped to GOAL_TEXT. */
  private goalTexts(): Content {
    const { state, k } = this.options;
    const p = (length: number) => px(length, k);
    const textWidth = p(GOAL_TEXT);
    const goal = todaysGoal(state);
    // Each line: what's on it, centred as one (each part at dx/dy inside
    // the line), and the gap before it.
    type Part = Phaser.GameObjects.BitmapText | Phaser.GameObjects.Graphics;
    const lines: {
      parts: { object: Part; dx: number; dy: number }[];
      width: number;
      height: number;
      gap: number;
    }[] = [];
    const add = (value: string, cap: number, tint: number, gap: number) => {
      const text = this.text(value, cap, tint)
        .setMaxWidth(textWidth)
        .setCenterAlign();
      lines.push({
        parts: [{ object: text, dx: 0, dy: 0 }],
        width: Math.ceil(text.width),
        height: Math.ceil(text.height),
        gap: p(gap),
      });
    };
    if (!goal) {
      add(t('goal.none'), 12, PAPER.value, 0);
    } else {
      const perk = GOAL_PERK[goal.kind];
      const done = isGoalDone(goal);
      add(goalFullText(goal), 16, PAPER.value, 0);
      if (goal.status === 'accepted') {
        add(
          done
            ? t('goal.done')
            : t('goal.progress', { progress: goalProgressText(goal) }),
          12,
          done ? DONE_INK : PAPER.red,
          8,
        );
      } else if (!this.offered) {
        add(t('goal.noGoalToday'), 12, PAPER.label, 8);
      }
      if (goal.status !== 'declined' && !done) {
        add(t(`goal.how.${goal.kind}`), 10, PAPER.value, 16);
      }
      add(t('goal.rewardPoint', { perk: perkName(perk) }), 12, PAPER.red, 18);

      // How far the perk is to its next level: a bar filled to its points.
      const { points, of } = perkProgress(state, perk);
      const bar = this.scene.add.graphics();
      const barWidth = p(BAR.width);
      const line = Math.max(1, Math.round(k));
      bar.fillStyle(DONE_INK, 1);
      bar.fillRect(0, 0, Math.round((barWidth * points) / of), p(BAR.height));
      bar.lineStyle(line, PAPER.value, 1);
      bar.strokeRect(0, 0, barWidth, p(BAR.height));
      const pointsText = this.text(
        perkPointsText(state, perk),
        10,
        PAPER.label,
      );
      const gap = p(10);
      const rowHeight = Math.max(p(BAR.height), Math.ceil(pointsText.height));
      lines.push({
        parts: [
          {
            object: bar,
            dx: 0,
            dy: Math.floor((rowHeight - p(BAR.height)) / 2),
          },
          {
            object: pointsText,
            dx: barWidth + gap,
            dy: Math.floor((rowHeight - pointsText.height) / 2),
          },
        ],
        width: barWidth + gap + Math.ceil(pointsText.width),
        height: rowHeight,
        gap: p(8),
      });
      add(perkLevelsText(state, perk), 10, PAPER.value, 6);
    }
    const height = lines.reduce((sum, line) => sum + line.height + line.gap, 0);
    return {
      height,
      objects: lines.flatMap((line) => line.parts.map((part) => part.object)),
      place: (left, top, width) => {
        let lineY = top;
        for (const line of lines) {
          lineY += line.gap;
          const x = left + Math.floor((width - line.width) / 2);
          for (const { object, dx, dy } of line.parts) {
            object.setPosition(x + dx, Math.round(lineY) + dy);
          }
          lineY += line.height;
        }
      },
    };
  }

  /**
   * Bonuses: one column, SHOP then DETECTING, a row per bonus with its icon,
   * name and total. Pointing at a row (or tapping it) shows what it does and
   * where it comes from, in a tooltip under it.
   */
  private bonusRows(): Content {
    const { scene } = this;
    const { state, k } = this.options;
    const p = (length: number) => px(length, k);
    const rows = activeBonuses(state);
    if (rows.length === 0) {
      const none = this.text(t('bonus.none'), 10, PAPER.label)
        .setMaxWidth(p(GOAL_TEXT))
        .setCenterAlign();
      return {
        height: Math.ceil(none.height),
        objects: [none],
        place: (left, top, width) =>
          none.setPosition(left + Math.floor((width - none.width) / 2), top),
      };
    }
    const width = p(LIST_WIDTH);
    const icon = p(ICON);
    const rowHeight = p(ROW_HEIGHT);
    const objects: Phaser.GameObjects.GameObject[] = [];
    // [object, x, y] inside the list, made absolute by place().
    const at: [Phaser.GameObjects.Components.Transform, number, number][] = [];
    const tip = this.tooltip(width);
    let y = 0;
    for (const group of ['shop', 'dig'] as const) {
      const groupRows = rows.filter((row) => row.group === group);
      if (groupRows.length === 0) continue;
      if (y > 0) y += p(10);
      const heading = this.text(t(`bonus.${group}`), 10, PAPER.red);
      objects.push(heading);
      at.push([heading, 0, y]);
      y += Math.ceil(heading.height) + p(6);
      for (const row of groupRows) {
        const rowY = y;
        const highlight = scene.add
          .rectangle(0, 0, width, rowHeight, PAPER.label, 0)
          .setOrigin(0);
        const image = statIcon(scene, row.stat, icon);
        const label = this.text(row.label, 10, PAPER.value);
        const total = this.text(row.total, 10, PAPER.red);
        const middle = (h: number) => rowY + Math.floor((rowHeight - h) / 2);
        objects.push(highlight, image, label, total);
        at.push(
          [highlight, 0, rowY],
          [image, p(4), middle(icon)],
          [label, p(4) + icon + p(10), middle(label.height)],
          [total, width - p(6) - Math.ceil(total.width), middle(total.height)],
        );
        highlight.setInteractive();
        const show = () => {
          highlight.setFillStyle(PAPER.label, 0.18);
          tip.show(
            row.what,
            t('bonus.fromLine', { sources: row.sources }),
            highlight.x,
            highlight.y + rowHeight,
          );
        };
        const hide = () => {
          highlight.setFillStyle(PAPER.label, 0);
          tip.hide();
        };
        highlight.on('pointerover', show);
        highlight.on('pointerdown', show);
        highlight.on('pointerout', hide);
        y += rowHeight + p(2);
      }
    }
    const hint = this.text(
      t(isTouchDevice() ? 'bonus.tap' : 'bonus.hover'),
      10,
      PAPER.label,
    );
    y += p(10);
    objects.push(hint, tip.root);
    at.push([hint, Math.floor((width - hint.width) / 2), y]);
    y += Math.ceil(hint.height);
    return {
      height: y,
      objects,
      place: (left, top, areaWidth) => {
        const x0 = left + Math.floor((areaWidth - width) / 2);
        for (const [object, x, objectY] of at) {
          object.setPosition(x0 + x, top + objectY);
        }
      },
    };
  }

  /** The bonus rows' tooltip: a small paper ticket with two lines. */
  private tooltip(width: number) {
    const { scene } = this;
    const { k } = this.options;
    const p = (length: number) => px(length, k);
    const paper = scene.add.graphics();
    const what = this.text('', 10, PAPER.value).setMaxWidth(width - p(20));
    const from = this.text('', 10, PAPER.label).setMaxWidth(width - p(20));
    const root = scene.add
      .container(0, 0, [paper, what, from])
      .setVisible(false);
    return {
      root,
      show: (whatText: string, fromText: string, x: number, y: number) => {
        what.setText(whatText).setPosition(p(10), p(7));
        from
          .setText(fromText)
          .setPosition(p(10), p(7) + Math.ceil(what.height) + p(3));
        const w = Math.ceil(Math.max(what.width, from.width)) + p(20);
        const h = Math.ceil(what.height + from.height) + p(17);
        paper.clear();
        drawTicket(paper, 0, 0, w, h, k, TIP_WEIGHT);
        root.setPosition(x + p(30), y + p(2)).setVisible(true);
      },
      hide: () => root.setVisible(false),
    };
  }
}

/** A bonus's icon: its upgrade's, its event's, or coins for tips. */
function statIcon(
  scene: Phaser.Scene,
  stat: ModifierStat,
  size: number,
): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
  const art = STAT_ICONS[stat];
  if (typeof art === 'string') {
    return scene.add.image(0, 0, art).setOrigin(0).setDisplaySize(size, size);
  }
  const graphics = scene.add.graphics();
  const unit = Math.max(1, Math.floor(size / art.size));
  const offset = Math.floor((size - unit * art.size) / 2);
  drawPixelIcon(graphics, art, offset, offset, unit);
  return graphics;
}

/** Upgrade textures (art/upgradeIcons.ts) or pixel icons, per stat. */
const STAT_ICONS: Record<ModifierStat, string | PixelIcon> = {
  customersPerDay: 'upgrade-lights',
  priceTolerance: 'upgrade-velvet',
  tipChance: SHOP_ICONS.coins,
  collectorWeight: 'upgrade-cabinet',
  touristWeight: DAILY_EVENT_ICONS.festival,
  displaySlots: 'upgrade-shelf',
  cleaning: 'upgrade-cleaning',
  appraisal: 'upgrade-appraisal',
  bagSlots: 'upgrade-bag',
  runSeconds: 'upgrade-battery',
  detectorDepthCm: 'upgrade-coil',
  detectorRadius: 'upgrade-coil',
  shovelAccuracy: 'upgrade-shovel',
  rareFinds: DAILY_EVENT_ICONS['lucky-ground'],
  groundHardness: DAILY_EVENT_ICONS.rain,
  tidalTargets: DAILY_EVENT_ICONS['low-tide'],
};

/** A page's texts: their height, and where they go once the paper is sized. */
interface Content {
  height: number;
  objects: Phaser.GameObjects.GameObject[];
  /** Where the page's area starts, and its width. */
  place: (left: number, top: number, width: number) => void;
}
