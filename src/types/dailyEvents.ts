import type { Modifier } from './upgrades';

/** Every daily event (P8). A fixed list, so each one must have an icon. */
export const DAILY_EVENT_IDS = [
  'low-tide',
  'rain',
  'festival',
  'lucky-ground',
] as const;
export type DailyEventId = (typeof DAILY_EVENT_IDS)[number];

/** Something that makes one day's run or shop different (P8). */
export interface DailyEventDef {
  id: DailyEventId;
  name: string;
  /** What it does in a few words, shown under the name. */
  effectText: string;
  /** What it does in full, for the calendar. */
  description: string;
  /** Odds of being rolled, against the other events that can happen. */
  weight: number;
  /** Only happens while the player's best location is tidal (LocationDef.tidal). */
  tidalOnly?: boolean;
  /** Added to the player's bonuses for the day, like an upgrade's. */
  effects: readonly Modifier[];
}
