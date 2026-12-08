import Phaser from 'phaser';
import { SHOP_PERK_LEVELS } from '../data/balance';
import { t } from '../i18n';
import {
  GOAL_PERK,
  goalFullText,
  goalProgressText,
  isGoalDone,
  offeredGoal,
  perkName,
  perkNextText,
  perkNowText,
  perkStatusText,
  todaysGoal,
} from '../systems/shopGoals';
import {
  levelProgress,
  perkLevel,
  SHOP_PERK_IDS,
  type ShopPerkId,
} from '../systems/shopPerks';
import type { GameState } from '../systems/state';
import { drawPixelIcon } from '../ui/Button';
import { COLORS, paletteColor } from '../ui/colors';
import { createMenuButton, drawDashes, PAPER } from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import type { PixelIcon } from '../ui/shopTheme';
import { MIN_HEIGHT, MIN_WIDTH, px } from './layout';

/*
 * The owner's design (Claude Design canvas "notice board note", Option A,
 * notice-board-note-spec.md): paper tabs on top, a fixed 580x400 sheet that
 * never changes size between tabs, the reward card beside the goal. Numbers
 * are design pixels of the 960x540 safe area, scaled by k with px().
 */
const NOTE = { width: 580, tabRow: 50, height: 400 };
/** The paper's border (drawn like drawTicket's) and padding. */
const BORDER = 4;
const PAD = { x: 24, y: 20 };
const INNER = {
  width: NOTE.width - 2 * BORDER - 2 * PAD.x,
  height: NOTE.height - 2 * BORDER - 2 * PAD.y,
};
const FOOTER = 44;
/** Gap on each side of the dashed line above the footer. */
const DIVIDER_GAP = 14;
const BODY = INNER.height - 2 * DIVIDER_GAP - 3 - FOOTER;
const REWARD_CARD = 232;
const COLUMN_GAP = 20;
const BUTTON = { width: 150, cap: 14 };
const TAB = { activeHeight: 44, height: 38, pad: 16, gap: 6 };
const PIP = { size: 12, line: 2, gap: 4 };
const CARD_GAP = 12;

const C = paletteColor;
const INK = PAPER.border;
const MUTED = PAPER.label;
const CARD = C('u');
const CARD_RULE = C('d');
const TAB_OFF = C('w');
const GREEN = C('F');
const ORANGE = C('O');
const PIP_EMPTY = PAPER.face;

type Page = 'goal' | 'perks';
/** offer: Decline/Accept. accepted: in progress. done: reached today. none: no goal. */
type GoalState = 'offer' | 'accepted' | 'done' | 'none';
type Placeable = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.Transform;

export interface GoalPanelOptions {
  state: Readonly<GameState>;
  /** The shop's UI scale. */
  k: number;
  /** Accept (true) or decline (false) today's offered goal. */
  onAnswer: (accept: boolean) => void;
  onClose: () => void;
}

/**
 * The shop's notice board (E9) as a paper note with two tabs:
 * - Today's goal: what it asks and how, and a reward card with the perk it
 *   adds a point to. While offered: Decline and Accept (Accept always on
 *   the right; Enter accepts). Then how it's going, and Close.
 * - Perks: the four perks goals give, each with its level, points and what
 *   it gives now and next.
 * Nothing is shown only on hover. The X, Esc or a tap outside the note
 * closes it; the tabs (or the arrow keys) switch pages. Like CalendarPanel,
 * the shop sends it every key while it's open (handleKey).
 */
export class GoalPanel {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly tabs: Phaser.GameObjects.Container;
  private readonly pages: Record<Page, Phaser.GameObjects.Container>;
  private readonly options: GoalPanelOptions;
  private readonly offered: boolean;
  /** The note's top-left (the tab row's), in game pixels. */
  private readonly x: number;
  private readonly y: number;
  private page: Page = 'goal';
  private closed = false;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    options: GoalPanelOptions,
  ) {
    this.scene = scene;
    this.options = options;
    const p = this.p;
    this.root = scene.add.container();
    parent.add(this.root);
    this.offered = offeredGoal(options.state) !== null;
    this.x = p(Math.floor((MIN_WIDTH - NOTE.width) / 2));
    this.y = p(Math.floor((MIN_HEIGHT - NOTE.tabRow - NOTE.height) / 2));

    // A dark layer bigger than any screen: a tap on it closes the note.
    const shade = scene.add
      .rectangle(
        -5000,
        -5000,
        10000 + p(MIN_WIDTH),
        10000 + p(MIN_HEIGHT),
        COLORS.shade,
        0.64,
      )
      .setOrigin(0)
      .setInteractive();
    shade.on('pointerdown', () => this.close());
    this.root.add(shade);
    this.root.add(this.paper());
    this.tabs = scene.add.container();
    this.pages = { goal: this.goalPage(), perks: this.perksPage() };
    this.root.add([this.pages.goal, this.pages.perks, this.tabs]);
    this.root.add(this.closeButton());
    this.show('goal');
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
      this.show(this.page === 'goal' ? 'perks' : 'goal');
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

  private readonly p = (length: number): number => px(length, this.options.k);

  private answer(accept: boolean): void {
    this.options.onAnswer(accept);
    this.close();
  }

  /** Shows one page; the paper stays, only the tabs are redrawn. */
  private show(page: Page): void {
    if (this.closed) return;
    this.page = page;
    this.pages.goal.setVisible(page === 'goal');
    this.pages.perks.setVisible(page === 'perks');
    this.drawTabs();
  }

  // --- The note ---------------------------------------------------------------

  /** Top-left of the paper's padded inside, in game pixels. */
  private get inner(): { left: number; top: number } {
    const { p } = this;
    return {
      left: this.x + p(BORDER + PAD.x),
      top: this.y + p(NOTE.tabRow + BORDER + PAD.y),
    };
  }

  /** The sheet, its pin, and a layer that keeps taps on it from closing it. */
  private paper(): Phaser.GameObjects.GameObject[] {
    const { p, scene } = this;
    const top = this.y + p(NOTE.tabRow);
    const width = p(NOTE.width);
    const height = p(NOTE.height);
    const g = scene.add.graphics();
    const line = p(BORDER);
    const shadow = p(8);
    g.fillStyle(PAPER.shadow).fillRect(
      this.x + shadow,
      top + shadow,
      width,
      height,
    );
    box(g, this.x, top, width, height, PAPER.face, INK, line);
    // A light edge inside the border, like the design's paper.
    g.fillStyle(C('W'), 0.35)
      .fillRect(this.x + line, top + line, width - 2 * line, p(3))
      .fillRect(this.x + line, top + line, p(3), height - 2 * line);
    // The pin, centred on the top edge.
    const pin = p(18);
    const pinX = this.x + Math.floor((width - pin) / 2);
    const pinY = top - p(10);
    box(g, pinX, pinY, pin, pin, C('r'), INK, p(3));
    g.fillStyle(C('k')).fillRect(pinX + p(3), pinY + p(3), p(4), p(4));
    const blocker = scene.add
      .rectangle(this.x, top, width, height, 0, 0)
      .setOrigin(0)
      .setInteractive();
    return [blocker, g];
  }

  /** Today's goal and Perks, as tabs on top of the sheet. */
  private drawTabs(): void {
    const { p, scene } = this;
    this.tabs.removeAll(true);
    const paperTop = this.y + p(NOTE.tabRow);
    let x = this.x;
    for (const page of ['goal', 'perks'] as const) {
      const active = this.page === page;
      const label = this.text(
        t(page === 'goal' ? 'board.goalTab' : 'board.perkTab'),
        10,
        INK,
      );
      const width = Math.ceil(label.width) + 2 * p(TAB.pad);
      const height = p(active ? TAB.activeHeight : TAB.height);
      const top = paperTop - height;
      const g = scene.add.graphics();
      const line = p(BORDER);
      g.fillStyle(INK).fillRect(x, top, width, height);
      g.fillStyle(active ? PAPER.face : TAB_OFF);
      // The active tab runs over the paper's border, joining the sheet.
      g.fillRect(
        x + line,
        top + line,
        width - 2 * line,
        height - line + (active ? line : 0),
      );
      label.setPosition(
        x + Math.floor((width - label.width) / 2),
        top + Math.floor((height - label.height) / 2) + (active ? p(2) : 0),
      );
      const hit = scene.add
        .rectangle(x, top, width, height, 0, 0)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => this.show(page));
      this.tabs.add([g, label, hit]);
      x += width + p(TAB.gap);
    }
  }

  private closeButton(): Phaser.GameObjects.GameObject {
    const { p } = this;
    const size = 44;
    return createMenuButton(
      this.scene,
      this.x + p(NOTE.width - size / 2),
      this.y + p(size / 2),
      this.options.k,
      {
        label: 'X',
        look: 'wood',
        width: size,
        height: size,
        cap: 14,
        onClick: () => this.close(),
      },
    );
  }

  // --- Today's goal -----------------------------------------------------------

  private goalState(): GoalState {
    if (this.offered) return 'offer';
    const goal = todaysGoal(this.options.state);
    if (goal?.status !== 'accepted') return 'none';
    return isGoalDone(goal) ? 'done' : 'accepted';
  }

  private goalPage(): Phaser.GameObjects.Container {
    const { p, scene } = this;
    const page = scene.add.container();
    const { left, top } = this.inner;
    const width = p(INNER.width);
    const state = this.goalState();
    const goal = todaysGoal(this.options.state);
    if (state === 'none' || !goal) {
      page.add(this.noGoalBody(left, top, width, goal === null));
    } else {
      page.add(this.goalBody(left, top, width, state));
    }

    const dividerY = top + p(BODY + DIVIDER_GAP);
    const g = scene.add.graphics();
    drawDashes(g, left, dividerY, width, p(8), p(3));
    page.add(g);
    const footerTop = dividerY + p(3 + DIVIDER_GAP);
    page.add(this.footer(left, footerTop, width, state));
    return page;
  }

  /** The goal and how (left), and the reward card (right). */
  private goalBody(
    left: number,
    top: number,
    width: number,
    state: GoalState,
  ): Phaser.GameObjects.GameObject[] {
    const { p } = this;
    const goal = todaysGoal(this.options.state);
    if (!goal) return [];
    const column = width - p(REWARD_CARD + COLUMN_GAP);
    const headlineText = goalFullText(goal);
    const headline = this.text(headlineText, 14, INK).setMaxWidth(column);
    // The price word ("High", "Bargain") in red, as in the design.
    // Tints count letters without the line breaks wrapping puts in.
    const wrapped = headline.getTextBounds().wrappedText || headlineText;
    for (const word of [t('shop.quick.high'), t('shop.quick.bargain')]) {
      const at = headlineText.indexOf(word);
      if (at < 0) continue;
      const breaks = wrapped.slice(0, at).split('\n').length - 1;
      headline.setCharacterTint(at - breaks, word.length, true, PAPER.red);
    }
    headline.setPosition(left, top);
    const how = this.text(t(`goal.how.${goal.kind}`), 10, INK).setMaxWidth(
      column,
    );
    // At the bottom of the column, or under the goal if that's longer.
    how.setPosition(
      left,
      Math.max(
        top + Math.ceil(headline.height) + p(12),
        top + p(BODY) - Math.ceil(how.height),
      ),
    );
    const perk = GOAL_PERK[goal.kind];
    return [
      headline,
      how,
      ...this.rewardCard(left + width - p(REWARD_CARD), top, perk, state),
    ];
  }

  /** REWARD: +1 point for the perk, where it stands, now and next. */
  private rewardCard(
    x: number,
    y: number,
    perk: ShopPerkId,
    state: GoalState,
  ): Phaser.GameObjects.GameObject[] {
    const { p, scene } = this;
    const { state: game } = this.options;
    const width = p(REWARD_CARD);
    const g = scene.add.graphics();
    box(g, x, y, width, p(BODY), CARD, CARD_RULE, p(2));
    const objects: Phaser.GameObjects.GameObject[] = [g];
    const left = x + p(12);
    const inner = width - p(24);
    let at = y + p(12);
    const put = (object: Placeable, height: number, gap: number) => {
      object.setPosition(left, at);
      objects.push(object);
      at += height + p(gap);
    };

    const label = this.text(t('board.reward'), 10, MUTED);
    put(label, Math.ceil(label.height), 6);

    const icon = p(36);
    const plus = this.text(t('board.plusOne'), 14, PAPER.red);
    const name = this.text(perkName(perk), 10, INK).setMaxWidth(
      inner - icon - p(8),
    );
    const textHeight = Math.ceil(plus.height + name.height) + p(3);
    const rowHeight = Math.max(icon, textHeight);
    objects.push(
      this.perkIcon(perk, left, at + Math.floor((rowHeight - icon) / 2), 36),
    );
    const textTop = at + Math.floor((rowHeight - textHeight) / 2);
    plus.setPosition(left + icon + p(8), textTop);
    name.setPosition(
      left + icon + p(8),
      textTop + Math.ceil(plus.height) + p(3),
    );
    objects.push(plus, name);
    at += rowHeight + p(8);

    const points = game.perkPoints[perk] ?? 0;
    const track = this.levelRow(
      left,
      at,
      points,
      state === 'done' ? 'fresh' : 'ghost',
    );
    objects.push(...track.objects);
    at += track.height + p(6);

    const status = this.text(perkStatusText(game, perk), 10, MUTED);
    put(status.setMaxWidth(inner), Math.ceil(status.height), 8);
    drawDashes(g, left, at, inner, p(4), p(2));
    at += p(2 + 8);
    const now = this.text(perkNowText(game, perk), 10, INK);
    put(now.setMaxWidth(inner), Math.ceil(now.height), 4);
    const nextText = perkNextText(game, perk);
    const next = nextText
      ? this.text(nextText, 10, MUTED)
      : this.text(t('board.topLevel'), 10, GREEN);
    put(next.setMaxWidth(inner), Math.ceil(next.height), 0);
    return objects;
  }

  /** Declined, let go, or no goal yet: says so, and the perks so far. */
  private noGoalBody(
    left: number,
    top: number,
    width: number,
    noGoalYet: boolean,
  ): Phaser.GameObjects.GameObject[] {
    const { p, scene } = this;
    const objects: Phaser.GameObjects.GameObject[] = [];
    const heading = this.text(
      noGoalYet ? t('goal.none') : t('board.noGoal'),
      14,
      INK,
    );
    const sub = noGoalYet ? null : this.text(t('board.newTomorrow'), 10, MUTED);
    const label = this.text(t('board.yourPerks'), 10, MUTED);
    const icon = p(24);
    const chips = SHOP_PERK_IDS.map((perk) =>
      this.chip(perkLevel(this.options.state.perkPoints[perk] ?? 0)),
    );
    const slot = p(110);
    const rowHeight = Math.max(icon, chips[0]?.height ?? 0);
    const height =
      Math.ceil(heading.height) +
      (sub ? p(6) + Math.ceil(sub.height) : 0) +
      p(20 + 2 + 20) +
      Math.ceil(label.height) +
      p(10) +
      rowHeight;
    let at = top + Math.floor((p(BODY) - height) / 2);
    const centre = (object: Phaser.GameObjects.BitmapText, gap: number) => {
      object.setPosition(left + Math.floor((width - object.width) / 2), at);
      objects.push(object);
      at += Math.ceil(object.height) + p(gap);
    };
    centre(heading, sub ? 6 : 20);
    if (sub) centre(sub, 20);
    const g = scene.add.graphics();
    const ruleWidth = p(300);
    drawDashes(
      g,
      left + Math.floor((width - ruleWidth) / 2),
      at,
      ruleWidth,
      p(4),
      p(2),
    );
    objects.push(g);
    at += p(2 + 20);
    centre(label, 10);
    const rowLeft =
      left + Math.floor((width - slot * SHOP_PERK_IDS.length) / 2);
    SHOP_PERK_IDS.forEach((perk, i) => {
      const chip = chips[i];
      const itemWidth = icon + p(6) + chip.width;
      const x = rowLeft + i * slot + Math.floor((slot - itemWidth) / 2);
      objects.push(
        this.perkIcon(perk, x, at + Math.floor((rowHeight - icon) / 2), 24),
      );
      chip.place(
        x + icon + p(6),
        at + Math.floor((rowHeight - chip.height) / 2),
      );
      objects.push(...chip.objects);
    });
    return objects;
  }

  /** Decline/Accept, how it's going, or Done!, with Close on the right. */
  private footer(
    left: number,
    top: number,
    width: number,
    state: GoalState,
  ): Phaser.GameObjects.GameObject[] {
    const { p, scene } = this;
    const { k } = this.options;
    const middle = top + p(FOOTER / 2);
    const button = (
      centreX: number,
      label: string,
      look: 'orange' | 'wood',
      onClick: () => void,
    ) =>
      createMenuButton(scene, centreX, middle, k, {
        label,
        look,
        width: BUTTON.width,
        height: FOOTER,
        cap: BUTTON.cap,
        onClick,
      });
    const leftX = left + p(BUTTON.width / 2);
    const rightX = left + width - p(BUTTON.width / 2);
    if (state === 'offer') {
      // Decline first, so keyboard focus ends on Accept, always on the right.
      return [
        button(leftX, t('goal.decline'), 'wood', () => this.answer(false)),
        button(rightX, t('goal.accept'), 'orange', () => this.answer(true)),
      ];
    }
    const objects: Phaser.GameObjects.GameObject[] = [
      button(rightX, t('common.close'), 'orange', () => this.close()),
    ];
    const goal = todaysGoal(this.options.state);
    if (state === 'accepted' && goal) {
      const label = this.text(t('board.inProgress'), 10, MUTED);
      const count = this.text(goalProgressText(goal), 10, PAPER.red);
      const barWidth = p(80);
      const barHeight = p(10);
      const centreY = (h: number) => middle - Math.floor(h / 2);
      label.setPosition(left, centreY(label.height));
      const countX = left + Math.ceil(label.width) + p(10);
      count.setPosition(countX, centreY(count.height));
      const barX = countX + Math.ceil(count.width) + p(10);
      const g = scene.add.graphics();
      box(
        g,
        barX,
        centreY(barHeight),
        barWidth,
        barHeight,
        PIP_EMPTY,
        INK,
        p(2),
      );
      const inside = barWidth - p(4);
      const fill = Math.round((inside * goal.progress) / goal.target);
      if (fill > 0) {
        g.fillStyle(ORANGE).fillRect(
          barX + p(2),
          centreY(barHeight) + p(2),
          fill,
          barHeight - p(4),
        );
      }
      objects.push(label, count, g);
    } else if (state === 'done') {
      const done = this.text(t('goal.done'), 14, GREEN);
      const added = this.text(t('board.pointAdded'), 10, MUTED);
      done.setPosition(left, middle - Math.floor(done.height / 2));
      added.setPosition(
        left + Math.ceil(done.width) + p(10),
        middle - Math.floor(added.height / 2),
      );
      objects.push(done, added);
    }
    return objects;
  }

  // --- Perks ------------------------------------------------------------------

  /** The four perks as a 2x2 grid of cards filling the sheet. */
  private perksPage(): Phaser.GameObjects.Container {
    const { p, scene } = this;
    const page = scene.add.container();
    const { left, top } = this.inner;
    const cardWidth = Math.floor((p(INNER.width) - p(CARD_GAP)) / 2);
    const cardHeight = Math.floor((p(INNER.height) - p(CARD_GAP)) / 2);
    SHOP_PERK_IDS.forEach((perk, i) => {
      const x = left + (i % 2) * (cardWidth + p(CARD_GAP));
      const y = top + Math.floor(i / 2) * (cardHeight + p(CARD_GAP));
      page.add(this.perkCard(perk, x, y, cardWidth, cardHeight));
    });
    return page;
  }

  private perkCard(
    perk: ShopPerkId,
    x: number,
    y: number,
    width: number,
    height: number,
  ): Phaser.GameObjects.GameObject[] {
    const { p, scene } = this;
    const { state } = this.options;
    const g = scene.add.graphics();
    box(g, x, y, width, height, CARD, CARD_RULE, p(2));
    const objects: Phaser.GameObjects.GameObject[] = [g];
    const left = x + p(12);
    const inner = width - p(24);
    let at = y + p(10);

    const icon = p(24);
    const name = this.text(perkName(perk), 10, INK).setMaxWidth(
      inner - icon - p(8),
    );
    const nameRow = Math.max(icon, Math.ceil(name.height));
    objects.push(
      this.perkIcon(perk, left, at + Math.floor((nameRow - icon) / 2), 24),
    );
    name.setPosition(
      left + icon + p(8),
      at + Math.floor((nameRow - name.height) / 2),
    );
    objects.push(name);
    at += nameRow + p(8);

    const points = state.perkPoints[perk] ?? 0;
    const level = perkLevel(points);
    const row = this.levelRow(left, at, points);
    objects.push(...row.objects);
    const { have, need } = levelProgress(points);
    const count = this.text(`${have}/${need}`, 10, MUTED);
    // Centre the digits themselves on the pips: in this font a digit fills
    // only the top of the line box, so centring the box sits them high.
    const font = this.scene.cache.bitmapFont.get(count.font).data;
    const digit = font.chars['0'.charCodeAt(0)];
    const scale = count.fontSize / font.size;
    count.setPosition(
      left + row.width + p(8),
      Math.round(
        at + row.height / 2 - (digit.yOffset + digit.height / 2) * scale,
      ),
    );
    objects.push(count);
    at += row.height + p(8);

    const now = this.text(
      perkNowText(state, perk),
      10,
      level > 0 ? INK : MUTED,
    );
    now.setMaxWidth(inner).setPosition(left, at);
    objects.push(now);
    at += Math.ceil(now.height) + p(4);
    const nextText = perkNextText(state, perk);
    const next = nextText
      ? this.text(nextText, 10, MUTED)
      : this.text(t('board.topLevel'), 10, GREEN);
    next.setMaxWidth(inner).setPosition(left, at);
    objects.push(next);
    return objects;
  }

  // --- Pieces -----------------------------------------------------------------

  /**
   * The level chip, then one evenly spaced pip per point the current level
   * takes (1, 2, then 3), so the pips always match the wins still to go.
   * `ghost`: the pip a reward would fill, dashed red. `fresh`: the point just
   * earned, in green; if it reached a level, the finished row is shown.
   */
  private levelRow(
    x: number,
    y: number,
    points: number,
    mark?: 'ghost' | 'fresh',
  ): {
    objects: Phaser.GameObjects.GameObject[];
    width: number;
    height: number;
  } {
    const { p, scene } = this;
    const level = perkLevel(points);
    const top = level >= SHOP_PERK_LEVELS.length;
    let { have, need } = levelProgress(points);
    // A point that just reached a level: show the row it finished, not the
    // empty one after it, so the green pip is visible.
    if (mark === 'fresh' && have === 0 && points > 0) {
      ({ need } = levelProgress(points - 1));
      have = need;
    }
    const ghost = mark === 'ghost' && !top ? have : -1;
    const fresh = mark === 'fresh' && points > 0 ? have - 1 : -1;
    const chip = this.chip(level);
    const size = p(PIP.size);
    const height = Math.max(chip.height, size);
    chip.place(x, y + Math.floor((height - chip.height) / 2));
    const g = scene.add.graphics();
    const start = x + chip.width + p(8);
    const pipY = y + Math.floor((height - size) / 2);
    const line = p(PIP.line);
    for (let i = 0; i < need; i++) {
      const pipX = start + i * (size + p(PIP.gap));
      if (i === ghost) {
        g.fillStyle(PIP_EMPTY).fillRect(pipX, pipY, size, size);
        dashedBorder(g, pipX, pipY, size, line, PAPER.red);
      } else {
        const filled = i < have;
        const fill =
          i === fresh || (filled && top) ? C('G') : filled ? ORANGE : PIP_EMPTY;
        box(g, pipX, pipY, size, size, fill, INK, line);
      }
    }
    return {
      objects: [...chip.objects, g],
      width: start - x + need * size + (need - 1) * p(PIP.gap),
      height,
    };
  }

  /** "LV 2": outlined at level 0, green at the top level. */
  private chip(level: number): {
    objects: Phaser.GameObjects.GameObject[];
    width: number;
    height: number;
    place: (x: number, y: number) => void;
  } {
    const { p, scene } = this;
    const top = level >= SHOP_PERK_LEVELS.length;
    const label = this.text(
      top ? t('board.max') : t('board.level', { level }),
      10,
      top ? PAPER.face : level === 0 ? MUTED : INK,
    );
    const width = Math.ceil(label.width) + p(16);
    const height = Math.ceil(label.height) + p(10);
    const g = scene.add.graphics();
    return {
      objects: [g, label],
      width,
      height,
      place: (x, y) => {
        g.clear();
        if (level === 0) {
          g.fillStyle(CARD_RULE).fillRect(x, y, width, height);
          g.fillStyle(CARD).fillRect(
            x + p(2),
            y + p(2),
            width - p(4),
            height - p(4),
          );
        } else {
          box(g, x, y, width, height, top ? GREEN : PAPER.face, INK, p(2));
        }
        label.setPosition(
          x + Math.floor((width - label.width) / 2),
          y + Math.floor((height - label.height) / 2) + p(1),
        );
      },
    };
  }

  /** A perk's 12x12 pixel icon, `size` design pixels wide. */
  private perkIcon(
    perk: ShopPerkId,
    x: number,
    y: number,
    size: number,
  ): Phaser.GameObjects.Graphics {
    const unit = Math.max(1, Math.floor(this.p(size) / 12));
    const g = this.scene.add.graphics();
    const offset = Math.floor((this.p(size) - unit * 12) / 2);
    return drawPixelIcon(g, PERK_ICONS[perk], x + offset, y + offset, unit);
  }

  private text(value: string, cap: number, tint: number) {
    const font = bodyFontFor(cap * this.options.k);
    return this.scene.add
      .bitmapText(0, 0, font.font, value, font.size)
      .setTint(tint);
  }
}

/** A filled box with a border `line` thick. */
function box(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: number,
  border: number,
  line: number,
): void {
  g.fillStyle(border).fillRect(x, y, width, height);
  g.fillStyle(fill).fillRect(
    x + line,
    y + line,
    width - 2 * line,
    height - 2 * line,
  );
}

/** A square's border in dashes `line` long: the ghost pip. */
function dashedBorder(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  line: number,
  color: number,
): void {
  g.fillStyle(color);
  for (let at = 0; at < size; at += 2 * line) {
    const dash = Math.min(line, size - at);
    g.fillRect(x + at, y, dash, line);
    g.fillRect(x + at, y + size - line, dash, line);
    g.fillRect(x, y + at, line, dash);
    g.fillRect(x + size - line, y + at, line, dash);
  }
}

/** The design's 12x12 perk icons, in palette colours. */
const ICON_COLORS: Record<string, number> = {
  k: C('e'),
  w: C('s'),
  r: C('E'),
  y: C('Y'),
  b: C('L'),
  B: C('B'),
};

function pixelMap(rows: readonly string[]): PixelIcon {
  const rects: PixelIcon['rects'] = [];
  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      const color = ICON_COLORS[cell];
      if (color !== undefined) rects.push([x, y, 1, 1, color]);
    });
  });
  return { size: 12, rects };
}

const PERK_ICONS: Record<ShopPerkId, PixelIcon> = {
  // A speech bubble.
  wordOfMouth: pixelMap([
    '............',
    '.kkkkkkkkkk.',
    'kwwwwwwwwwwk',
    'kwwwwwwwwwwk',
    'kwwkwwkwwkwk',
    'kwwwwwwwwwwk',
    '.kkkkwwkkkk.',
    '....kwk.....',
    '....kk......',
  ]),
  // A heart.
  friendlyShop: pixelMap([
    '............',
    '.kkk....kkk.',
    'krrrk..krrrk',
    'krwrrkkrrrrk',
    'krrrrrrrrrrk',
    'krrrrrrrrrrk',
    '.krrrrrrrrk.',
    '..krrrrrrk..',
    '...krrrrk...',
    '....krrk....',
    '.....kk.....',
  ]),
  // A star.
  goodName: pixelMap([
    '.....kk.....',
    '....kyyk....',
    '....kyyk....',
    'kkkkkyykkkkk',
    'kyyyyyyyyyyk',
    '.kyyyyyyyyk.',
    '..kyyyyyyk..',
    '..kyyyyyyk..',
    '.kyyykkyyyk.',
    '.kyyk..kyyk.',
    'kkkk....kkkk',
  ]),
  // A gem.
  collectors: pixelMap([
    '............',
    '...kkkkkk...',
    '..kwbbbbBk..',
    '.kwbbbbbbBk.',
    'kkkkkkkkkkkk',
    'kbbbbbbbbBBk',
    '.kbbbbbbBBk.',
    '..kbbbbBBk..',
    '...kbbBBk...',
    '....kbBk....',
    '.....kk.....',
  ]),
};
