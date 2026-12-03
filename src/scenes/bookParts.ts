import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { makeClickable } from '../ui/clickable';
import type { MenuItem } from '../ui/Menu';

/** The book's colours (owner's design handoff), all Endesga 32 but `gap`. */
export const BOOK = {
  paper: 0xead4aa,
  tile: 0xe8b796,
  recess: 0xe4a672,
  shade: 0xc28569,
  ink: 0x3e2731,
  inkSoft: 0x733e39,
  leatherHi: 0xb86f50,
  redInk: 0xbe4a2f,
  orange: 0xf77622,
  gold: 0xfeae34,
  goldLight: 0xfee761,
  green: 0x3e8948,
  greenLight: 0x63c74d,
  greenInk: 0x265c42,
  ribbon: 0xa22633,
  ribbonLight: 0xe43b44,
  night: 0x181425,
  slate: 0x262b44,
  slateText: 0x8b9bb4,
  gap: 0x120f1d,
} as const;

/** Texture key of the blurred shop behind the book. */
const BACKDROP = 'book-backdrop';

/**
 * Keeps a blurred picture of the shop to show behind the book. Shrinking a
 * picture and stretching it back smoothly blurs it, on every browser.
 */
export function setBookBackdrop(
  scene: Phaser.Scene,
  picture: HTMLImageElement,
): void {
  let source: HTMLImageElement | HTMLCanvasElement = picture;
  for (const part of [2, 4, 8, 4]) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(picture.width / part));
    canvas.height = Math.max(1, Math.ceil(picture.height / part));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    source = canvas;
  }
  if (scene.textures.exists(BACKDROP)) scene.textures.remove(BACKDROP);
  scene.textures
    .addCanvas(BACKDROP, source as HTMLCanvasElement)
    ?.setFilter(Phaser.Textures.FilterMode.LINEAR);
}

/** The backdrop image, if the shop left one (see setBookBackdrop). */
export function bookBackdrop(
  scene: Phaser.Scene,
): Phaser.GameObjects.Image | null {
  return scene.textures.exists(BACKDROP)
    ? scene.add.image(0, 0, BACKDROP).setOrigin(0)
    : null;
}

const MARK_ROWS = {
  circle: [3, 5, 7, 7, 7, 5, 3],
  diamond: [1, 3, 5, 7, 5, 3, 1],
};
export type MarkShape = keyof typeof MARK_ROWS;
/** A mark's width and height, in its own pixels (without the outline). */
export const MARK_SIZE = 7;

/** A small outlined circle or diamond with its top-left at (x, y). */
export function drawMark(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  shape: MarkShape,
  color: number,
  unit: number,
  outline: number = BOOK.night,
): void {
  for (const grow of [1, 0]) {
    g.fillStyle(grow ? outline : color);
    MARK_ROWS[shape].forEach((width, row) => {
      const left = (MARK_SIZE - width) / 2 - grow;
      g.fillRect(
        x + left * unit,
        y + row * unit,
        (width + 2 * grow) * unit,
        unit,
      );
      if (!grow) return;
      g.fillRect(
        x + (left + 1) * unit,
        y + (row - 1) * unit,
        width * unit,
        3 * unit,
      );
    });
  }
}

/**
 * A clickable area of the book whose look is drawn by whoever makes it:
 * `paint` is called again whenever it lights up (hover or Tab focus) or goes
 * back. x/y is its top-left corner. The Menu treats it like a Button.
 */
export class BookButton
  extends Phaser.GameObjects.Container
  implements MenuItem
{
  private hovered = false;
  private focused = false;
  private pressed = false;
  private readonly onClick: () => void;
  private readonly paint: (lit: boolean) => void;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    height: number,
    onClick: () => void,
    paint: (lit: boolean) => void,
  ) {
    super(scene, x, y);
    this.onClick = onClick;
    this.paint = paint;
    this.setSize(width, height);
    // A Container's hit area is centred on it, so it's shifted here.
    this.setInteractive(
      new Phaser.Geom.Rectangle(width / 2, height / 2, width, height),
      Phaser.Geom.Rectangle.Contains,
    );
    makeClickable(this);
    this.on('pointerover', () => {
      this.hovered = true;
      this.emit('hover');
      this.repaint();
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.pressed = false;
      this.repaint();
      this.emit('unhover');
    });
    this.on('pointerdown', () => (this.pressed = true));
    this.on('pointerup', () => {
      if (this.pressed) this.press();
      this.pressed = false;
    });
    scene.add.existing(this);
    this.repaint();
  }

  setFocused(focused: boolean): this {
    this.focused = focused;
    this.repaint();
    return this;
  }

  press(): void {
    playSfx('uiClick');
    this.onClick();
  }

  repaint(): void {
    this.paint(this.hovered || this.focused);
  }
}
