import type Phaser from 'phaser';
import { t } from '../i18n';
import { SHOP_THEME } from '../ui/shopTheme';
import {
  type Rect,
  ShopProp,
  type ShopPropOptions,
  wallPropScale,
} from './ShopProp';

/** The calendar's art, in art pixels. */
const WIDTH = 24;
export const CALENDAR_HEIGHT = 27;
const HEIGHT = CALENDAR_HEIGHT;

const OUTLINE = SHOP_THEME.outline;
const PAPER = 0xf1e4c8;
const PAPER_EDGE = 0xc4ac80;
const SQUARE = 0xd8c49a;
const RED = 0xe43b44;
const RED_DARK = 0xa22633;
const BRASS = 0xd9a441;
/** Coloured days: [column, row, colour]. */
const MARKED = [
  [1, 0, 0x4fa3d8],
  [3, 1, RED],
  [0, 2, 0x4f9a38],
];

/** A red-topped month page hanging from a nail. */
function calendarRects(): Rect[] {
  const rects: Rect[] = [
    [11, 0, 2, 2, BRASS],
    [9, 2, 2, 2, OUTLINE],
    [13, 2, 2, 2, OUTLINE],
    [0, 4, WIDTH, 23, OUTLINE],
    [1, 5, 22, 21, PAPER],
    [1, 24, 22, 2, PAPER_EDGE],
    [1, 5, 22, 5, RED],
    [1, 9, 22, 1, RED_DARK],
    [5, 6, 2, 2, OUTLINE],
    [17, 6, 2, 2, OUTLINE],
  ];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const mark = MARKED.find(([c, r]) => c === col && r === row);
      rects.push([3 + col * 5, 12 + row * 4, 3, 3, mark?.[2] ?? SQUARE]);
    }
  }
  return rects;
}

/** The calendar on the wall (P8): opens the days to come. */
export class WallCalendar extends ShopProp {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    options: Omit<ShopPropOptions, 'name'>,
  ) {
    const art = {
      width: WIDTH,
      height: HEIGHT,
      rects: calendarRects(),
      scale: wallPropScale(options.k),
    };
    super(scene, x, y, art, {
      ...options,
      name: t('calendar.tooltip'),
      tipBelow: true,
    });
  }
}
