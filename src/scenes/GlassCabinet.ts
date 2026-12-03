import Phaser from 'phaser';
import { ITEM_ICONS } from '../art/itemIcons';
import { CLEAR } from '../art/palette';
import { CABINET_ITEMS } from '../systems/collection';
import type { ItemDef } from '../types/items';
import { drawPixelIcon } from '../ui/Button';
import { RARITY_COLORS } from '../ui/colors';
import { type PixelIcon, SHOP_THEME } from '../ui/shopTheme';
import { px } from './layout';

/** The cabinet's art, in art pixels. */
const WIDTH = 36;
const HEIGHT = 64;
/** The glass, and each shelf's surface (where items stand). */
const GLASS = { x: 6, y: 11, width: 24, height: 38 };
const SHELVES = [23, 36, 49];
const PER_SHELF = CABINET_ITEMS / SHELVES.length;
/** Where it stands: middle of its base, right of the door (design pixels). */
const BASE = { x: 910, y: 223 };
/** The most it may be wide, so it stays between the door and the edge. */
const MAX_WIDTH = 94;

type Rect = PixelIcon['rects'][number];

const OUTLINE = SHOP_THEME.outline;
// The display cases' woods, velvet and brass (DisplayCase.ts).
const CAP = 0x8a4a36;
const CAP_LIGHT = 0xb0654a;
const FRAME = 0x6b3527;
const BODY = 0x5a2c22;
const LINE = 0x43201a;
const FEET = 0x3a1912;
const BRASS = 0xd9a441;
const BRASS_LIGHT = 0xf7d27a;
const VELVET = 0x4a2a5e;
const VELVET_DARK = 0x36204a;
const SHELF = 0x9fc4c9;

/** The cabinet without its items, back to front. */
const RECTS: Rect[] = [
  // Stepped top with a brass stud.
  [13, 0, 10, 1, OUTLINE],
  [9, 1, 18, 1, OUTLINE],
  [6, 2, 24, 1, OUTLINE],
  [5, 3, 26, 1, OUTLINE],
  [13, 1, 10, 1, CAP_LIGHT],
  [10, 2, 16, 1, CAP],
  [9, 2, 2, 1, CAP_LIGHT],
  [7, 3, 22, 1, FRAME],
  [16, 0, 4, 4, OUTLINE],
  [17, 1, 2, 2, BRASS],
  [17, 1, 1, 1, BRASS_LIGHT],
  // Cornice.
  [1, 4, 34, 5, OUTLINE],
  [2, 5, 32, 2, CAP],
  [2, 5, 32, 1, CAP_LIGHT],
  [3, 7, 30, 1, LINE],
  [3, 8, 30, 1, FRAME],
  // Body and door frame, lit from the left, with hinges.
  [2, 9, 32, 43, OUTLINE],
  [3, 9, 30, 42, FRAME],
  [3, 9, 1, 42, CAP],
  [32, 9, 1, 42, LINE],
  [4, 9, 28, 1, LINE],
  [5, 10, 26, 40, OUTLINE],
  [4, 15, 1, 2, BRASS],
  [4, 44, 1, 2, BRASS],
  // Velvet back, darker at the sides, and a warm light strip.
  [GLASS.x, GLASS.y, GLASS.width, GLASS.height, VELVET],
  [GLASS.x, GLASS.y, 1, GLASS.height, VELVET_DARK],
  [GLASS.x + GLASS.width - 1, GLASS.y, 1, GLASS.height, VELVET_DARK],
  [8, 11, 20, 1, BRASS_LIGHT],
  [10, 12, 16, 1, 0x8d5f6c],
  // Glass shelves, with a shadow under each.
  [6, 23, 24, 1, SHELF],
  [6, 24, 24, 1, VELVET_DARK],
  [6, 36, 24, 1, SHELF],
  [6, 37, 24, 1, VELVET_DARK],
  [6, 49, 24, 1, SHELF],
  // Handle.
  [30, 28, 2, 4, OUTLINE],
  [30, 28, 1, 4, BRASS],
  [30, 28, 1, 1, BRASS_LIGHT],
  // Ledge, two drawers, feet.
  [1, 50, 34, 4, OUTLINE],
  [2, 51, 32, 2, CAP],
  [2, 51, 32, 1, CAP_LIGHT],
  [2, 53, 32, 9, OUTLINE],
  [3, 54, 30, 7, BODY],
  [3, 54, 30, 1, LINE],
  [5, 55, 12, 5, LINE],
  [6, 56, 10, 3, FRAME],
  [6, 56, 10, 1, CAP],
  [10, 57, 2, 1, BRASS],
  [10, 57, 1, 1, BRASS_LIGHT],
  [19, 55, 12, 5, LINE],
  [20, 56, 10, 3, FRAME],
  [20, 56, 10, 1, CAP],
  [24, 57, 2, 1, BRASS],
  [24, 57, 1, 1, BRASS_LIGHT],
  [2, 61, 6, 3, OUTLINE],
  [28, 61, 6, 3, OUTLINE],
  [3, 61, 4, 2, FEET],
  [29, 61, 4, 2, FEET],
];

/** Two faint diagonal reflections: [offset, width, alpha] in art pixels. */
const STREAKS = [
  [16, 2, 0.1],
  [20, 1, 0.07],
  [32, 3, 0.08],
];

/**
 * The Glass Cabinet upgrade (P3) on the shop floor: an antique cabinet
 * showing the best kinds of item ever found (bestFinds). Only for show: the
 * real items stay in storage or on a shelf, and selling one changes nothing.
 */
export class GlassCabinet extends Phaser.GameObjects.Container {
  /** x/y is the middle of its base; `items` are best first. */
  constructor(scene: Phaser.Scene, k: number, items: readonly ItemDef[]) {
    super(scene, px(BASE.x, k), px(BASE.y, k));
    const u = Math.min(Math.round(2 * k), Math.floor(px(MAX_WIDTH, k) / WIDTH));
    const left = -(WIDTH / 2) * u;
    const top = -HEIGHT * u;

    const back = scene.make.graphics({}, false);
    back.fillStyle(0x000000, 0.35).fillRect(left + 2 * u, -u, 32 * u, 2 * u);
    drawPixelIcon(back, { size: HEIGHT, rects: RECTS }, left, top, u);
    this.add(back);

    // A slot is 12 art pixels: 24 px at u 2, exactly one 24x24 icon.
    const slot = (GLASS.width / PER_SHELF) * u;
    const scale = Math.max(1, Math.floor(slot / 24));
    SHELVES.forEach((shelf, row) => {
      const shown = items.slice(row * PER_SHELF, (row + 1) * PER_SHELF);
      shown.forEach((def, i) => {
        const x = Math.round((i - (shown.length - 1) / 2) * slot);
        const y = top + shelf * u;
        for (const [r, alpha] of [
          [5, 0.14],
          [3.5, 0.18],
        ]) {
          back
            .fillStyle(RARITY_COLORS[def.rarity], alpha)
            .fillCircle(x, y - 6 * u, r * u);
        }
        this.add(
          scene.make
            .image({ key: def.sprite }, false)
            .setOrigin(0.5, 1)
            .setScale(scale)
            .setPosition(x, y + emptyRowsBelow(def.sprite) * scale),
        );
      });
    });

    const glass = scene.make.graphics({}, false);
    for (const [offset, width, alpha] of STREAKS) {
      glass.fillStyle(0xffffff, alpha);
      for (let row = 0; row < GLASS.height; row++) {
        const start = offset - Math.floor(row * 0.6);
        const a = Math.max(0, start);
        const b = Math.min(GLASS.width, start + width);
        if (b > a) {
          glass.fillRect(
            left + (GLASS.x + a) * u,
            top + (GLASS.y + row) * u,
            (b - a) * u,
            u,
          );
        }
      }
    }
    this.add(glass);
    scene.add.existing(this);
  }
}

/** Transparent rows under an icon's drawing, so it stands on its shelf. */
function emptyRowsBelow(sprite: string): number {
  const rows = [...(ITEM_ICONS[sprite] ?? [])].reverse();
  return Math.max(
    0,
    rows.findIndex((row) => [...row].some((pixel) => pixel !== CLEAR)),
  );
}
