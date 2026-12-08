import type { Rarity } from '../types/items';
import { CLEAR, type PaletteKey, type PixelMap } from './palette';

/** A frame is the 28x28 item slot: a 2 px border around a 24x24 icon. */
export const FRAME_SIZE = 28;
export const FRAME_BORDER = 2;

/**
 * Each rarity's three shades from the palette. `base` is the rarity colour
 * used everywhere in the UI (RARITY_COLORS in src/ui/colors.ts reads it from
 * here); `light` and `dark` give the frame its bevel.
 */
export const RARITY_RAMP: Readonly<
  Record<Rarity, { dark: PaletteKey; base: PaletteKey; light: PaletteKey }>
> = {
  common: { dark: '3', base: '4', light: '5' },
  uncommon: { dark: 'F', base: 'G', light: 'y' },
  rare: { dark: 'B', base: 'L', light: 'C' },
  epic: { dark: 'p', base: 'P', light: 'k' },
  legendary: { dark: 'O', base: 'Y', light: 'y' },
};

/**
 * The legendary shine: a bright diagonal band that sweeps across the frame
 * from the top-left corner to the bottom-right. Each step moves it this many
 * pixels along the diagonal.
 */
const SHINE_STEP = 3;
const SHINE_WIDTH = 3;

/**
 * A rarity frame as a pixel map. Raised bevel, lit from the top-left like
 * everything else: the outer ring is light on the top and left edges and dark
 * on the bottom and right; the inner ring is the rarity colour. The four
 * corner pixels are left out so the frame looks slightly rounded. The inside
 * is transparent; the slot background shows through behind the icon.
 *
 * `shineAt` (legendary only) draws the shine band where x + y is between
 * shineAt and shineAt + SHINE_WIDTH - 1.
 */
export function rarityFrame(rarity: Rarity, shineAt?: number): PixelMap {
  return bevelFrame(RARITY_RAMP[rarity], shineAt);
}

/**
 * The frame round a buried item while its tier is hidden (P13): sand
 * colours that match no rarity, so the frame gives nothing away.
 */
export const HIDDEN_RAMP: FrameRamp = { dark: 'd', base: 'b', light: 't' };

/** A frame's three shades: bevel shadow, main colour, bevel light. */
export interface FrameRamp {
  dark: PaletteKey;
  base: PaletteKey;
  light: PaletteKey;
}

/** A frame in any three shades (see rarityFrame). */
export function bevelFrame(ramp: FrameRamp, shineAt?: number): PixelMap {
  const last = FRAME_SIZE - 1;
  const rows: string[] = [];
  for (let y = 0; y < FRAME_SIZE; y++) {
    let row = '';
    for (let x = 0; x < FRAME_SIZE; x++) {
      const edge = Math.min(x, y, last - x, last - y);
      const corner = (x === 0 || x === last) && (y === 0 || y === last);
      let pixel: string;
      if (edge >= FRAME_BORDER || corner) pixel = CLEAR;
      else if (edge === 0) pixel = x === 0 || y === 0 ? ramp.light : ramp.dark;
      else pixel = ramp.base;

      if (pixel !== CLEAR && shineAt !== undefined) {
        const along = x + y - shineAt;
        if (along === 1) pixel = 'W';
        else if (along >= 0 && along < SHINE_WIDTH) pixel = ramp.light;
      }
      row += pixel;
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Every frame of the legendary shine, in order: the band starts just before
 * the top-left corner and ends past the bottom-right one.
 */
export function legendaryShineFrames(): PixelMap[] {
  const frames: PixelMap[] = [];
  const end = 2 * (FRAME_SIZE - 1);
  for (let at = -SHINE_WIDTH + 1; at <= end; at += SHINE_STEP) {
    frames.push(rarityFrame('legendary', at));
  }
  return frames;
}
