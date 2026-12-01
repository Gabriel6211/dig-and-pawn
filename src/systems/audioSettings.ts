/**
 * Volume rules (A8). Two channels, each 0–1 and saved in GameState.settings:
 * music, and effects (every sound effect, the detector beep included).
 * `muted` silences both without losing the chosen levels.
 *
 * Pure functions, so the Pause panel and the audio code can't disagree.
 */
import type { Settings } from './state';

export type AudioChannel = 'music' | 'sfx';

export const DEFAULT_MUSIC_VOLUME = 0.5;
export const DEFAULT_SFX_VOLUME = 0.8;
/** One press of − or + in the Pause panel. */
export const VOLUME_STEP = 0.1;

/** Keeps a volume in 0–1 and on a 0.1 step (so 0.1 + 0.2 isn't 0.30000000000000004). */
export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0;
  const tenths = Math.round(volume / VOLUME_STEP);
  return Math.min(10, Math.max(0, tenths)) / 10;
}

/** One step louder (+1) or quieter (−1), never past 0 or 1. */
export function stepVolume(volume: number, direction: 1 | -1): number {
  return clampVolume(volume + direction * VOLUME_STEP);
}

/** The volume a channel actually plays at: 0 when muted. */
export function channelVolume(
  settings: Readonly<Settings>,
  channel: AudioChannel,
): number {
  if (settings.muted) return 0;
  return channel === 'music' ? settings.musicVolume : settings.sfxVolume;
}

/** "50%", for the Pause panel. */
export function volumeLabel(volume: number): string {
  return `${Math.round(clampVolume(volume) * 100)}%`;
}
