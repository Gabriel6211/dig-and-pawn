import Phaser from 'phaser';
import { t } from '../i18n';
import {
  GOAL_PERK,
  goalProgressText,
  goalText,
  isGoalDone,
  offeredGoal,
  perkEffectText,
  perkName,
  perkProgressText,
  todaysGoal,
} from '../systems/shopGoals';
import type { GameState } from '../systems/state';
import { COLORS, paletteColor } from '../ui/colors';
import {
  createHeading,
  createMenuButton,
  drawDashes,
  drawTicket,
  PAPER,
} from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import { MIN_HEIGHT, MIN_WIDTH, px } from './layout';

// Design pixels of the 960x540 safe area; scaled by k with px().
const WIDTH = 420;
const PAD = 28;
const BUTTON = { width: 150, height: 44, gap: 16 };
const DONE_INK = paletteColor('F');

export interface GoalPanelOptions {
  state: Readonly<GameState>;
  /** The shop's UI scale. */
  k: number;
  /** Accept (true) or decline (false) today's offered goal. */
  onAnswer: (accept: boolean) => void;
  onClose: () => void;
}

/**
 * Today's goal (E9) as a note from the shop's notice board, in the paper
 * style of the day report: what it asks, which price helps, and the perk it
 * adds a point to. While it's offered: Accept or Decline (Enter accepts,
 * Esc closes and keeps the offer). Otherwise how it's going, and Close.
 *
 * Like CalendarPanel, a dark layer catches clicks, and the shop sends it
 * every key while it's open (handleKey).
 */
export class GoalPanel {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly options: GoalPanelOptions;
  private readonly offered: boolean;
  private closed = false;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    options: GoalPanelOptions,
  ) {
    this.scene = scene;
    this.options = options;
    const { state, k } = options;
    const p = (length: number) => px(length, k);
    this.root = scene.add.container();
    parent.add(this.root);
    const goal = todaysGoal(state);
    this.offered = offeredGoal(state) !== null;

    // The note's lines, top to bottom: [text, cap height, colour, gap after].
    const lines: [string, number, number, number][] = [];
    if (!goal) {
      lines.push([t('goal.none'), 12, PAPER.value, 0]);
    } else {
      const perk = GOAL_PERK[goal.kind];
      lines.push([goalText(goal), 16, PAPER.value, 10]);
      if (goal.status === 'accepted') {
        const done = isGoalDone(goal);
        lines.push([
          done
            ? t('goal.done')
            : t('goal.progress', { progress: goalProgressText(goal) }),
          12,
          done ? DONE_INK : PAPER.red,
          10,
        ]);
      } else if (!this.offered) {
        lines.push([t('goal.noGoalToday'), 12, PAPER.label, 10]);
      }
      if (goal.status !== 'declined' && !isGoalDone(goal)) {
        lines.push([t(`goal.hint.${goal.kind}`), 10, PAPER.label, 14]);
      }
      lines.push([
        t('goal.panelReward', { perk: perkName(perk) }),
        10,
        PAPER.value,
        6,
      ]);
      lines.push([perkProgressText(state, perk), 10, PAPER.label, 4]);
      lines.push([perkEffectText(perk), 10, PAPER.label, 0]);
    }

    const height =
      70 +
      lines.reduce((sum, [, cap, , gap]) => sum + cap + 8 + gap, 0) +
      30 +
      BUTTON.height +
      PAD;
    const x = Math.floor((MIN_WIDTH - WIDTH) / 2);
    const y = Math.floor((MIN_HEIGHT - height) / 2);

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
    const paper = scene.add.graphics();
    drawTicket(paper, p(x), p(y), p(WIDTH), p(height), k);
    this.root.add([
      shade,
      paper,
      createHeading(
        scene,
        p(MIN_WIDTH / 2),
        p(y + 34),
        t('goal.title'),
        18,
        k,
        PAPER.red,
      ),
    ]);
    drawDashes(paper, p(x + PAD), p(y + 56), p(WIDTH - 2 * PAD), p(8), p(3));

    let lineY = y + 70;
    for (const [value, cap, tint, gap] of lines) {
      this.root.add(this.text(p(MIN_WIDTH / 2), p(lineY), value, cap, tint));
      lineY += cap + 8 + gap;
    }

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
    if (this.offered) {
      const half = (BUTTON.width + BUTTON.gap) / 2;
      this.root.add([
        // Accept always on the right (owner's choice).
        button(MIN_WIDTH / 2 - half, t('goal.decline'), 'wood', () =>
          this.answer(false),
        ),
        button(MIN_WIDTH / 2 + half, t('goal.accept'), 'orange', () =>
          this.answer(true),
        ),
      ]);
    } else {
      this.root.add(
        button(MIN_WIDTH / 2, t('common.close'), 'orange', () => this.close()),
      );
    }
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
    else if (event.key === 'Enter' || event.key === ' ') {
      if (this.offered) this.answer(true);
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

  private answer(accept: boolean): void {
    this.options.onAnswer(accept);
    this.close();
  }

  /** A line centred on `centreX`, its top at `top`. */
  private text(
    centreX: number,
    top: number,
    value: string,
    cap: number,
    tint: number,
  ): Phaser.GameObjects.BitmapText {
    const font = bodyFontFor(cap * this.options.k);
    const text = this.scene.add
      .bitmapText(0, top, font.font, value, font.size)
      .setTint(tint);
    text.x = centreX - Math.floor(text.width / 2);
    return text;
  }
}
