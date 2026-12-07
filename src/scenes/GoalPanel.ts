import Phaser from 'phaser';
import { t } from '../i18n';
import {
  GOAL_PERK,
  goalFullText,
  goalProgressText,
  isGoalDone,
  offeredGoal,
  perkEffectText,
  perkName,
  perkNextText,
  perkNowText,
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
const WIDTH = 460;
/** The page tabs and the dashes under them, above the first paragraph. */
const HEADER = 76;
const PAD = 28;
const BUTTON = { width: 150, height: 44, gap: 16 };
const TAB = { width: 200, height: 34, gap: 10 };
/** Between a bonus row's label, its sources and its total. */
const ROW_GAP = 8;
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

    content.place(p(x + PAD), p(y + HEADER));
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

  /** Today's goal: centred paragraphs, each wrapped to the paper's width. */
  private goalTexts(): Content {
    const { state, k } = this.options;
    const p = (length: number) => px(length, k);
    const goal = todaysGoal(state);
    // [text, cap height, colour, gap before]
    const lines: [string, number, number, number][] = [];
    if (!goal) {
      lines.push([t('goal.none'), 12, PAPER.value, 0]);
    } else {
      const perk = GOAL_PERK[goal.kind];
      const done = isGoalDone(goal);
      lines.push([goalFullText(goal), 16, PAPER.value, 0]);
      if (goal.status === 'accepted') {
        lines.push([
          done
            ? t('goal.done')
            : t('goal.progress', { progress: goalProgressText(goal) }),
          12,
          done ? DONE_INK : PAPER.red,
          8,
        ]);
      } else if (!this.offered) {
        lines.push([t('goal.noGoalToday'), 12, PAPER.label, 8]);
      }
      if (goal.status !== 'declined' && !done) {
        lines.push([t(`goal.how.${goal.kind}`), 10, PAPER.value, 16]);
      }
      lines.push([
        t('goal.rewardPoint', { perk: perkName(perk) }),
        10,
        PAPER.value,
        16,
      ]);
      lines.push([perkNowText(state, perk), 10, PAPER.value, 2]);
      lines.push([perkNextText(state, perk), 10, PAPER.label, 2]);
      lines.push([perkEffectText(perk), 10, PAPER.label, 16]);
    }
    const textWidth = p(WIDTH - 2 * PAD);
    const texts = lines.map(([value, cap, tint]) =>
      this.text(value, cap, tint).setMaxWidth(textWidth).setCenterAlign(),
    );
    const height = texts.reduce(
      (sum, text, i) => sum + Math.ceil(text.height) + p(lines[i][3]),
      0,
    );
    return {
      height,
      objects: texts,
      place: (left, top) => {
        let lineY = top;
        texts.forEach((text, i) => {
          lineY += p(lines[i][3]);
          text.setPosition(
            left + Math.floor((textWidth - text.width) / 2),
            Math.round(lineY),
          );
          lineY += Math.ceil(text.height);
        });
      },
    };
  }

  /** Bonuses: one row per stat, "label  sources ... total". */
  private bonusRows(): Content {
    const { state, k } = this.options;
    const p = (length: number) => px(length, k);
    const textWidth = p(WIDTH - 2 * PAD);
    const rows = activeBonuses(state);
    if (rows.length === 0) {
      const none = this.text(t('bonus.none'), 10, PAPER.label)
        .setMaxWidth(textWidth)
        .setCenterAlign();
      return {
        height: Math.ceil(none.height),
        objects: [none],
        place: (left, top) =>
          none.setPosition(
            left + Math.floor((textWidth - none.width) / 2),
            top,
          ),
      };
    }
    const gap = p(ROW_GAP);
    const built = rows.map((row) => {
      const label = this.text(row.label, 10, PAPER.value);
      const total = this.text(row.total, 10, PAPER.red);
      const sources = this.text(row.sources, 10, PAPER.label).setMaxWidth(
        Math.max(p(60), textWidth - label.width - total.width - 2 * gap),
      );
      const height = Math.ceil(
        Math.max(label.height, total.height, sources.height),
      );
      return { label, total, sources, height };
    });
    const rowGap = p(6);
    const height =
      built.reduce((sum, row) => sum + row.height, 0) +
      rowGap * (built.length - 1);
    return {
      height,
      objects: built.flatMap((row) => [row.label, row.sources, row.total]),
      place: (left, top) => {
        let rowY = top;
        for (const row of built) {
          const y = Math.round(rowY);
          row.label.setPosition(left, y);
          row.sources.setPosition(left + Math.ceil(row.label.width) + gap, y);
          row.total.setPosition(
            left + textWidth - Math.ceil(row.total.width),
            y,
          );
          rowY += row.height + rowGap;
        }
      },
    };
  }
}

/** A page's texts: their height, and where they go once the paper is sized. */
interface Content {
  height: number;
  objects: Phaser.GameObjects.GameObject[];
  place: (left: number, top: number) => void;
}
