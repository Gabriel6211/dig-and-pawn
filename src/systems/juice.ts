/**
 * Juice rules (A10): which effects play, as pure functions so they can be
 * tested without Phaser. Scenes draw them (src/scenes/effects.ts).
 *
 * "Reduce motion" turns off what moves the whole screen or flashes it: shake,
 * flashes and the legendary shine. Particles, pop-ups and the freeze stay.
 */
import {
  DANGER_HEARTBEAT_FACTOR,
  DANGER_HEARTBEAT_MS,
  DANGER_VIGNETTE,
  DIG_PRESSURE,
  FIND_JUICE,
  type DigPressure,
  type FindJuice,
} from '../data/juice';
import type { Rarity } from '../types/items';

/** The effects for finding an item of this rarity. */
export function findJuice(rarity: Rarity, reduceMotion: boolean): FindJuice {
  const juice = FIND_JUICE[rarity];
  if (!reduceMotion) return { ...juice };
  return { ...juice, shakeMs: 0, shakeIntensity: 0, flashMs: 0 };
}

/**
 * The pressure while digging an item of this rarity (DIGTIER). `danger`: one
 * more miss would break it, so the heartbeat races and the edges go red.
 * Reduce motion keeps the sounds and the dark edges, drops the shakes.
 */
export function digPressure(
  rarity: Rarity,
  danger: boolean,
  reduceMotion: boolean,
): DigPressure & { danger: boolean } {
  const base = DIG_PRESSURE[rarity];
  const pressure = { ...base, danger };
  if (danger) {
    pressure.heartbeatMs = base.heartbeatMs
      ? Math.round(base.heartbeatMs * DANGER_HEARTBEAT_FACTOR)
      : DANGER_HEARTBEAT_MS;
    pressure.vignette = Math.max(base.vignette, DANGER_VIGNETTE);
  }
  if (reduceMotion) {
    pressure.openShakeMs = 0;
    pressure.openShakeIntensity = 0;
    pressure.hitShakeMs = 0;
    pressure.hitShakeIntensity = 0;
  }
  return pressure;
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
