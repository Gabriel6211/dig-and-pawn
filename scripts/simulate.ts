/**
 * npm run sim: plays many fresh saves with an "average player" through the
 * real game rules (src/systems/simulation.ts) and prints how fast money comes
 * in, when each upgrade, detector and location is bought, and whether the
 * pacing targets (PACING_TARGETS in src/systems/simulation.ts) are met.
 *
 *   npm run sim                  200 games
 *   npm run sim -- --games 1000  more games, steadier numbers
 *   npm run sim -- --events      with the daily events (P8; pacing targets are for without)
 *
 * Exits with code 1 when a pacing target is missed.
 */
import {
  AVERAGE_PLAYER,
  FAIR_PLAYER,
  checkPacing,
  median,
  progressionTiers,
  simulateMany,
  summarizeGoals,
  summarizeSets,
  tierMinutes,
  type SimResult,
} from '../src/systems/simulation';

const gamesArg = process.argv.indexOf('--games');
const games = gamesArg > 0 ? Number(process.argv[gamesArg + 1]) : 200;

// Daily events (P8) off: see checkPacing().
const events = process.argv.includes('--events');
const results = simulateMany(games, { events });

/** Pads every column to its widest cell; numbers line up on the right. */
function table(header: string[], rows: (string | number)[][]): string {
  const cells = [header, ...rows.map((r) => r.map(String))];
  const widths = header.map((_, i) =>
    Math.max(...cells.map((r) => r[i].length)),
  );
  const line = (r: string[]) =>
    r
      .map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i])))
      .join('  ');
  return [
    line(cells[0]),
    widths.map((w) => '-'.repeat(w)).join('  '),
    ...cells.slice(1).map(line),
  ].join('\n');
}

const minutes = (m: number) => (Number.isFinite(m) ? m.toFixed(1) : '-');
const dollars = (n: number) => (Number.isFinite(n) ? `$${Math.round(n)}` : '-');

console.log(
  `Dig & Pawn economy simulation: ${games} games (each run at the best location unlocked)`,
);
console.log(
  `Average player: ${JSON.stringify(AVERAGE_PLAYER)
    .replace(/[{}"]/g, '')
    .replace(/,/g, ', ')}\n`,
);

// --- Money over time --------------------------------------------------------
const lastRun = Math.max(...results.map((r) => r.days.length));
const sampleRuns = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60]
  .concat(Array.from({ length: 5 }, (_, i) => 80 + i * 20))
  .filter((run) => run <= lastRun);
const dayStat = (run: number, pick: (r: SimResult, i: number) => number) =>
  median(
    results.filter((r) => r.days.length >= run).map((r) => pick(r, run - 1)),
  );
console.log(
  'MONEY OVER TIME (median game; games end once everything is bought and every set complete)',
);
console.log(
  table(
    [
      'Run',
      'Minutes',
      'Items found',
      'Earned that day',
      'Tips that day',
      'Earned in total',
    ],
    sampleRuns.map((run) => [
      run,
      minutes(dayStat(run, (r, i) => r.days[i].minutes)),
      dayStat(run, (r, i) => r.days[i].found),
      dollars(dayStat(run, (r, i) => r.days[i].earned)),
      dollars(dayStat(run, (r, i) => r.days[i].tips)),
      dollars(
        dayStat(run, (r, i) =>
          r.days.slice(0, i + 1).reduce((sum, d) => sum + d.earned, 0),
        ),
      ),
    ]),
  ),
);

// --- Goals ------------------------------------------------------------------
console.log(
  '\nWHEN EACH GOAL IS BOUGHT (the player buys the cheapest thing they can afford)',
);
console.log(
  table(
    ['Goal', 'Cost', 'Run', 'Minutes', '10%-90% of games', 'Bought in'],
    summarizeGoals(results).map((s) => [
      s.goal.name,
      dollars(s.goal.cost),
      Number.isFinite(s.medianRun) ? s.medianRun : '-',
      minutes(s.medianMinutes),
      `${minutes(s.p10Minutes)}-${minutes(s.p90Minutes)}`,
      `${s.reachedIn}/${games}`,
    ]),
  ),
);

// --- Collection sets (P10) -------------------------------------------------
console.log(
  '\nWHEN EACH SET IS COMPLETED (its reward: the selling perks are set rewards)',
);
console.log(
  table(
    ['Set', 'Reward', 'Minutes', '10%-90% of games', 'Completed in'],
    summarizeSets(results).map((s) => [
      s.set.name,
      s.set.rewardText,
      minutes(s.medianMinutes),
      `${minutes(s.p10Minutes)}-${minutes(s.p90Minutes)}`,
      `${s.completedIn}/${games}`,
    ]),
  ),
);

// --- Tiers ------------------------------------------------------------------
console.log('\nTIERS (minutes until everything in the tier is bought)');
const { upgrades, detectors, locations } = progressionTiers();
for (const group of [upgrades, detectors, locations]) {
  let previous = 0;
  console.log(
    table(
      ['Tier', 'Reached at', 'Time to reach'],
      group.map((tier) => {
        const at = tierMinutes(results, tier);
        const row = [tier.name, minutes(at), minutes(at - previous)];
        previous = at;
        return row;
      }),
    ),
  );
  console.log();
}

// --- Pricing (E9) -----------------------------------------------------------
// The average player follows the daily shop goals; compare one who always
// prices at Fair. Adapting prices must pay clearly; always Fair still works.
const fairResults = simulateMany(games, { events, player: FAIR_PLAYER });
const earnedBy = (rs: SimResult[], m: number) =>
  median(
    rs.map((r) =>
      r.days.filter((d) => d.minutes <= m).reduce((s, d) => s + d.earned, 0),
    ),
  );
const reachedAt = (rs: SimResult[], id: string) =>
  median(rs.map((r) => r.reached[id]?.minutes ?? Infinity));
const gameLength = (rs: SimResult[]) =>
  median(rs.map((r) => r.days[r.days.length - 1].minutes));
const goalsDone = (rs: SimResult[]) => {
  const days = rs.flatMap((r) => r.days.filter((d) => d.shopGoal));
  const done = days.filter((d) => d.shopGoal?.done).length;
  return `${Math.round((100 * done) / Math.max(1, days.length))}%`;
};
console.log('PRICING: follows the shop goals vs always Fair (median game)');
console.log(
  table(
    [
      'Player',
      'Goals reached',
      'Earned by 15 min',
      'By 30 min',
      'By 45 min',
      'Tier 2 at',
      'Everything at',
    ],
    [
      ['Follows goals', results],
      ['Always Fair', fairResults],
    ].map(([name, rs]) => {
      const r = rs as SimResult[];
      return [
        name as string,
        goalsDone(r),
        dollars(earnedBy(r, 15)),
        dollars(earnedBy(r, 30)),
        dollars(earnedBy(r, 45)),
        minutes(reachedAt(r, 'tier-2')),
        minutes(gameLength(r)),
      ];
    }),
  ),
);
console.log();

// --- Pacing targets ---------------------------------------------------------
console.log('PACING TARGETS');
const checks = checkPacing(results);
console.log(
  table(
    ['', 'Check', 'Median game', 'Target'],
    checks.map((c) => [
      c.ok ? 'OK' : 'MISS',
      c.name,
      c.value.toFixed(2),
      `${c.range[0]}-${c.range[1]}`,
    ]),
  ),
);
const missed = checks.filter((c) => !c.ok).length;
console.log(
  missed === 0
    ? '\nAll pacing targets met.'
    : `\n${missed} pacing target(s) missed.`,
);
process.exitCode = missed === 0 ? 0 : 1;
