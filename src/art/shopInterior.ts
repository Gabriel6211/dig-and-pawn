import { PixelCanvas } from './canvas';
import type { PixelMap } from './palette';

/*
 * The pawn shop's wall clock, drawn in code like the item icons (A5). The rest
 * of the room is drawn by scenes/ShopRoom.ts from the owner's redesign
 * mockup (flat colours, scaled with the screen), so only the clock is pixel
 * art here.
 */

/** A round wall clock, 24x24. */
function clock(): PixelMap {
  const c = new PixelCanvas(24, 24);
  c.disc(12, 12, 11, 'e').disc(11, 11, 10, 'd').disc(12, 12, 10, 'e');
  c.disc(12, 12, 8, 's').disc(13, 13, 7, 't').disc(12, 12, 7, 's');
  for (const [x, y] of [
    [12, 5],
    [19, 12],
    [12, 19],
    [5, 12],
  ]) {
    c.set(x, y, 'd');
  }
  c.rect(12, 7, 1, 6, 'o').rect(12, 12, 4, 1, 'o').set(12, 12, 'R');
  return c.toMap();
}

/** Every interior texture, by key. */
export const SHOP_INTERIOR: Readonly<Record<string, PixelMap>> = {
  'shop-clock': clock(),
};
