/**
 * Pure rules for a detecting run (no Phaser here, so it can be tested).
 */
import type { GameState } from './state';

/**
 * How long a run lasts before any upgrades, in seconds.
 * Moves to src/data/balance.ts once that file exists (F6).
 */
export const BASE_RUN_SECONDS = 60;

/**
 * How long a run lasts for this player, in milliseconds.
 * Upgrades (C9) will add their bonus here, so every scene that needs the run
 * length asks this function instead of using 60 s directly.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used once C9 adds upgrades
export function runDurationMs(_state: Readonly<GameState>): number {
  return BASE_RUN_SECONDS * 1000;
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
