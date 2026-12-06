import type Phaser from 'phaser';
import { t } from '../i18n';
import { drawPixelIcon } from '../ui/Button';
import { drawTicket, PAPER, TIP_WEIGHT } from '../ui/menuStyle';
import { SHOP_THEME } from '../ui/shopTheme';
import { px } from './layout';
import {
  type Rect,
  ShopProp,
  type ShopPropOptions,
  wallPropScale,
} from './ShopProp';

/** The board's art, in art pixels. */
const WIDTH = 30;
export const BOARD_HEIGHT = 22;
const HEIGHT = BOARD_HEIGHT;

const OUTLINE = SHOP_THEME.outline;
const FRAME = 0x8a5a3c;
const FRAME_DARK = 0x5e3a26;
const CORK = 0xc8935a;
const CORK_DARK = 0xa8743f;
const NOTE = 0xf1e4c8;
const NOTE_LINE = 0xc4ac80;
const YELLOW = 0xf5d76e;
const BLUE = 0xbfd8e8;
const RED = 0xe43b44;

/** A cork board in a wooden frame, with three notes pinned on it. */
function boardRects(): Rect[] {
  return [
    [0, 0, WIDTH, HEIGHT, OUTLINE],
    [1, 1, WIDTH - 2, HEIGHT - 2, FRAME],
    [1, HEIGHT - 3, WIDTH - 2, 2, FRAME_DARK],
    [3, 3, WIDTH - 6, HEIGHT - 6, CORK],
    // Cork speckles.
    [5, 15, 1, 1, CORK_DARK],
    [13, 4, 1, 1, CORK_DARK],
    [25, 9, 1, 1, CORK_DARK],
    [14, 16, 1, 1, CORK_DARK],
    [24, 17, 1, 1, CORK_DARK],
    // A written note.
    [5, 5, 9, 10, NOTE],
    [6, 8, 7, 1, NOTE_LINE],
    [6, 10, 6, 1, NOTE_LINE],
    [6, 12, 7, 1, NOTE_LINE],
    [8, 4, 2, 2, RED],
    // A yellow sticky note and a blue card.
    [16, 4, 8, 7, YELLOW],
    [17, 7, 5, 1, NOTE_LINE],
    [19, 3, 2, 2, 0x4fa3d8],
    [16, 12, 9, 5, BLUE],
    [17, 14, 6, 1, NOTE_LINE],
    [24, 11, 2, 2, 0x4f9a38],
  ];
}

/** The "!" over the board while a goal waits: a white tag with a red mark. */
const MARK = {
  size: 9,
  rects: [
    [1, 0, 7, 9, OUTLINE],
    [0, 1, 9, 7, OUTLINE],
    [1, 1, 7, 7, NOTE],
    [4, 2, 1, 3, RED],
    [4, 6, 1, 1, RED],
  ] as Rect[],
};

/**
 * The shop's notice board (E9): today's goal waits on it. A "!" bobs over it
 * while a goal is offered; once accepted, a little tag shows its progress.
 */
export class GoalBoard extends ShopProp {
  private readonly mark: Phaser.GameObjects.Graphics;
  private readonly tag: Phaser.GameObjects.Container;
  private readonly tagPaper: Phaser.GameObjects.Graphics;
  private readonly tagText: Phaser.GameObjects.BitmapText;
  private readonly unit: number;
  private readonly kScale: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    options: Omit<ShopPropOptions, 'name'>,
  ) {
    const scale = wallPropScale(options.k);
    super(
      scene,
      x,
      y,
      { width: WIDTH, height: HEIGHT, rects: boardRects(), scale },
      { ...options, name: t('goal.board'), tipBelow: true },
    );
    this.unit = scale;
    this.kScale = options.k;
    const right = (WIDTH / 2) * scale;
    const top = -HEIGHT * scale;

    this.mark = scene.make.graphics({}, false);
    drawPixelIcon(this.mark, MARK, 0, 0, scale);
    // On the board's top-right corner, so its bob stays under the event strip.
    this.mark.setPosition(right - 5 * scale, top - 5 * scale);
    scene.tweens.add({
      targets: this.mark,
      y: this.mark.y - 2 * scale,
      duration: 450,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.tagPaper = scene.make.graphics({}, false);
    this.tagText = scene.add
      .bitmapText(0, 0, options.body.font, '', options.body.size)
      .setTint(PAPER.value);
    this.tag = scene.make.container({}, false);
    this.tag.add([this.tagPaper, this.tagText]);
    this.add([this.mark, this.tag]);
    this.show(false, null);
  }

  /**
   * `offered`: shows the "!". `progress`: the tag's text, e.g. "1/2", or
   * null for no tag.
   */
  show(offered: boolean, progress: string | null): void {
    this.mark.setVisible(offered);
    this.tag.setVisible(progress !== null);
    if (progress === null) return;
    const pad = px(4, this.kScale);
    this.tagText.setText(progress).setPosition(pad, px(3, this.kScale));
    const w = Math.ceil(this.tagText.width) + 2 * pad;
    const h = Math.ceil(this.tagText.height) + px(6, this.kScale);
    this.tagPaper.clear();
    drawTicket(this.tagPaper, 0, 0, w, h, this.kScale, TIP_WEIGHT);
    // Hanging off the board's bottom-right corner, like a price tag.
    this.tag.setPosition(
      (WIDTH / 2) * this.unit - w + 2 * this.unit,
      -3 * this.unit,
    );
  }
}
