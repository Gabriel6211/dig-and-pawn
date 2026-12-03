import type Phaser from 'phaser';
import { HAND_TIP } from '../art/uiIcons';
import { CURSOR, CURSOR_HAND } from './uiKit';

/**
 * Every cursor: its texture, and the art pixel that does the clicking. To
 * change one, swap its picture here. Which one shows is up to clickable.ts.
 */
export const CURSORS = {
  arrow: { key: CURSOR, tip: { x: 0, y: 0 } },
  hand: { key: CURSOR_HAND, tip: HAND_TIP },
} as const;

export type CursorName = keyof typeof CURSORS;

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

/** A cursor image enlarged by `scale` with hard pixel edges, as a data URL. */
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

/** Each cursor as a CSS value, once its image is made. */
const css: Partial<Record<CursorName, string>> = {};
let current: CursorName = 'arrow';

/**
 * Replaces the mouse pointer over the game with the pixel-art cursors
 * (src/art/uiIcons.ts), drawn at the game's own pixel size.
 *
 * Browsers show a cursor image at 1 image pixel per CSS pixel. On a Retina
 * screen (devicePixelRatio 2) that would blur it, so we make the image at
 * physical size and tell the browser its density with image-set(). Browsers
 * that don't understand that get a plain url() version instead.
 *
 * Call it once the images have loaded, and again when the zoom changes.
 */
export function applyPixelCursor(game: Phaser.Game): void {
  for (const name of Object.keys(CURSORS) as CursorName[]) {
    const value = cursorCss(game, name);
    if (value) css[name] = value;
  }
  const value = css[current];
  if (value) game.input.setDefaultCursor(value);
}

/** Shows this cursor from now on. Cheap to call every frame. */
export function applyCursor(game: Phaser.Game, name: CursorName): void {
  const value = css[name];
  if (name === current || !value) return;
  current = name;
  game.input.setDefaultCursor(value);
}

function cursorCss(game: Phaser.Game, name: CursorName): string | null {
  const { key, tip } = CURSORS[name];
  if (!game.textures.exists(key)) return null; // not loaded yet
  // Made in code (uiKit.ts), so its source is a canvas.
  const source = game.textures.get(key).getSourceImage() as HTMLCanvasElement;
  const dpr = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  const scale = cursorScale(game.scale.zoom, dpr, source.height);

  // The click point ("hotspot") is in CSS pixels.
  const hotspot = (perArtPixel: number) =>
    `${Math.floor(tip.x * perArtPixel)} ${Math.floor(tip.y * perArtPixel)}`;
  const crisp = `image-set(url("${scaledCursorUrl(source, scale)}") ${dpr}x) ${hotspot(scale / dpr)}, auto`;
  const plainScale = Math.max(1, Math.round(scale / dpr));
  const plain = `url("${scaledCursorUrl(source, plainScale)}") ${hotspot(plainScale)}, auto`;
  return CSS.supports('cursor', crisp) ? crisp : plain;
}
