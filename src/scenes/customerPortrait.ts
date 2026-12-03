import Phaser from 'phaser';
import type { CustomerType } from '../systems/customers';
import { PAPER } from '../ui/menuStyle';
import { px } from './layout';
import { CUSTOMER_COLORS, CUSTOMER_SHEETS } from './ShopCustomers';

/** The head and shoulders inside a 72x72 customer frame. */
const CROP = { x: 18, y: 4, size: 36 };
/** Never bigger than this in design pixels, without the border. */
const MAX_SIZE = 62;

/** How many game pixels a portrait is across, border included. */
export function portraitSize(k: number): number {
  return CROP.size * portraitScale(k) + 2 * px(2, k);
}

/** Whole steps, so the art stays crisp. */
function portraitScale(k: number): number {
  return Math.max(1, Math.floor((MAX_SIZE / CROP.size) * k));
}

/** A customer type's framed portrait, its top-left at (x, y). */
export function createPortrait(
  scene: Phaser.Scene,
  x: number,
  y: number,
  type: CustomerType,
  k: number,
): Phaser.GameObjects.Container {
  const line = px(2, k);
  const size = portraitSize(k);
  const scale = portraitScale(k);
  const g = scene.add.graphics();
  g.fillStyle(PAPER.border).fillRect(0, 0, size, size);
  g.fillStyle(CUSTOMER_COLORS[type]);
  g.fillRect(line, line, size - 2 * line, size - 2 * line);
  const figure = scene.add.sprite(
    line - CROP.x * scale,
    line - CROP.y * scale,
    CUSTOMER_SHEETS[type],
  );
  // The frame itself, not the animation: the tutorial stops those.
  figure.anims.createFromAseprite(CUSTOMER_SHEETS[type], ['idle-down']);
  const still = figure.anims.get('idle-down')?.frames[0];
  if (still) figure.setFrame(still.textureFrame);
  figure
    .setOrigin(0)
    .setScale(scale)
    .setCrop(CROP.x, CROP.y, CROP.size, CROP.size);
  return scene.add.container(x, y, [g, figure]);
}
