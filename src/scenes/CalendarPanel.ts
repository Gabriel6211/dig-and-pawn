import Phaser from 'phaser';
import { t } from '../i18n';
import { eventDescription, eventName } from '../i18n/content';
import { playSfx } from '../audio/audio';
import type { CalendarDay } from '../systems/dailyEvents';
import type { DailyEventDef } from '../types/dailyEvents';
import { drawPixelIcon } from '../ui/Button';
import { makeClickable } from '../ui/clickable';
import { COLORS, paletteColor } from '../ui/colors';
import { DAILY_EVENT_ICONS } from '../ui/dailyEventIcons';
import {
  createHeading,
  createMenuButton,
  drawDashes,
  drawTicket,
  PAPER,
} from '../ui/menuStyle';
import { blockFontFor, bodyFontFor } from '../ui/pixelFont';
import { MIN_HEIGHT, MIN_WIDTH, px } from './layout';

// Design pixels of the 960x540 safe area; scaled by k with px().
const WEEKDAYS = [
  'calendar.mon',
  'calendar.tue',
  'calendar.wed',
  'calendar.thu',
  'calendar.fri',
  'calendar.sat',
  'calendar.sun',
] as const;
const COLUMNS = WEEKDAYS.length;
const PAD = 24;
const CELL = { width: 120, height: 88 };
const BAND_HEIGHT = 46;
const WEEKDAYS_HEIGHT = 28;
const DETAIL_HEIGHT = 112;
/** The dark square behind an icon, which light icons need on paper. */
const STICKER = 40;
const ICON_PIXEL = 4;
const RING = { width: 10, height: 26, rise: 12 };
const BUTTON = { width: 112, height: 44 };
const LINE = 2;
/** Height of a day's number. */
const NUMBER = 14;
/** How far a day lifts off the page under the mouse. */
const LIFT = 7;
const LIFT_MS = 130;

const C = paletteColor;
const PAST_FACE = C('u');
const SELECTED_FACE = C('y');
const HOVER_FACE = C('W');

export interface CalendarPanelOptions {
  days: readonly CalendarDay[];
  /** The shop's UI scale. */
  k: number;
  onClose: () => void;
}

/** A day you can pick. */
interface DayCell {
  /** Everything printed on the day; lifts while the mouse is over it. */
  page: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Graphics;
  shadow: Phaser.GameObjects.Graphics;
}

/**
 * The shop's calendar (P8), a page in A15's paper style: this week and the
 * days to come with their events, and what the chosen day's event does. Pick
 * a day with the mouse or the arrows.
 *
 * Each state has its own look, so they can be told apart when they meet on
 * one day: today = its number in a red circle, chosen = yellow with a thick
 * orange frame, under the mouse = white and lifted off the page.
 *
 * Like DayReportPanel, a dark layer catches clicks, and the shop sends it
 * every key while it's open (handleKey).
 */
export class CalendarPanel {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly grid: Phaser.GameObjects.Container;
  private readonly options: CalendarPanelOptions;
  private readonly cells: DayCell[] = [];
  private readonly detail: Phaser.GameObjects.Container;
  private readonly detailAt: { x: number; y: number; width: number };
  private selected: number;
  private hovered: number | null = null;
  private closed = false;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    options: CalendarPanelOptions,
  ) {
    this.scene = scene;
    this.options = options;
    const { days, k } = options;
    const p = (length: number) => px(length, k);
    this.root = scene.add.container();
    parent.add(this.root);

    // Day 1 is a Monday, so a day stays in its column all game.
    const firstColumn = (days[0].day - 1) % COLUMNS;
    const rows = Math.ceil((firstColumn + days.length) / COLUMNS);
    const line = px(LINE, k);
    const cellW = p(CELL.width);
    const cellH = p(CELL.height);
    const gridWidth = COLUMNS * cellW + line;
    const gridHeight = rows * cellH + line;
    const width = gridWidth + 2 * p(PAD);
    const height =
      p(BAND_HEIGHT) + p(WEEKDAYS_HEIGHT) + gridHeight + p(DETAIL_HEIGHT);
    const x = Math.floor((p(MIN_WIDTH) - width) / 2);
    const y = Math.round((p(MIN_HEIGHT) - height + p(RING.rise)) / 2);
    const left = x + p(PAD);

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
    this.drawBand(paper, x, y, width);
    this.root.add([
      shade,
      paper,
      createHeading(
        scene,
        x + Math.floor(width / 2),
        y + Math.floor(p(BAND_HEIGHT) / 2),
        t('calendar.title'),
        18,
        k,
        PAPER.face,
      ),
    ]);

    WEEKDAYS.forEach((name, i) => {
      this.root.add(
        this.text(
          left + i * cellW + Math.floor(cellW / 2),
          y + p(BAND_HEIGHT) + Math.floor(p(WEEKDAYS_HEIGHT) / 2),
          t(name),
          10,
          i >= 5 ? PAPER.red : PAPER.label,
        ),
      );
    });

    const gridY = y + p(BAND_HEIGHT) + p(WEEKDAYS_HEIGHT);
    this.grid = scene.add.container();
    this.root.add(this.grid);
    const at = (slot: number) => ({
      x: left + (slot % COLUMNS) * cellW,
      y: gridY + Math.floor(slot / COLUMNS) * cellH,
    });
    for (let slot = 0; slot < rows * COLUMNS; slot++) {
      const i = slot - firstColumn;
      if (i >= 0 && i < days.length) continue;
      const cell = at(slot);
      this.addOtherDay(cell.x, cell.y, i < 0 ? days[0].day + i : null);
    }
    days.forEach((day, i) => {
      const cell = at(i + firstColumn);
      this.cells.push(this.addDay(cell.x, cell.y, day, i));
    });

    const tearY = gridY + gridHeight + p(12);
    drawDashes(paper, left, tearY, gridWidth, p(8), p(3));
    const detailTop = tearY + p(3);
    const detailMiddle = Math.floor((detailTop + y + height - p(4)) / 2);
    this.detailAt = {
      x: left,
      y: detailMiddle,
      width: gridWidth - p(BUTTON.width) - p(20),
    };
    this.detail = scene.add.container();
    const close = createMenuButton(
      scene,
      left + gridWidth - Math.floor(p(BUTTON.width) / 2),
      detailMiddle,
      k,
      {
        label: t('common.close'),
        look: 'orange',
        width: BUTTON.width,
        height: BUTTON.height,
        cap: 14,
        onClick: () => this.close(),
      },
    );
    this.root.add([this.detail, close]);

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
    this.scene.tweens.killTweensOf(this.cells.map((cell) => cell.page));
    this.root.destroy();
    this.options.onClose();
  }

  /** The red top of the page and the rings it hangs from. */
  private drawBand(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
  ): void {
    const p = (length: number) => px(length, this.options.k);
    const border = p(4);
    const inner = width - 2 * border;
    g.fillStyle(PAPER.red);
    g.fillRect(x + border, y + border, inner, p(BAND_HEIGHT) - border);
    g.fillStyle(PAPER.border);
    g.fillRect(x + border, y + p(BAND_HEIGHT) - border, inner, border);
    for (const part of [0.16, 0.34, 0.66, 0.84]) {
      const ringX = x + Math.floor(width * part);
      const ringY = y - p(RING.rise);
      g.fillStyle(PAPER.border);
      g.fillRect(ringX, ringY, p(RING.width), p(RING.height));
      g.fillStyle(C('5'));
      g.fillRect(
        ringX + p(2),
        ringY + p(2),
        p(RING.width) - 2 * p(2),
        p(RING.height) - 2 * p(2),
      );
    }
  }

  /** A day that can't be picked: crossed out if it's past, or not known yet. */
  private addOtherDay(x: number, y: number, past: number | null): void {
    const { k } = this.options;
    const p = (length: number) => px(length, k);
    const g = this.scene.add.graphics();
    this.grid.add(g);
    this.drawFace(g, x, y, PAST_FACE, PAPER.dashes, px(LINE, k));
    if (past === null) return;
    this.grid.add(this.number(x, y, past, PAPER.dashes));
    // A cross in steps, as diagonal lines would blur.
    const step = p(4);
    const size = 8;
    const crossX = x + Math.floor((p(CELL.width) - size * step) / 2);
    const crossY = y + p(34);
    g.fillStyle(PAPER.dashes);
    for (let i = 0; i < size; i++) {
      g.fillRect(crossX + i * step, crossY + i * step, step, step);
      g.fillRect(crossX + i * step, crossY + (size - 1 - i) * step, step, step);
    }
  }

  private addDay(
    x: number,
    y: number,
    { day, event }: CalendarDay,
    index: number,
  ): DayCell {
    const { scene } = this;
    const p = (length: number) => px(length, this.options.k);
    const line = p(LINE);
    const w = p(CELL.width) + line;
    const h = p(CELL.height) + line;
    const middle = Math.floor(w / 2);
    // The shadow stays on the page while the day lifts off it.
    const shadow = scene.add
      .graphics({ x, y })
      .fillStyle(PAPER.border)
      .fillRect(p(5), p(5), w, h)
      .setVisible(false);
    const face = scene.add.graphics();
    const page = scene.add.container(x, y, [face]);
    this.grid.add([shadow, page]);

    if (index === 0) {
      const label = this.number(0, 0, day, PAPER.face);
      const badge = scene.add.graphics();
      const size = Math.max(p(26), Math.ceil(label.width) + p(12));
      const badgeX = p(5);
      const badgeY = p(5);
      const badgeH = p(26);
      const cut = p(4);
      badge.fillStyle(PAPER.red);
      badge.fillRect(badgeX + cut, badgeY, size - 2 * cut, badgeH);
      badge.fillRect(badgeX, badgeY + cut, size, badgeH - 2 * cut);
      badge.fillRect(
        badgeX + p(2),
        badgeY + p(2),
        size - 2 * p(2),
        badgeH - 2 * p(2),
      );
      label.setPosition(
        badgeX + Math.floor((size - label.width) / 2),
        badgeY +
          Math.floor(
            (badgeH - blockFontFor(NUMBER * this.options.k).height) / 2,
          ),
      );
      const today = this.text(
        0,
        badgeY + p(13),
        t('calendar.todayBadge'),
        10,
        PAPER.red,
      );
      today.x = w - p(8) - Math.ceil(today.width);
      page.add([badge, label, today]);
    } else {
      page.add(this.number(0, 0, day, PAPER.value));
    }
    if (event) {
      const g = scene.add.graphics();
      this.drawSticker(g, middle - Math.floor(p(STICKER) / 2), p(30), event);
      const name = this.text(
        middle,
        h - p(11),
        eventName(event),
        10,
        PAPER.value,
      );
      page.add([g, name]);
    }

    const zone = scene.add.zone(x, y, w, h).setOrigin(0);
    // Touch has no hover: a tap selects the day and shows it (M3), so the
    // page doesn't lift as the finger lands and drop as it lifts.
    zone.on('pointerover', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.wasTouch) this.hover(index, true);
    });
    zone.on('pointerout', () => this.hover(index, false));
    makeClickable(zone, {
      onClick: () => {
        playSfx('uiClick');
        this.select(index);
      },
    });
    this.root.add(zone);
    return { page, face, shadow };
  }

  private hover(index: number, over: boolean): void {
    if (this.closed || (!over && this.hovered !== index)) return;
    const before = this.hovered;
    this.hovered = over ? index : null;
    if (before !== null && before !== index) this.lift(before, false);
    this.lift(index, over);
    this.redraw();
  }

  private lift(index: number, up: boolean): void {
    const { page, shadow } = this.cells[index];
    // The shadow's y is the day's place on the page.
    const y = shadow.y - (up ? px(LIFT, this.options.k) : 0);
    this.scene.tweens.killTweensOf(page);
    this.scene.tweens.add({
      targets: page,
      y,
      duration: LIFT_MS,
      ease: up ? 'Back.Out' : 'Quad.Out',
    });
  }

  private select(index: number): void {
    if (index < 0 || index >= this.options.days.length) return;
    this.selected = index;
    this.redraw();
    this.drawDetail();
  }

  private redraw(): void {
    const thin = px(LINE, this.options.k);
    const thick = px(5, this.options.k);
    this.cells.forEach(({ face, shadow }, i) => {
      const chosen = i === this.selected;
      const over = i === this.hovered;
      face.clear();
      this.drawFace(
        face,
        0,
        0,
        chosen ? SELECTED_FACE : over ? HOVER_FACE : PAPER.face,
        chosen ? C('O') : over ? PAPER.border : PAPER.dashes,
        chosen ? thick : thin,
      );
      shadow.setVisible(over);
    });
    // On top of their neighbours' edges; the one under the mouse highest.
    for (const i of [this.selected, this.hovered]) {
      if (i === null) continue;
      this.grid.bringToTop(this.cells[i].shadow);
      this.grid.bringToTop(this.cells[i].page);
    }
  }

  private drawFace(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    fill: number,
    border: number,
    thickness: number,
  ): void {
    const { k } = this.options;
    // Neighbours share their edge lines.
    const w = px(CELL.width, k) + px(LINE, k);
    const h = px(CELL.height, k) + px(LINE, k);
    g.fillStyle(border).fillRect(x, y, w, h);
    g.fillStyle(fill).fillRect(
      x + thickness,
      y + thickness,
      w - 2 * thickness,
      h - 2 * thickness,
    );
  }

  /** What the chosen day's event does, under the grid. */
  private drawDetail(): void {
    const { days, k } = this.options;
    const p = (length: number) => px(length, k);
    const { day, event } = days[this.selected];
    const { x, y, width } = this.detailAt;
    this.detail.removeAll(true);
    let textX = x;
    if (event) {
      const g = this.scene.add.graphics();
      this.drawSticker(g, x, y - Math.floor(p(STICKER) / 2), event);
      this.detail.add(g);
      textX += p(STICKER) + p(14);
    }
    const i = this.selected;
    const when =
      i === 0
        ? t('calendar.today')
        : i === 1
          ? t('calendar.tomorrow')
          : t('calendar.inDays', { count: i });
    const weekday = t(WEEKDAYS[(day - 1) % COLUMNS]);
    const lines = [
      [t('calendar.dayLine', { weekday, day, when }), 10, PAPER.red],
      [event ? eventName(event) : t('calendar.noEvent'), 14, PAPER.value],
      [
        event ? eventDescription(event) : t('calendar.normalDay'),
        10,
        PAPER.label,
      ],
    ] as const;
    const texts = lines.map(([value, cap, tint]) => {
      const font = bodyFontFor(cap * k);
      return this.scene.add
        .bitmapText(textX, 0, font.font, value, font.size)
        .setTint(tint)
        .setMaxWidth(x + width - textX);
    });
    const gap = p(5);
    const total = texts.reduce((sum, t) => sum + t.height + gap, -gap);
    let textY = y - Math.floor(total / 2);
    for (const text of texts) {
      text.y = textY;
      textY += Math.ceil(text.height) + gap;
    }
    this.detail.add(texts);
  }

  private drawSticker(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    event: DailyEventDef,
  ): void {
    const size = px(STICKER, this.options.k);
    const icon = DAILY_EVENT_ICONS[event.id];
    const unit = Math.max(1, px(ICON_PIXEL, this.options.k));
    const inset = Math.floor((size - icon.size * unit) / 2);
    g.fillStyle(PAPER.border).fillRect(x, y, size, size);
    drawPixelIcon(g, icon, x + inset, y + inset, unit);
  }

  /** A day's number, in the corner of a cell at (x, y). */
  private number(
    x: number,
    y: number,
    day: number,
    tint: number,
  ): Phaser.GameObjects.BitmapText {
    const { k } = this.options;
    return createHeading(
      this.scene,
      0,
      0,
      `${day}`,
      NUMBER,
      k,
      tint,
    ).setPosition(x + px(10, k), y + px(10, k));
  }

  /** Text centred at (x, centreY), with capitals `cap` design pixels tall. */
  private text(
    x: number,
    centreY: number,
    value: string,
    cap: number,
    tint: number,
  ): Phaser.GameObjects.BitmapText {
    const font = bodyFontFor(cap * this.options.k);
    const text = this.scene.add
      .bitmapText(0, 0, font.font, value, font.size)
      .setTint(tint);
    return text.setPosition(
      x - Math.floor(text.width / 2),
      centreY - Math.floor(font.height / 2),
    );
  }
}
