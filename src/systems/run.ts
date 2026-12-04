/**
 * Pure rules for a detecting run (no Phaser here, so it can be tested).
 */
import { equippedDetector } from './detectors';
import type { GameState } from './state';
import { getModifiers } from './upgrades';

/**
 * How long a run lasts for this player, in milliseconds: the equipped
 * detector's battery (P2) plus the run-time upgrades (C9). Every scene asks
 * this function instead of using a number.
 */
export function runDurationMs(state: Readonly<GameState>): number {
  const seconds = equippedDetector(state).runSeconds;
  return (seconds + getModifiers(state).runSeconds) * 1000;
}

/**
 * Whether the run ends now. When the time runs out mid-dig, the run waits for
 * the dig to finish, and for the choice of what to drop if its find doesn't
 * fit in the bag, so a dig you started is never cut off.
 */
export function timeIsUp(remainingMs: number, finishingDig: boolean): boolean {
  return remainingMs <= 0 && !finishingDig;
}

/** Time left as "m:ss", rounded up so the clock shows 0:00 only at the end. */
export function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export interface Direction {
  x: number;
  y: number;
}

/**
 * Turn the held direction keys into a direction with length 1 (or 0 when
 * standing still). Without this, holding two keys moves diagonally about 41%
 * faster than moving straight, because both axes get full speed.
 */
export function moveDirection(
  left: boolean,
  right: boolean,
  up: boolean,
  down: boolean,
): Direction {
  const x = Number(right) - Number(left);
  const y = Number(down) - Number(up);
  if (x !== 0 && y !== 0) return { x: x * Math.SQRT1_2, y: y * Math.SQRT1_2 };
  return { x, y };
}
