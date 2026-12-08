import Phaser from 'phaser';
import { t } from '../i18n';
import { milestoneName, milestoneStory, milestoneTodo } from '../i18n/content';
import { playSfx } from '../audio/audio';
import { HOARD_MILESTONES } from '../data/objective';
import { MAP_PIECE_SIZE, MAP_PIECES } from '../data/treasureMap';
import {
  foundPieces,
  isMilestoneMet,
  mapPieces,
  nextMilestone,
  pieceIndex,
} from '../systems/objective';
import type { GameState } from '../systems/state';
import { makeClickable } from '../ui/clickable';
import { COLORS } from '../ui/colors';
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
const SIZE = { width: 800, height: 470 };
const PAD = 24;
const BAND_HEIGHT = 46;
/** A piece not found yet: its shape, faint, where it goes. */
const MISSING_ALPHA = 0.18;
const GLOW = 0xf7d27a;
const LIST = { gap: 32, row: 24 };
const STORY_GAP = 18;
const BUTTON = { width: 112, height: 44 };

export interface TreasureMapPanelOptions {
  state: Readonly<GameState>;
  /** Milestone ids just reached: their pieces glow and the first is shown. */
  fresh: readonly string[];
  k: number;
  onClose: () => void;
}

/**
 * Grandpa's map (P9), opened from the wall map or by itself when a milestone
 * is reached (the reward moment). The map with the pieces found, a list of
 * every step with Grandpa's note for the chosen one, and the next step.
 *
 * Like CalendarPanel: a dark layer catches clicks, and the shop sends it
 * every key while it's open (handleKey).
 */
export class TreasureMapPanel {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly options: TreasureMapPanelOptions;
  private readonly rows: Phaser.GameObjects.BitmapText[] = [];
  private readonly story: Phaser.GameObjects.BitmapText;
  private selected = 0;
  private closed = false;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    options: TreasureMapPanelOptions,
  ) {
    this.scene = scene;
    this.options = options;
    const { state, fresh, k } = options;
    const p = (length: number) => px(length, k);
    this.root = scene.add.container();
    parent.add(this.root);

    const width = p(SIZE.width);
    const height = p(SIZE.height);
    const x = Math.floor((p(MIN_WIDTH) - width) / 2);
    const y = Math.floor((p(MIN_HEIGHT) - height) / 2);
    const left = x + p(PAD);
    const top = y + p(BAND_HEIGHT) + p(16);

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
    drawTicket(paper, x, y, width, height, k);
    this.root.add([
      shade,
      paper,
      createHeading(
        scene,
        x + Math.floor(width / 2),
        y + Math.floor(p(BAND_HEIGHT) / 2),
        t('treasureMap.title'),
        18,
        k,
        PAPER.red,
      ),
    ]);

    // The map: the pieces found stack into it, the rest are faint shapes.
    // Whole game pixels per art pixel, so the pixels stay square.
    const unit = Math.max(1, Math.round(k));
    const found = foundPieces(state);
    const glow = fresh.map((id) => pieceIndex(id)).filter((i) => i >= 0);
    const piece = (i: number, dx = 0, dy = 0) =>
      scene.add
        .image(left + dx, top + dy, MAP_PIECES[i].key)
        .setOrigin(0)
        .setScale(unit);
    MAP_PIECES.forEach((_, i) => {
      if (!found[i]) {
        this.root.add(
          piece(i).setTintFill(PAPER.dashes).setAlpha(MISSING_ALPHA),
        );
        return;
      }
      // Just found: a gold line around it that pulses a few times.
      if (glow.includes(i)) {
        const outline = [
          [-unit, 0],
          [unit, 0],
          [0, -unit],
          [0, unit],
        ].map(([dx, dy]) => piece(i, 2 * dx, 2 * dy).setTintFill(GLOW));
        this.root.add(outline);
        scene.tweens.add({
          targets: outline,
          alpha: 0.2,
          duration: 450,
          yoyo: true,
          repeat: 3,
        });
      }
      this.root.add(piece(i));
    });
    const mapBottom = top + MAP_PIECE_SIZE.height * unit;
    this.root.add([
      this.text(
        left,
        mapBottom + p(12),
        t('objective.pieces', mapPieces(state)),
        11,
        PAPER.value,
      ),
    ]);

    // Every step: its name if reached, ??? if not. Click one to read it.
    const listX = left + MAP_PIECE_SIZE.width * unit + p(LIST.gap);
    const columnWidth = x + width - p(PAD) - listX;
    HOARD_MILESTONES.forEach((m, i) => {
      const met = isMilestoneMet(state, m);
      const row = this.text(
        listX,
        top + i * p(LIST.row),
        met ? milestoneName(m) : '???',
        11,
        met ? PAPER.value : PAPER.dashes,
      );
      if (met) {
        row.setInteractive({ useHandCursor: true });
        makeClickable(row);
        row.on('pointerdown', () => this.select(i));
      }
      this.rows.push(row);
    });
    const storyTop = top + HOARD_MILESTONES.length * p(LIST.row) + p(STORY_GAP);
    drawDashes(paper, listX, storyTop - p(10), columnWidth, p(8), p(3));
    this.story = this.text(listX, storyTop, '', 10, PAPER.label).setMaxWidth(
      columnWidth,
    );
    this.root.add([...this.rows, this.story]);

    // The next step, and Close.
    const bottomY = y + height - p(PAD) - Math.floor(p(BUTTON.height) / 2);
    const next = nextMilestone(state);
    this.root.add([
      this.text(
        left,
        bottomY - Math.floor(bodyFontFor(10 * k).height / 2),
        next
          ? t('objective.next', { todo: milestoneTodo(next) })
          : t('treasureMap.done'),
        10,
        PAPER.red,
      ).setMaxWidth(width - 2 * p(PAD) - p(BUTTON.width) - p(20)),
      createMenuButton(
        scene,
        x + width - p(PAD) - Math.floor(p(BUTTON.width) / 2),
        bottomY,
        k,
        {
          label: t('common.close'),
          look: 'orange',
          width: BUTTON.width,
          height: BUTTON.height,
          cap: 14,
          onClick: () => this.close(),
        },
      ),
    ]);

    // Opens on what was just reached, else on the latest step reached.
    const firstFresh = HOARD_MILESTONES.findIndex((m) => fresh.includes(m.id));
    const lastMet = HOARD_MILESTONES.reduce(
      (last, m, i) => (isMilestoneMet(state, m) ? i : last),
      0,
    );
    this.select(firstFresh >= 0 ? firstFresh : lastMet);
    if (fresh.length > 0) playSfx('revealEpic');
  }

  handleKey(event: KeyboardEvent): void {
    switch (event.key) {
      case 'Enter':
      case ' ':
      case 'Escape':
        // The held key that opened it must not close it again.
        if (!event.repeat) this.close();
        return;
      case 'ArrowUp':
        return this.step(-1);
      case 'ArrowDown':
        return this.step(1);
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.root.destroy();
    this.options.onClose();
  }

  /** Moves to the previous or next step that was reached. */
  private step(direction: number): void {
    const { state } = this.options;
    for (
      let i = this.selected + direction;
      i >= 0 && i < HOARD_MILESTONES.length;
      i += direction
    ) {
      if (isMilestoneMet(state, HOARD_MILESTONES[i])) return this.select(i);
    }
  }

  private select(index: number): void {
    this.selected = index;
    const { state } = this.options;
    this.rows.forEach((row, i) => {
      if (!isMilestoneMet(state, HOARD_MILESTONES[i])) return;
      row.setTint(i === index ? PAPER.red : PAPER.value);
    });
    this.story.setText(milestoneStory(HOARD_MILESTONES[index]));
  }

  /** Body text with its top left at x, y. */
  private text(
    x: number,
    y: number,
    value: string,
    cap: number,
    tint: number,
  ): Phaser.GameObjects.BitmapText {
    const font = bodyFontFor(cap * this.options.k);
    return this.scene.add
      .bitmapText(x, y, font.font, value, font.size)
      .setTint(tint);
  }
}
