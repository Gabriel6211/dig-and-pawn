import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import type { CalendarDay } from '../systems/dailyEvents';
import { Button, drawPixelIcon } from '../ui/Button';
import { makeClickable } from '../ui/clickable';
import { COLORS } from '../ui/colors';
import { DAILY_EVENT_ICONS } from '../ui/dailyEventIcons';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT, PIXEL_FONT_SIZE, TEXT_HEIGHT } from '../ui/pixelFont';
import { SHOP_THEME } from '../ui/shopTheme';
import { fontSize, MIN_HEIGHT, MIN_WIDTH, px } from './layout';

// Design pixels of the 960x540 safe area; scaled by k with px().
const COLUMNS = 7;
const PADDING = 20;
const CELL = { width: 100, height: 92, gap: 6 };
/** Between the title, the grid, the explanation and the button. */
const GAP = 12;
const DETAIL_HEIGHT = 64;
const BUTTON = { width: 120, height: 32 };
const WIDTH = COLUMNS * CELL.width + (COLUMNS - 1) * CELL.gap + 2 * PADDING;

export interface CalendarPanelOptions {
  days: readonly CalendarDay[];
  /** The shop's UI scale. */
  k: number;
  /** The shop's body text. */
  body: { font: string; size: number; height: number };
  onClose: () => void;
}

/**
 * The shop's calendar (P8): today and the days to come with their events, and
 * what the chosen day's event does. Pick a day with the mouse or the arrows.
 *
 * Like DayReportPanel, a dark layer catches clicks, and the shop sends it
 * every key while it's open (handleKey).
 */
export class CalendarPanel {
  private readonly root: Phaser.GameObjects.Container;
  private readonly options: CalendarPanelOptions;
  private readonly grid: Phaser.GameObjects.Graphics;
  private readonly cells: { x: number; y: number }[];
  private readonly title: Phaser.GameObjects.BitmapText;
  private readonly explanation: Phaser.GameObjects.BitmapText;
  private selected: number;
  private closed = false;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    options: CalendarPanelOptions,
  ) {
    this.options = options;
    const { days, k, body } = options;
    const p = (length: number) => px(length, k);
    this.root = scene.add.container();
    parent.add(this.root);
    const titleSize = fontSize(PIXEL_FONT_SIZE, k);
    const titleHeight = (TEXT_HEIGHT * titleSize) / PIXEL_FONT_SIZE;

    const step = {
      x: p(CELL.width + CELL.gap),
      y: p(CELL.height + CELL.gap),
    };
    const rows = Math.ceil(days.length / COLUMNS);
    const gridHeight = rows * step.y - p(CELL.gap);
    const width = p(WIDTH);
    const height =
      2 * p(PADDING) +
      titleHeight +
      gridHeight +
      p(DETAIL_HEIGHT) +
      p(BUTTON.height) +
      3 * p(GAP);
    const x = Math.floor((p(MIN_WIDTH) - width) / 2);
    const y = Math.round((p(MIN_HEIGHT) - height) / 2);

    // A dark layer bigger than any screen, which eats clicks.
    const shade = scene.add
      .rectangle(
        -5000,
        -5000,
        10000 + p(MIN_WIDTH),
        10000 + p(MIN_HEIGHT),
        COLORS.shade,
        0.6,
      )
      .setOrigin(0)
      .setInteractive();
    const heading = scene.add
      .bitmapText(0, y + p(PADDING), PIXEL_FONT, 'CALENDAR', titleSize)
      .setTint(COLORS.gold);
    heading.x = Math.floor((p(MIN_WIDTH) - heading.width) / 2);

    const left = x + p(PADDING);
    const gridY = y + p(PADDING) + titleHeight + p(GAP);
    this.cells = days.map((_, i) => ({
      x: left + (i % COLUMNS) * step.x,
      y: gridY + Math.floor(i / COLUMNS) * step.y,
    }));
    this.grid = scene.add.graphics();
    const detailY = gridY + gridHeight + p(GAP);
    const detailWidth = width - 2 * p(PADDING);
    this.root.add([
      shade,
      new Panel(scene, x, y, width, height, 'panel', k),
      heading,
      this.grid,
      new Panel(
        scene,
        left,
        detailY,
        detailWidth,
        p(DETAIL_HEIGHT),
        'inset',
        k,
      ),
    ]);

    days.forEach(({ day, event }, i) => {
      const cell = this.cells[i];
      const middle = cell.x + Math.floor(p(CELL.width) / 2);
      const centred = (textY: number, value: string, tint: number) => {
        const text = scene.add
          .bitmapText(0, textY, body.font, value, body.size)
          .setTint(tint);
        text.x = middle - Math.floor(text.width / 2);
        this.root.add(text);
      };
      centred(
        cell.y + p(6),
        i === 0 ? `Day ${day}, today` : `Day ${day}`,
        i === 0 ? COLORS.gold : COLORS.text,
      );
      if (event) {
        const icon = DAILY_EVENT_ICONS[event.id];
        const unit = Math.max(1, p(4));
        const g = scene.add.graphics();
        drawPixelIcon(
          g,
          icon,
          middle - Math.floor((icon.size * unit) / 2),
          cell.y + p(28),
          unit,
        );
        this.root.add(g);
        centred(
          cell.y + p(CELL.height - 6) - body.height,
          event.name,
          COLORS.text,
        );
      }
      const zone = scene.add
        .zone(cell.x, cell.y, p(CELL.width), p(CELL.height))
        .setOrigin(0);
      makeClickable(zone, {
        onClick: () => {
          playSfx('uiClick');
          this.select(i);
        },
      });
      this.root.add(zone);
    });

    const textX = left + p(12);
    this.title = scene.add
      .bitmapText(textX, detailY + p(10), body.font, '', body.size)
      .setTint(COLORS.gold);
    this.explanation = scene.add
      .bitmapText(
        textX,
        detailY + p(10) + body.height + p(6),
        body.font,
        '',
        body.size,
      )
      .setTint(COLORS.text)
      .setMaxWidth(detailWidth - 2 * p(12));
    const close = new Button(
      scene,
      Math.floor(p(MIN_WIDTH) / 2),
      y + height - p(PADDING) - Math.floor(p(BUTTON.height) / 2),
      {
        label: 'Close',
        width: p(BUTTON.width),
        height: p(BUTTON.height),
        fontSize: titleSize,
        k,
        onClick: () => this.close(),
      },
    );
    this.root.add([this.title, this.explanation, close]);

    // Opens on the next event (today's, if there is one).
    this.selected = Math.max(
      0,
      days.findIndex((d) => d.event),
    );
    this.select(this.selected);
  }

  handleKey(event: KeyboardEvent): void {
    switch (event.key) {
      case 'Enter':
      case ' ':
      case 'Escape':
        // The held key that opened it must not close it again.
        if (!event.repeat) this.close();
        return;
      case 'ArrowLeft':
        return this.select(this.selected - 1);
      case 'ArrowRight':
        return this.select(this.selected + 1);
      case 'ArrowUp':
        return this.select(this.selected - COLUMNS);
      case 'ArrowDown':
        return this.select(this.selected + COLUMNS);
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.root.destroy();
    this.options.onClose();
  }

  private select(index: number): void {
    const { days, k } = this.options;
    if (index < 0 || index >= days.length) return;
    this.selected = index;
    const { day, event } = days[index];
    const when =
      index === 0 ? 'today' : index === 1 ? 'tomorrow' : `in ${index} days`;
    this.title.setText(`Day ${day} (${when}): ${event?.name ?? 'No event'}`);
    this.explanation.setText(
      event?.description ?? 'A normal day: nothing special.',
    );

    const line = Math.max(2, px(2, k));
    const w = px(CELL.width, k);
    const h = px(CELL.height, k);
    this.grid.clear();
    this.cells.forEach(({ x, y }, i) => {
      const border =
        i === index
          ? SHOP_THEME.gold
          : i === 0
            ? COLORS.text
            : SHOP_THEME.outline;
      this.grid.fillStyle(border).fillRect(x, y, w, h);
      this.grid
        .fillStyle(days[i].event ? SHOP_THEME.wood : SHOP_THEME.ink)
        .fillRect(x + line, y + line, w - 2 * line, h - 2 * line);
    });
  }
}
