import { ITEM_ICONS } from './itemIcons';
import { CLEAR, type PixelMap } from './palette';

/** The drawn (not transparent) part of an icon, in its own pixels. */
export interface IconBounds {
  left: number;
  top: number;
  /** One past the last drawn column and row. */
  right: number;
  bottom: number;
}

export function drawnBounds(map: PixelMap): IconBounds {
  const bounds = {
    left: Infinity,
    top: Infinity,
    right: -Infinity,
    bottom: -Infinity,
  };
  map.forEach((row, y) => {
    [...row].forEach((pixel, x) => {
      if (pixel === CLEAR) return;
      bounds.left = Math.min(bounds.left, x);
      bounds.top = Math.min(bounds.top, y);
      bounds.right = Math.max(bounds.right, x + 1);
      bounds.bottom = Math.max(bounds.bottom, y + 1);
    });
  });
  return bounds;
}

/** Every item icon's size (a test checks it). */
const ICON_SIZE = 24;

/**
 * Where an item icon's drawing is, measured from the bottom middle of its
 * 24x24 square (an image with origin 0.5, 1). Icons fill their square
 * differently, so a glow behind one goes at `x`, `y` (the drawing's middle),
 * not at the square's middle. `gap` is the empty rows under the drawing.
 */
export function iconCentre(sprite: string): {
  x: number;
  y: number;
  gap: number;
} {
  const map = ITEM_ICONS[sprite];
  if (!map) return { x: 0, y: -ICON_SIZE / 2, gap: 0 };
  const { left, top, right, bottom } = drawnBounds(map);
  return {
    x: (left + right - ICON_SIZE) / 2,
    y: (top + bottom) / 2 - ICON_SIZE,
    gap: ICON_SIZE - bottom,
  };
}
