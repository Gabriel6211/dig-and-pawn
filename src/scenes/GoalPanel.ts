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
  perkPips,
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
} from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import { MIN_HEIGHT, MIN_WIDTH, px } from './layout';

// Design pixels of the 960x540 safe area; scaled by k with px().
// Wide enough for the Bonuses page's two columns.
const WIDTH = 860;
/** The goal page's paragraphs wrap to this. */
const GOAL_TEXT = 560;
const COLUMN_GAP = 36;
const PIP = { width: 14, height: 10, gap: 4 };
/** The page tabs and the dashes under them, above the first paragraph. */
const HEADER = 76;
const PAD = 28;
const BUTTON = { width: 150, height: 44, gap: 16 };
const TAB = { width: 200, height: 34, gap: 10 };
/** Between a bonus row's label, its sources and its total. */
const ROW_GAP = 8;
/** Between two bonus rows. */
const ROWS_GAP = 10;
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

      // The perk's points as pips, the one this goal would add in red.
      const { points, of } = perkPips(state, perk);
      const adds = goal.status !== 'declined' && !done && points < of;
      const pips = this.scene.add.graphics();
      for (let i = 0; i < of; i++) {
        const x = i * p(PIP.width + PIP.gap);
        if (i < points || (adds && i === points)) {
          pips.fillStyle(i < points ? DONE_INK : PAPER.red, 1);
          pips.fillRect(x, 0, p(PIP.width), p(PIP.height));
        } else {
          pips.lineStyle(Math.max(1, Math.round(k)), PAPER.label, 1);
          pips.strokeRect(x, 0, p(PIP.width), p(PIP.height));
        }
      }
      const pipsWidth = of * p(PIP.width + PIP.gap) - p(PIP.gap);
      const pointsText = this.text(
        perkPointsText(state, perk),
        10,
        PAPER.label,
      );
      const gap = p(10);
      const rowHeight = Math.max(p(PIP.height), Math.ceil(pointsText.height));
      lines.push({
        parts: [
          {
            object: pips,
            dx: 0,
            dy: Math.floor((rowHeight - p(PIP.height)) / 2),
          },
          {
            object: pointsText,
            dx: pipsWidth + gap,
            dy: Math.floor((rowHeight - pointsText.height) / 2),
          },
        ],
        width: pipsWidth + gap + Math.ceil(pointsText.width),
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

  /** Bonuses: SHOP and DETECTING columns, a row per bonus (activeBonuses). */
  private bonusRows(): Content {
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
    const columnWidth = p((WIDTH - 2 * PAD - COLUMN_GAP) / 2);
    const gap = p(ROW_GAP);
    const columns = (['shop', 'dig'] as const).map((group) => {
      const heading = this.text(t(`bonus.${group}`), 12, PAPER.red);
      const groupRows = rows.filter((row) => row.group === group);
      const built = groupRows.map((row) => {
        const label = this.text(row.label, 10, PAPER.value);
        const total = this.text(row.total, 10, PAPER.red);
        const sources = this.text(row.sources, 10, PAPER.label)
          .setMaxWidth(
            Math.max(p(60), columnWidth - label.width - total.width - 3 * gap),
          )
          .setRightAlign();
        const what = this.text(row.what, 10, PAPER.label).setMaxWidth(
          columnWidth,
        );
        const top = Math.ceil(
          Math.max(label.height, total.height, sources.height),
        );
        return {
          label,
          total,
          sources,
          what,
          top,
          height: top + p(2) + Math.ceil(what.height),
        };
      });
      const none =
        built.length === 0
          ? this.text(t('bonus.groupNone'), 10, PAPER.label)
          : null;
      const headingHeight = Math.ceil(heading.height) + p(10);
      const height =
        headingHeight +
        (none
          ? Math.ceil(none.height)
          : built.reduce((sum, row) => sum + row.height, 0) +
            p(ROWS_GAP) * (built.length - 1));
      return { heading, built, none, headingHeight, height };
    });
    return {
      height: Math.max(...columns.map((column) => column.height)),
      objects: columns.flatMap((column) => [
        column.heading,
        ...(column.none ? [column.none] : []),
        ...column.built.flatMap((row) => [
          row.label,
          row.sources,
          row.total,
          row.what,
        ]),
      ]),
      place: (left, top) => {
        columns.forEach((column, i) => {
          const x = left + i * (columnWidth + p(COLUMN_GAP));
          column.heading.setPosition(x, top);
          let rowY = top + column.headingHeight;
          column.none?.setPosition(x, rowY);
          for (const row of column.built) {
            const y = Math.round(rowY);
            row.label.setPosition(x, y);
            // Right-aligned against the total, clear of the label.
            row.sources.setPosition(
              x +
                columnWidth -
                Math.ceil(row.total.width) -
                gap -
                Math.ceil(row.sources.width),
              y,
            );
            row.total.setPosition(
              x + columnWidth - Math.ceil(row.total.width),
              y,
            );
            row.what.setPosition(x, y + row.top + p(2));
            rowY += row.height + p(ROWS_GAP);
          }
        });
      },
    };
  }
}

/** A page's texts: their height, and where they go once the paper is sized. */
interface Content {
  height: number;
  objects: Phaser.GameObjects.GameObject[];
  /** Where the page's area starts, and its width. */
  place: (left: number, top: number, width: number) => void;
}
