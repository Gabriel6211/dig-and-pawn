import type { Rarity } from '../types/items';

/**
 * UI colours (A7), all from the Endesga 32 palette (docs/ART.md). The number
 * in each comment is the swatch in art/palette/endesga-32.gpl. Boxes and
 * buttons are images (uiKit.ts); these are for text, bars and highlights.
 */
export const COLORS = {
  text: 0xead4aa, // 03 cream
  textDim: 0x8b9bb4, // 22 grey-blue
  gold: 0xfeae34, // 11
  focus: 0xfeae34, // 11, the keyboard-focus outline
  /** Darkest colour: outlines, the inside of slots. Never pure black. */
  ink: 0x181425, // 26
  /** The panel's fill colour, for anything drawn flat on a panel. */
  panel: 0x262b44, // 25
  barEmpty: 0x262b44, // 25
  barFull: 0x63c74d, // 13
  danger: 0xe43b44, // 09
  /** Dims the screen behind a pop-up (Bag, Dig). */
  shade: 0x181425, // 26
} as const;

/**
 * Rarity colours (C3). Use these everywhere an item's rarity is shown: text, slot borders,
 * item cards. Phaser takes the number; HTML/CSS takes rarityCss().
 *
 * Palette colours (A7), except epic: Endesga 32 has no bright violet, and A5
 * decides between the palette's pink-purple and keeping this one.
 */
export const RARITY_COLORS: Record<Rarity, number> = {
  common: 0x8b9bb4, // 22 grey
  uncommon: 0x63c74d, // 13 green
  rare: 0x0099db, // 18 blue
  epic: 0xa45ee5, // purple, not in the palette (see above)
  legendary: 0xfeae34, // 11 gold
};

/** A rarity colour as a CSS string, e.g. '#4a8fe7', for the HTML debug panel. */
export function rarityCss(rarity: Rarity): string {
  return `#${RARITY_COLORS[rarity].toString(16).padStart(6, '0')}`;
}
