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

/**
 * Rarity colours (C3). Use these everywhere an item's rarity is shown: text, slot borders,
 * item cards. Phaser takes the number; HTML/CSS takes rarityCss().
 */
export const RARITY_COLORS: Record<Rarity, number> = {
  common: 0x9d9d9d, // grey
  uncommon: 0x4fbf4f, // green
  rare: 0x4a8fe7, // blue
  epic: 0xa45ee5, // purple
  legendary: 0xe8b23a, // gold
};

/** A rarity colour as a CSS string, e.g. '#4a8fe7', for the HTML debug panel. */
export function rarityCss(rarity: Rarity): string {
  return `#${RARITY_COLORS[rarity].toString(16).padStart(6, '0')}`;
}
