import { describe, expect, it } from 'vitest';
import {
  FESTIVAL_CUSTOMERS,
  LOW_TIDE_TARGETS,
  RAIN_GROUND,
} from '../data/balance';
import { DAILY_EVENTS, FIRST_DAY_EVENT_ID } from '../data/dailyEvents';
import { LOCATIONS } from '../data/locations';
import { DAILY_EVENT_IDS, type DailyEventId } from '../types/dailyEvents';
import { customerShare } from './customers';
import { locationToday, rollDailyEvent, withoutEvent } from './dailyEvents';
import { createDayReport } from './dayReport';
import { rarityWeightsAtDepth } from './loot';
import { createRng } from './rng';
import { finishRun } from './runSummary';
import { deserialize, serialize } from './save';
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
function rolls(state: GameState): Set<DailyEventId> {
  return new Set(
    Array.from({ length: 200 }, (_, seed) =>
      rollDailyEvent(state, createRng(seed)),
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
    expect(rollDailyEvent(state, createRng(5))).toBe(
      rollDailyEvent(state, createRng(5)),
    );
  });

  it("never repeats yesterday's, and can be any other", () => {
    expect(rolls(onDay('rain'))).toEqual(
      new Set(['low-tide', 'festival', 'lucky-ground']),
    );
  });

  it('has no low tide once there is somewhere better than the coast', () => {
    expect(rolls(onDay('rain', 'battlefield'))).toEqual(
      new Set(['festival', 'lucky-ground']),
    );
  });
});

describe('a new day', () => {
  it('starts with the first-day event and gets a new one after a run', () => {
    const state = createNewGame();
    expect(state.dailyEventId).toBe(FIRST_DAY_EVENT_ID);
    for (let day = 2; day < 30; day++) {
      const before = state.dailyEventId;
      finishRun(state, [], createRng(day));
      expect(state.dailyEventId).not.toBe(before);
      expect(DAILY_EVENT_IDS).toContain(state.dailyEventId);
    }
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
  it('keeps the event through a save and load', () => {
    const state = { ...onDay('festival'), day: 4 };
    expect(deserialize(serialize(state))?.dailyEventId).toBe('festival');
  });

  it('gives a v7 save, or one with a removed event, the same event each time', () => {
    const old = { ...onDay(null, 'battlefield'), day: 9, version: 7 };
    const v7: Record<string, unknown> = { ...old };
    delete v7.dailyEventId;
    const first = deserialize(JSON.stringify(v7))?.dailyEventId;
    expect(DAILY_EVENT_IDS).toContain(first);
    expect(first).not.toBe('low-tide');
    expect(deserialize(JSON.stringify(v7))?.dailyEventId).toBe(first);
    const removed = JSON.stringify({ ...old, dailyEventId: 'removed' });
    expect(deserialize(removed)?.dailyEventId).toBe(first);
  });

  it('rejects a save whose event has the wrong type', () => {
    expect(
      deserialize(JSON.stringify({ ...createNewGame(), dailyEventId: 3 })),
    ).toBeNull();
  });
});
