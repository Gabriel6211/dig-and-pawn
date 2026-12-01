import { PALETTE, type PaletteKey } from '../art/palette';
import { RARITY_RAMP } from '../art/rarityFrames';
import type { Rarity } from '../types/items';

/** A palette colour ('#rrggbb') as the number Phaser takes. */
const hex = (css: string): number => parseInt(css.slice(1), 16);

/** A palette colour by its letter (src/art/palette.ts), as Phaser's number. */
export function paletteColor(key: PaletteKey): number {
  return hex(PALETTE[key]);
}

/**
 * UI colours (A7), all from the Endesga 32 palette (src/art/palette.ts).
 * Boxes and buttons are frame art (ui/uiKit.ts); these are for text, bars,
 * highlights and things drawn flat on a panel.
 */
export const COLORS = {
  /** Normal text: cream. */
  text: hex(PALETTE.s),
  /** Hints, labels and disabled text: grey-blue. */
  textDim: hex(PALETTE['4']),
  /** Money, titles, owned things. */
  gold: hex(PALETTE.Y),
  /** Gold highlights, e.g. the Speed button's current choice. */
  focus: hex(PALETTE.Y),
  /** Darkest colour: outlines, the inside of slots. Never pure black. */
  ink: hex(PALETTE.o),
  /** The inside of a window (the panel frame's fill). */
  panel: hex(PALETTE['1']),
  /** A lighter line on a panel: dividers, unowned tree paths. */
  line: hex(PALETTE['2']),
  barEmpty: hex(PALETTE.o),
  barFull: hex(PALETTE.G),
  danger: hex(PALETTE.E),
  /** Dims the screen behind a pop-up (Bag, Dig, Pause). */
  shade: hex(PALETTE.o),
} as const;

/**
 * Rarity colours (C3). Use these everywhere an item's rarity is shown: text, slot borders,
 * item cards. Phaser takes the number; HTML/CSS takes rarityCss(). Since A5 they come from
 * the palette, the same colours as the rarity frames (src/art/rarityFrames.ts): grey,
 * green, blue, magenta-purple, gold.
 */
export const RARITY_COLORS: Record<Rarity, number> = {
  common: hex(PALETTE[RARITY_RAMP.common.base]),
  uncommon: hex(PALETTE[RARITY_RAMP.uncommon.base]),
  rare: hex(PALETTE[RARITY_RAMP.rare.base]),
  epic: hex(PALETTE[RARITY_RAMP.epic.base]),
  legendary: hex(PALETTE[RARITY_RAMP.legendary.base]),
};

/** A rarity colour as a CSS string, e.g. '#0099db', for the HTML debug panel. */
export function rarityCss(rarity: Rarity): string {
  return `#${RARITY_COLORS[rarity].toString(16).padStart(6, '0')}`;
}
