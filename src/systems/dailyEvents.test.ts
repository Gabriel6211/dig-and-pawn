import { describe, expect, it } from 'vitest';
import {
  CALENDAR_DAYS,
  EVENT_CHANCE,
  FESTIVAL_CUSTOMERS,
  LOW_TIDE_TARGETS,
  RAIN_GROUND,
} from '../data/balance';
import { DAILY_EVENTS, FIRST_DAY_EVENT_ID } from '../data/dailyEvents';
import { LOCATIONS } from '../data/locations';
import { DAILY_EVENT_IDS, type DailyEventId } from '../types/dailyEvents';
import { customerShare } from './customers';
import {
  calendarDays,
  locationToday,
  planEvents,
  rollDailyEvent,
  withoutEvent,
} from './dailyEvents';
import { createDayReport } from './dayReport';
import { rarityWeightsAtDepth } from './loot';
import { createRng } from './rng';
import { GameStore } from './gameStore';
import { MemoryStorageAdapter } from './storage';
import { finishRun } from './runSummary';
import { deserialize, SAVE_KEY, serialize } from './save';
import { createNewGame, type GameState } from './state';
import { getModifiers, NO_MODIFIERS } from './upgrades';

const [beach, battlefield] = LOCATIONS;

function onDay(event: DailyEventId | null, ...unlocked: string[]): GameState {
  const state = createNewGame();
  state.dailyEventId = event;
  state.unlockedLocationIds.push(...unlocked);
  return state;
}

/** Every event rolled from this state, over many seeds. */
function rolls(state: GameState): Set<DailyEventId | null> {
  return new Set(
    Array.from({ length: 200 }, (_, seed) =>
      rollDailyEvent(state, state.dailyEventId, createRng(seed)),
    ),
  );
}

describe('the events', () => {
  it('are one of each id, and all change something', () => {
    expect(DAILY_EVENTS.map((e) => e.id)).toEqual([...DAILY_EVENT_IDS]);
    for (const { id } of DAILY_EVENTS) {
      expect(getModifiers(onDay(id))).not.toEqual(NO_MODIFIERS);
    }
  });

  it('withoutEvent leaves only what the player owns', () => {
    expect(getModifiers(withoutEvent(onDay('rain')))).toEqual(NO_MODIFIERS);
  });
});

describe('rollDailyEvent', () => {
  it('is the same for the same seed', () => {
    const state = onDay('rain');
    expect(rollDailyEvent(state, state.dailyEventId, createRng(5))).toBe(
      rollDailyEvent(state, state.dailyEventId, createRng(5)),
    );
  });

  it("never repeats yesterday's, and can be any other", () => {
    expect(rolls(onDay('rain'))).toEqual(
      new Set([null, 'low-tide', 'festival', 'lucky-ground']),
    );
  });

  it('has no low tide once there is somewhere better than the coast', () => {
    expect(rolls(onDay('rain', 'battlefield'))).toEqual(
      new Set([null, 'festival', 'lucky-ground']),
    );
  });
});

describe('the calendar', () => {
  it('shows today and the days to come, the first day with its event', () => {
    const state = createNewGame();
    planEvents(state, createRng(1));
    const days = calendarDays(state);
    expect(days.map((d) => d.day)).toEqual(
      Array.from({ length: CALENDAR_DAYS }, (_, i) => i + 1),
    );
    expect(days[0].event?.id).toBe(FIRST_DAY_EVENT_ID);
  });

  it('always comes true, and gets one new day at the end', () => {
    const state = createNewGame();
    planEvents(state, createRng(1));
    for (let day = 2; day < 60; day++) {
      const before = calendarDays(state);
      // Unlocking a place doesn't change the days already announced.
      if (day === 5) state.unlockedLocationIds.push('battlefield');
      finishRun(state, [], createRng(day));
      const after = calendarDays(state);
      expect(after).toHaveLength(CALENDAR_DAYS);
      expect(after.slice(0, -1)).toEqual(before.slice(1));
    }
  });

  it('has events on about half the days, never the same twice running', () => {
    const state = createNewGame();
    const rng = createRng(3);
    const events: (DailyEventId | null)[] = [];
    for (let i = 0; i < 2000; i++) {
      finishRun(state, [], rng);
      events.push(state.dailyEventId);
    }
    const special = events.filter((id) => id !== null);
    expect(special.length / events.length).toBeCloseTo(EVENT_CHANCE, 1);
    special.slice(1).forEach((id, i) => expect(id).not.toBe(special[i]));
  });
});

describe('what each event does', () => {
  it('low tide: more targets, only on the coast', () => {
    const state = onDay('low-tide');
    expect(locationToday(state, beach).targetCount).toBe(
      beach.targetCount + LOW_TIDE_TARGETS,
    );
    expect(locationToday(state, battlefield)).toEqual(battlefield);
  });

  it('rain: softer ground everywhere', () => {
    for (const location of LOCATIONS) {
      expect(locationToday(onDay('rain'), location).groundHardness).toBeCloseTo(
        location.groundHardness * RAIN_GROUND,
      );
    }
  });

  it('festival: more customers, more of them tourists, and in the report', () => {
    const state = onDay('festival');
    const modifiers = getModifiers(state);
    expect(modifiers.customersPerDay).toBe(FESTIVAL_CUSTOMERS);
    expect(customerShare('tourist', modifiers)).toBeGreaterThan(
      customerShare('tourist'),
    );
    const event = DAILY_EVENTS.find((e) => e.id === 'festival')!;
    const report = createDayReport(getModifiers(withoutEvent(state)), event);
    expect(report.event).toBe('Festival day');
    expect(report.upgrades).toEqual([]);
  });

  it('lucky ground: the rarer, the more its odds improve', () => {
    const { rareFinds } = getModifiers(onDay('lucky-ground'));
    const usual = rarityWeightsAtDepth(beach, 20);
    const lucky = rarityWeightsAtDepth(beach, 20, rareFinds);
    const gains = lucky.map((entry, i) => entry.weight / usual[i].weight);
    expect(gains[0]).toBe(1);
    expect(gains).toEqual([...gains].sort((a, b) => a - b));
  });
});

describe('saving', () => {
  it('keeps the calendar through a save and load', () => {
    const state = { ...onDay('festival'), day: 4 };
    planEvents(state, createRng(1));
    const loaded = deserialize(serialize(state));
    expect(loaded && calendarDays(loaded)).toEqual(calendarDays(state));
  });

  it('a v7 save starts on a plain day, and the store plans the next ones', () => {
    const v7: Record<string, unknown> = { ...onDay(null), day: 9, version: 7 };
    delete v7.dailyEventId;
    delete v7.upcomingEvents;
    const storage = new MemoryStorageAdapter();
    storage.save(SAVE_KEY, JSON.stringify(v7));
    const store = new GameStore(storage);
    store.load();
    expect(store.get().dailyEventId).toBeNull();
    expect(calendarDays(store.get())).toHaveLength(CALENDAR_DAYS);
  });

  it('an event removed from the game becomes a plain day', () => {
    const saved = {
      ...createNewGame(),
      dailyEventId: 'removed',
      upcomingEvents: ['removed', 'rain'],
    };
    const loaded = deserialize(JSON.stringify(saved));
    expect(loaded?.dailyEventId).toBeNull();
    expect(loaded?.upcomingEvents).toEqual([null, 'rain']);
  });

  it('rejects a save whose event has the wrong type', () => {
    expect(
      deserialize(JSON.stringify({ ...createNewGame(), dailyEventId: 3 })),
    ).toBeNull();
  });
});
