/**
 * Daily events (P8): some days have one, which changes its run or its shop.
 * Rolled CALENDAR_DAYS ahead for the shop's calendar and kept in the save, so
 * what it announces always happens and reloading can't reroll it. getModifiers() adds its effects to the player's bonuses.
 */
import { CALENDAR_DAYS, EVENT_CHANCE } from '../data/balance';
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

/** Today's event, or null on a plain day. */
export function todaysEvent(state: Readonly<GameState>): DailyEventDef | null {
  return dailyEventById(state.dailyEventId);
}

/**
 * Rolls one day to come: about half the days have an event (EVENT_CHANCE),
 * null is a plain one. Never `last`, the event before it, and low tide only
 * while the best place unlocked is on the coast.
 */
export function rollDailyEvent(
  state: Readonly<GameState>,
  last: DailyEventId | null,
  rng: Rng,
): DailyEventId | null {
  if (rng.float() >= EVENT_CHANCE) return null;
  const coast = bestUnlockedLocation(state).tidal ?? false;
  return rng.weighted(
    DAILY_EVENTS.filter(
      (event) => event.id !== last && (coast || !event.tidalOnly),
    ).map((event) => ({ value: event.id, weight: event.weight })),
  );
}

/**
 * Fills the calendar up to CALENDAR_DAYS. Days already on it never change:
 * the player may be planning around them.
 */
export function planEvents(state: GameState, rng: Rng): void {
  const { upcomingEvents } = state;
  while (upcomingEvents.length < CALENDAR_DAYS - 1) {
    const last = [state.dailyEventId, ...upcomingEvents].findLast(
      (id) => id !== null,
    );
    upcomingEvents.push(rollDailyEvent(state, last ?? null, rng));
  }
}

/** Starts the calendar's next day. Changes `state.dailyEventId`, not the day. */
export function startNextEvent(state: GameState, rng: Rng): void {
  planEvents(state, rng);
  state.dailyEventId = state.upcomingEvents.shift() ?? null;
  planEvents(state, rng);
}

/** A day on the calendar. */
export interface CalendarDay {
  day: number;
  event: DailyEventDef | null;
}

/** Today and the days after it, as the shop's calendar shows them. */
export function calendarDays(state: Readonly<GameState>): CalendarDay[] {
  return [state.dailyEventId, ...state.upcomingEvents].map((id, i) => ({
    day: state.day + i,
    event: dailyEventById(id),
  }));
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
