import type Phaser from 'phaser';
import { CURSOR } from './uiKit';

/** Biggest cursor we make, in CSS pixels. Browsers ignore much bigger ones. */
const MAX_CSS_SIZE = 32;

/**
 * How many physical screen pixels each cursor-art pixel gets.
 *
 * We use the game's own scale (zoom x devicePixelRatio, always a whole number)
 * so the cursor's pixels match the game's, shrinking it by whole steps when
 * that would make it bigger than MAX_CSS_SIZE.
 */
export function cursorScale(
  zoom: number,
  devicePixelRatio: number,
  artHeight: number,
): number {
  const dpr = devicePixelRatio > 0 ? devicePixelRatio : 1;
  let scale = Math.max(1, Math.round(zoom * dpr));
  while (scale > 1 && (scale / dpr) * artHeight > MAX_CSS_SIZE) scale--;
  return scale;
}

/** The ui-cursor image enlarged by `scale` with hard pixel edges, as a data URL. */
function scaledCursorUrl(source: HTMLCanvasElement, scale: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = source.width * scale;
  canvas.height = source.height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false; // nearest-neighbour: no blur
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL();
}

/**
 * Replaces the mouse pointer over the game with the pixel-art ui-cursor
 * (src/art/uiIcons.ts), drawn at the game's own pixel size.
 *
 * Browsers show a cursor image at 1 image pixel per CSS pixel. On a Retina
 * screen (devicePixelRatio 2) that would blur it, so we make the image at
 * physical size and tell the browser its density with image-set(). Browsers
 * that don't understand that get a plain url() version instead.
 *
 * Call it once the image has loaded, and again when the zoom changes.
 */
export function applyPixelCursor(game: Phaser.Game): void {
  if (!game.textures.exists(CURSOR)) return; // not loaded yet
  // Made in code (uiKit.ts), so its source is a canvas.
  const source = game.textures
    .get(CURSOR)
    .getSourceImage() as HTMLCanvasElement;
  const dpr = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  const scale = cursorScale(game.scale.zoom, dpr, source.height);

  // The tip of the arrow is the top-left pixel, so the hotspot is 0 0.
  const crisp = `image-set(url("${scaledCursorUrl(source, scale)}") ${dpr}x) 0 0, auto`;
  const plainScale = Math.max(1, Math.round(scale / dpr));
  const plain = `url("${scaledCursorUrl(source, plainScale)}") 0 0, auto`;
  game.input.setDefaultCursor(CSS.supports('cursor', crisp) ? crisp : plain);
}
