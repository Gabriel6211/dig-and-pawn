/**
 * Juice rules (A10): which effects play, as pure functions so they can be
 * tested without Phaser. Scenes draw them (src/scenes/effects.ts).
 *
 * "Reduce motion" turns off what moves the whole screen or flashes it: shake,
 * flashes and the legendary shine. Particles, pop-ups and the freeze stay.
 */
import { FIND_JUICE, type FindJuice } from '../data/juice';
import type { Rarity } from '../types/items';

/** The effects for finding an item of this rarity. */
export function findJuice(rarity: Rarity, reduceMotion: boolean): FindJuice {
  const juice = FIND_JUICE[rarity];
  if (!reduceMotion) return { ...juice };
  return { ...juice, shakeMs: 0, shakeIntensity: 0, flashMs: 0 };
}

/**
 * The HUD money's number while counting from `from` to `to`, `t` (0–1) of
 * the way there. Whole dollars, and it lands exactly on `to`.
 */
export function countedMoney(from: number, to: number, t: number): number {
  if (t >= 1) return to;
  if (t <= 0) return from;
  return Math.round(from + (to - from) * t);
}

/** "+$12" or "-$40" for a change in money; '' for no change. */
export function moneyChangeText(change: number): string {
  if (change === 0) return '';
  return `${change > 0 ? '+' : '-'}$${Math.abs(change)}`;
}
