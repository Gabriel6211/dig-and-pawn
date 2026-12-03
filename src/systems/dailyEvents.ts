/**
 * Daily events (P8): each day has one, which changes its run or its shop.
 * Rolled when the day starts (finishRun) and kept in the save, so reloading
 * can't reroll it. getModifiers() adds its effects to the player's bonuses.
 */
import { DAILY_EVENTS } from '../data/dailyEvents';
import type { DailyEventDef, DailyEventId } from '../types/dailyEvents';
import type { LocationDef } from '../types/locations';
import { bestUnlockedLocation } from './locations';
import type { Rng } from './rng';
import type { GameState } from './state';
import { getModifiers } from './upgrades';

export function dailyEventById(id: string | null): DailyEventDef | null {
  return DAILY_EVENTS.find((event) => event.id === id) ?? null;
}

/** Today's event. */
export function todaysEvent(state: Readonly<GameState>): DailyEventDef | null {
  return dailyEventById(state.dailyEventId);
}

/**
 * Rolls a new day's event. Never the one the state has now (yesterday's),
 * and low tide only while the best place unlocked is on the coast.
 */
export function rollDailyEvent(
  state: Readonly<GameState>,
  rng: Rng,
): DailyEventId {
  const coast = bestUnlockedLocation(state).tidal ?? false;
  return rng.weighted(
    DAILY_EVENTS.filter(
      (event) => event.id !== state.dailyEventId && (coast || !event.tidalOnly),
    ).map((event) => ({ value: event.id, weight: event.weight })),
  );
}

/**
 * The state as if nothing special happened today: for screens that show what
 * the player owns (the skill tree, the report's shop upgrades).
 */
export function withoutEvent(state: Readonly<GameState>): Readonly<GameState> {
  return { ...state, dailyEventId: null };
}

/** The location as it is today: its ground and number of targets. */
export function locationToday(
  state: Readonly<GameState>,
  location: LocationDef,
): LocationDef {
  const modifiers = getModifiers(state);
  return {
    ...location,
    groundHardness: location.groundHardness * modifiers.groundHardness,
    targetCount:
      location.targetCount + (location.tidal ? modifiers.tidalTargets : 0),
  };
}
