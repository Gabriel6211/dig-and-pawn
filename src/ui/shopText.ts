import Phaser from 'phaser';

/**
 * Text in the shop redesign's font, drawn by the browser like the mockup
 * (docs/design/shop-redesign) instead of from a bitmap font.
 *
 * The bitmap versions (pixelFont.ts) store each letter about 28 px tall and
 * shrink it to 8-12 px, which skips pixels and leaves thin, broken strokes,
 * and they have no bold. The browser draws the real font file at the exact
 * size and weight, so text matches the mockup's CSS: give it the mockup's
 * font-size, font-weight and letter-spacing, times 0.6 and the UI scale k.
 */

/** Pixelify Sans: the mockup's text font. Its file holds weights 400 to 700. */
export const PIXELIFY = 'Pixelify Sans';

/** Capital letters' height as a share of the font size (Pixelify Sans: 631/1000). */
const CAP_HEIGHT = 0.631;

/** Queues the shop's font files. Call from a scene's preload() (BootScene does). */
export function loadShopFonts(load: Phaser.Loader.LoaderPlugin): void {
  load.font(PIXELIFY, 'assets/fonts/pixelify-sans.ttf', 'truetype', {
    weight: '400 700',
  });
}

export interface ShopTextStyle {
  /** Font size in game pixels: the mockup's px x 0.6 x k. */
  size: number;
  color: number;
  /** font-weight 700 in the mockup. */
  bold?: boolean;
  /** Letter spacing in game pixels: the mockup's px x 0.6 x k. */
  spacing?: number;
}

/**
 * A Text in Pixelify Sans with its top-left at (x, y). Not added to the
 * scene: add it to a container, or with scene.add.existing().
 */
export function shopText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  value: string,
  style: ShopTextStyle,
): Phaser.GameObjects.Text {
  const t = new Phaser.GameObjects.Text(scene, x, y, value, {
    fontFamily: `"${PIXELIFY}"`,
    fontSize: `${style.size}px`,
    fontStyle: style.bold ? 'bold' : 'normal',
    color: hex(style.color),
  });
  if (style.spacing) t.setLetterSpacing(style.spacing);
  return t;
}

/** "#rrggbb" for a 0xrrggbb colour. */
export function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

/** The capitals' height for a Text, in game pixels. */
export function capHeight(t: Phaser.GameObjects.Text): number {
  return CAP_HEIGHT * parseFloat(String(t.style.fontSize));
}

/**
 * Game pixels from a Text's top to the top of its capitals: the text is drawn
 * on a baseline `ascent` below its top.
 */
export function capTop(t: Phaser.GameObjects.Text): number {
  return (t.padding.top ?? 0) + t.getTextMetrics().ascent - capHeight(t);
}

/**
 * The y that puts a Text's capitals centred on `centreY`, on a whole pixel
 * (the mockup's flex align-items: center).
 */
export function capCentredY(
  t: Phaser.GameObjects.Text,
  centreY: number,
): number {
  return Math.round(centreY - capTop(t) - capHeight(t) / 2);
}
