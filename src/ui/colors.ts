import { PALETTE } from '../art/palette';
import { RARITY_RAMP } from '../art/rarityFrames';
import type { Rarity } from '../types/items';

/** Placeholder UI colours. A7 (art direction) will replace these. */
export const COLORS = {
  text: 0xe8e4d8,
  textDim: 0x9aa59c,
  gold: 0xe8b23a,
  button: 0x3a4a52,
  buttonHover: 0x4f6570,
  buttonPressed: 0x27323a,
  buttonBorder: 0x1a2126,
  focus: 0xe8b23a,
  barEmpty: 0x27323a,
  barFull: 0x6fae7c,
  danger: 0xd8574a,
} as const;

/** A palette colour ('#rrggbb') as the number Phaser takes. */
const hex = (css: string): number => parseInt(css.slice(1), 16);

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
