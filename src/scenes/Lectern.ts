import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { drawPixelIcon } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT_BOLD, PIXEL_FONT_SIZE, TEXT_HEIGHT } from '../ui/pixelFont';
import { type PixelIcon, SHOP_THEME } from '../ui/shopTheme';
import { px } from './layout';

/** The lectern's art, in art pixels; the same pixel size as the register. */
const WIDTH = 30;
const HEIGHT = 40;

type Rect = PixelIcon['rects'][number];

const OUTLINE = SHOP_THEME.outline;
// The display cases' woods and brass (DisplayCase.ts).
const CAP = 0x8a4a36;
const CAP_LIGHT = 0xb0654a;
const FRAME = 0x6b3527;
const CABINET = 0x5a2c22;
const LINE = 0x43201a;
const FEET = 0x3a1912;
const BRASS = 0xd9a441;
const BRASS_LIGHT = 0xf7d27a;
/** The book: a cover in the cases' cushion purple, cream pages, red ribbon. */
const COVER = 0x8a4a9a;
const PAGE = 0xf1e4c8;
const PAGE_SHADE = 0xd8c49a;
const PAGE_EDGE = 0xc4ac80;
const WRITING = 0xa98c64;
const RIBBON = 0xe43b44;
const RIBBON_DARK = 0xa22633;

/** The lectern, back to front. */
function lecternRects(): Rect[] {
  const rects: Rect[] = [];
  const add = (...more: Rect[]) => rects.push(...more);
  // Stepped base.
  add(
    [3, 35, 24, 5, OUTLINE],
    [4, 36, 22, 3, CABINET],
    [4, 38, 22, 1, FEET],
    [6, 32, 18, 4, OUTLINE],
    [7, 33, 16, 2, CAP],
    [7, 33, 16, 1, CAP_LIGHT],
    [4, 36, 22, 1, CAP],
  );
  // Post with an inset panel.
  add(
    [9, 18, 12, 15, OUTLINE],
    [10, 18, 10, 14, FRAME],
    [10, 18, 1, 14, CAP],
    [19, 18, 1, 14, LINE],
    [12, 21, 6, 10, LINE],
    [13, 22, 4, 8, CABINET],
    [13, 22, 4, 1, FEET],
    [10, 31, 10, 1, LINE],
  );
  // Apron under the desk, with two brass studs.
  add(
    [5, 16, 20, 5, OUTLINE],
    [6, 17, 18, 3, CABINET],
    [6, 17, 18, 1, LINE],
    [6, 19, 18, 1, FEET],
    [8, 18, 1, 1, BRASS],
    [21, 18, 1, 1, BRASS],
  );
  // The sloping desk, a little wider towards you.
  for (let y = 2; y <= 13; y++) {
    const half = 9 + Math.floor((y - 2) / 4);
    add(
      [15 - half - 4, y, 2 * half + 8, 1, OUTLINE],
      [15 - half - 3, y, 2 * half + 6, 1, y === 2 ? CAP_LIGHT : CAP],
      [15 + half + 2, y, 1, 1, FRAME],
    );
  }
  add([3, 1, 24, 1, OUTLINE]);
  // The open book: cover, then pages on the same slope.
  for (let y = 2; y <= 12; y++) {
    const half = 9 + Math.floor((y - 2) / 4);
    add(
      [15 - half - 1, y, 2 * half + 2, 1, OUTLINE],
      [15 - half, y, 2 * half, 1, COVER],
    );
  }
  for (let y = 1; y <= 11; y++) {
    const half = 8 + Math.floor(Math.max(0, y - 2) / 4);
    add(
      [15 - half, y, 2 * half, 1, PAGE],
      [15 - half, y, 1, 1, PAGE_SHADE],
      [15 + half - 1, y, 1, 1, PAGE_EDGE],
    );
  }
  add(
    // Page tops curve down to the gutter.
    [8, 0, 5, 1, OUTLINE],
    [17, 0, 5, 1, OUTLINE],
    [6, 1, 2, 1, OUTLINE],
    [22, 1, 2, 1, OUTLINE],
    [13, 1, 4, 1, OUTLINE],
    [7, 0, 1, 1, OUTLINE],
    [22, 0, 1, 1, OUTLINE],
    [14, 2, 1, 10, PAGE_EDGE],
    [15, 2, 1, 10, PAGE_SHADE],
    [13, 3, 1, 9, 0xe2d2ae],
    [5, 11, 20, 1, PAGE_SHADE],
    // Writing, and a coin drawn on the left page.
    [8, 3, 4, 1, WRITING],
    [8, 8, 5, 1, WRITING],
    [7, 10, 5, 1, WRITING],
    [9, 5, 2, 2, BRASS],
    [9, 5, 1, 1, BRASS_LIGHT],
    [17, 3, 5, 1, WRITING],
    [17, 5, 4, 1, WRITING],
    [17, 7, 5, 1, WRITING],
    [17, 9, 3, 1, WRITING],
  );
  // The ledge that holds the book, and the ribbon hanging over it.
  add(
    [0, 13, 30, 4, OUTLINE],
    [1, 14, 28, 2, CAP],
    [1, 14, 28, 1, CAP_LIGHT],
    [15, 10, 2, 9, RIBBON_DARK],
    [15, 10, 1, 9, RIBBON],
    [15, 19, 1, 1, RIBBON_DARK],
  );
  return rects;
}

/**
 * The whole lectern lit up (hover, focus): every colour lighter, and a gold
 * line around it, made of its outline drawn one art pixel bigger underneath.
 */
function litRects(): Rect[] {
  const rects = lecternRects();
  const isOutline = ([, , , , color]: Rect) => color === OUTLINE;
  const glow = rects
    .filter(isOutline)
    .map(([x, y, w, h]): Rect => [x - 1, y - 1, w + 2, h + 2, BRASS_LIGHT]);
  const lit = rects.map((rect): Rect => {
    if (isOutline(rect)) return rect;
    const [x, y, w, h, color] = rect;
    return [x, y, w, h, lighter(color)];
  });
  return [...glow, ...lit];
}

/** The colour mixed with a quarter of warm white. */
function lighter(color: number): number {
  const mix = (shift: number, to: number) => {
    const from = (color >> shift) & 0xff;
    return Math.round(from + (to - from) * 0.25) << shift;
  };
  return mix(16, 0xff) | mix(8, 0xf1) | mix(0, 0xc8);
}

export interface LecternOptions {
  /** The UI scale the shop was built at. */
  k: number;
  /** The shop's body text, for the tooltip. */
  body: { font: string; size: number; height: number };
  /** The size of the number on the paper tag (bold). */
  tagFont: number;
  /** The tooltip goes here, above the customers. */
  overlay: Phaser.GameObjects.Container;
  onOpen: () => void;
}

/**
 * The lectern with the collections book (P6): click it, or Tab to it and
 * press Enter, to open the book. All of it lights up and a tooltip shows
 * while it's pointed at. A paper tag like the price tags counts the set
 * items in storage the collection still misses.
 *
 * x/y is the middle of its base. The shop's Menu treats it like a Button.
 */
export class Lectern extends Phaser.GameObjects.Container {
  private readonly normal: Phaser.GameObjects.Graphics;
  private readonly lit: Phaser.GameObjects.Graphics;
  private readonly tag: Phaser.GameObjects.Container;
  private readonly tagBack: Phaser.GameObjects.Graphics;
  private readonly tagText: Phaser.GameObjects.BitmapText;
  private readonly tagFont: number;
  private readonly tip: Phaser.GameObjects.Container;
  private readonly k: number;
  private readonly onOpen: () => void;
  private hovered = false;
  private focused = false;
  private pressed = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    options: LecternOptions,
  ) {
    super(scene, x, y);
    this.k = options.k;
    this.tagFont = options.tagFont;
    this.onOpen = options.onOpen;
    const s = Math.max(1, Math.round(px(38, this.k) / 16));
    const left = -(WIDTH / 2) * s;
    const top = -HEIGHT * s;
    const draw = (rects: Rect[]) => {
      const g = scene.make.graphics({}, false);
      g.fillStyle(0x000000, 0.35).fillRect(left + 2 * s, -s, 26 * s, 2 * s);
      return drawPixelIcon(g, { size: HEIGHT, rects }, left, top, s);
    };
    this.normal = draw(lecternRects());
    this.lit = draw(litRects());

    this.tagBack = scene.make.graphics({}, false);
    this.tagText = scene.make
      .bitmapText({ font: PIXEL_FONT_BOLD, size: this.tagFont }, false)
      .setTint(0x3a1a10);
    this.tag = scene.make
      .container({ x: left + s, y: top + 16 * s }, false)
      .setRotation(Phaser.Math.DegToRad(-6));
    this.tag.add([this.tagBack, this.tagText]);
    this.add([this.normal, this.lit, this.tag]);

    const { body, overlay } = options;
    const padX = px(8, this.k);
    const label = scene.add.bitmapText(
      padX,
      px(6, this.k),
      body.font,
      'Collections',
      body.size,
    );
    const tipW = Math.ceil(label.width) + 2 * padX;
    const tipH = body.height + px(12, this.k);
    const tipX = Math.max(x - Math.floor(tipW / 2), px(8, this.k));
    this.tip = scene.add.container(tipX, y + top - tipH - px(6, this.k), [
      new Panel(scene, 0, 0, tipW, tipH, 'tooltip', this.k),
      label,
    ]);
    overlay.add(this.tip);

    // A Container's hit area is centred on it, so it's shifted up here.
    this.setSize(WIDTH * s, HEIGHT * s);
    this.setInteractive(
      new Phaser.Geom.Rectangle(0, -(HEIGHT / 2) * s, WIDTH * s, HEIGHT * s),
      Phaser.Geom.Rectangle.Contains,
    );
    this.on('pointerover', () => {
      this.hovered = true;
      this.emit('hover');
      this.draw();
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.pressed = false;
      this.draw();
      this.emit('unhover');
    });
    // Only a press that began here counts: not an item dropped on it.
    this.on('pointerdown', () => (this.pressed = true));
    this.on('pointerup', () => {
      if (this.pressed) this.press();
      this.pressed = false;
    });
    this.setCount(0);
    this.draw();
    scene.add.existing(this);
  }

  setFocused(focused: boolean): this {
    this.focused = focused;
    this.draw();
    return this;
  }

  press(): void {
    playSfx('uiClick');
    this.onOpen();
  }

  /** The number on the paper tag; no tag for 0. */
  setCount(count: number): this {
    this.tag.setVisible(count > 0);
    this.tagText.setText(`${count}`);
    const line = Math.max(1, px(1.8, this.k));
    const padX = px(5, this.k);
    const padY = px(4, this.k);
    const w = Math.ceil(this.tagText.width) + 2 * padX;
    const h = (TEXT_HEIGHT * this.tagFont) / PIXEL_FONT_SIZE + 2 * padY;
    this.tagBack
      .clear()
      .fillStyle(OUTLINE)
      .fillRect(-line, -line, w + 2 * line, h + 2 * line)
      .fillStyle(PAGE)
      .fillRect(0, 0, w, h)
      .fillStyle(0x000000, 0.3)
      .fillRect(0, h - line, w, line);
    this.tagText.setPosition(padX, padY);
    return this;
  }

  private draw(): void {
    const on = this.hovered || this.focused;
    this.normal.setVisible(!on);
    this.lit.setVisible(on);
    this.tip.setVisible(on);
  }
}
