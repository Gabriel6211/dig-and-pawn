import { describe, expect, it } from 'vitest';
import { DIG_CONDITION_AFTER_MISSES } from '../data/balance';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import { bagSize } from './bag';
import { createRng } from './rng';
import {
  AVERAGE_PLAYER,
  FAIR_PLAYER,
  allGoals,
  checkPacing,
  median,
  playDig,
  playRun,
  simulateGame,
  simulateMany,
} from './simulation';
import { createNewGame } from './state';

const beach = LOCATIONS[0];
const item = (id: string) => ITEMS.find((d) => d.id === id)!;

// These two play 400 games each. Since P10 a game runs until every set is
// done, and on CI they take about 40 s, over the 30 s default.
const SLOW_SIM_TIMEOUT = 120_000;

describe('simulation', () => {
  it('is deterministic: the same seed plays the same game', () => {
    expect(simulateGame({ seed: 7 })).toEqual(simulateGame({ seed: 7 }));
  });

  it('a dig ends in one of the real conditions', () => {
    const conditions = new Set<number>();
    for (let seed = 1; seed <= 300; seed++) {
      const dig = playDig(
        createNewGame(),
        item('spanish-escudo'),
        createRng(seed),
      );
      conditions.add(dig.condition);
      expect(dig.seconds).toBeGreaterThan(0);
    }
    expect([...conditions].sort()).toEqual(
      [0, ...DIG_CONDITION_AFTER_MISSES].sort(),
    );
  });

  it('a perfect player never misses; a slow one breaks most legendaries', () => {
    const perfect = { ...AVERAGE_PLAYER, reactionSeconds: 1e-6 };
    const slow = { ...AVERAGE_PLAYER, reactionSeconds: 1 };
    let broken = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const state = createNewGame();
      const def = item('spanish-escudo');
      expect(playDig(state, def, createRng(seed), perfect).condition).toBe(100);
      if (playDig(state, def, createRng(seed), slow).condition === 0) broken++;
    }
    expect(broken).toBeGreaterThan(50);
  });

  it('a run never brings home more than the bag holds', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const state = createNewGame();
      const run = playRun(state, beach, createRng(seed));
      expect(run.items.length).toBeLessThanOrEqual(bagSize(state));
    }
  });

  it('every goal is eventually bought, cheapest first', () => {
    const game = simulateGame({ seed: 1 });
    const goals = allGoals();
    expect(Object.keys(game.reached)).toHaveLength(goals.length);
    const order = game.days.flatMap((d) => d.bought);
    const costs = order.map((id) => goals.find((g) => g.id === id)!.cost);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
  });

  it('median works for odd and even counts', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });

  // The balance guard: change a cost or a balance number and this tells you
  // if the pacing targets (PACING_TARGETS in simulation.ts) still hold.
  // `npm run sim` shows the details.
  it('meets every pacing target', () => {
    const checks = checkPacing(simulateMany(200, { events: false }));
    expect(checks.filter((c) => !c.ok)).toEqual([]);
  });

  // P8: events are a bonus on top; they mustn't hurry the game along too much.
  it(
    'daily events make the game at most 12% shorter, tier 2 still on time',
    () => {
      const games = simulateMany(200);
      const plain = simulateMany(200, { events: false });
      // Until the last purchase: since P10 a game plays on to finish its sets.
      const length = (results: typeof games) =>
        median(
          results.map((r) =>
            Math.max(...Object.values(r.reached).map((h) => h.minutes)),
          ),
        );
      const ratio = length(games) / length(plain);
      expect(ratio).toBeLessThan(1);
      expect(ratio).toBeGreaterThan(0.88);
      const tier2 = median(games.map((r) => r.reached['tier-2'].minutes));
      expect(tier2).toBeGreaterThanOrEqual(15);
      expect(tier2).toBeLessThanOrEqual(20);
    },
    SLOW_SIM_TIMEOUT,
  );

  // E9: changing prices for the daily goals pays; always Fair still works.
  it(
    'a player who follows the shop goals out-earns one who always prices at Fair',
    () => {
      const follower = simulateMany(200, { events: false });
      const fair = simulateMany(200, { events: false, player: FAIR_PLAYER });
      const earnedBy = (results: typeof fair, minutes: number) =>
        median(
          results.map((r) =>
            r.days
              .filter((d) => d.minutes <= minutes)
              .reduce((sum, d) => sum + d.earned, 0),
          ),
        );
      // About +8% by 30 min and 2 min sooner overall since RUN-FEEL made runs
      // pay more; stronger perks would break the pacing targets again.
      expect(earnedBy(follower, 30)).toBeGreaterThan(1.05 * earnedBy(fair, 30));
      // Time to buy every upgrade, not the last day: since P10 a game also runs
      // until every collection set is done, which is down to finds, not money.
      const length = (results: typeof fair) =>
        median(
          results.map((r) =>
            Math.max(...Object.values(r.reached).map((g) => g.minutes)),
          ),
        );
      expect(length(follower)).toBeLessThan(0.985 * length(fair));
      // Always Fair still buys everything, only later.
      expect(fair.every((r) => Object.keys(r.reached).length > 0)).toBe(true);
      expect(
        median(fair.map((r) => r.reached['tier-3']?.minutes ?? Infinity)),
      ).toBeLessThan(Infinity);
    },
    SLOW_SIM_TIMEOUT,
  );
});
