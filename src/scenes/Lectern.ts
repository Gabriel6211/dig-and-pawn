import type Phaser from 'phaser';
import { t } from '../i18n';
import { SHOP_THEME } from '../ui/shopTheme';
import { px } from './layout';
import { type Rect, ShopProp, type ShopPropOptions } from './ShopProp';

/** The lectern's art, in art pixels; the same pixel size as the register. */
const WIDTH = 30;
const HEIGHT = 40;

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

/** The lectern with the collections book (P6), which it opens. */
export class Lectern extends ShopProp {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    options: Omit<ShopPropOptions, 'name'>,
  ) {
    const art = {
      width: WIDTH,
      height: HEIGHT,
      rects: lecternRects(),
      scale: Math.max(1, Math.round(px(38, options.k) / 16)),
      shadow: 26,
    };
    super(scene, x, y, art, { ...options, name: t('book.lectern') });
  }
}
