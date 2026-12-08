/**
 * Economy simulation (E6): plays a fresh save with an "average player" through
 * the real game rules, so balance is set with numbers, not guesses.
 * `npm run sim` prints the results (scripts/simulate.ts) and simulation.test.ts
 * fails if a balance change breaks the pacing targets.
 *
 * What is real: target depths and loot (rollDepths, rollTarget), the detector's
 * depth, radius and discrimination, the dig's zones and speeds and how misses
 * become condition (createDig, press), the bag, item values, customers and
 * the shop day (customerArrivals, pickCustomerType, customerVisit), the
 * dealer, buying (buyUpgrade, buyDetector, unlockLocation), the daily events (P8) and each location's
 * loot and ground (P4: the player always detects at the best location they
 * have unlocked). Changing balance.ts or the
 * content data changes the simulation.
 *
 * What is modelled: the player. How long they take to find a target, how
 * often they hit a dig zone, how they price and how long menus take are the
 * assumptions in AVERAGE_PLAYER. Positions on the map are not simulated.
 *
 * Pricing (E9): AVERAGE_PLAYER follows the daily shop goal (goalPriceRatio)
 * and is the one the pacing targets are for; FAIR_PLAYER always prices at
 * Fair, to check that still works, only slower.
 */
import {
  FIRST_FIND_MIN_CONDITION,
  QUICK_PRICE_RATIO,
  SHOP_DAY_MS,
  SHOP_FAST_FORWARD,
} from '../data/balance';
import { COLLECTION_SETS } from '../data/collections';
import { DETECTORS } from '../data/detectors';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import {
  UPGRADE_TRACKS,
  UPGRADES,
  levelId,
  upgradeLevel,
} from '../data/upgrades';
import type { CollectionSetDef } from '../types/collections';
import type { ItemDef, ItemInstance } from '../types/items';
import type { LocationDef } from '../types/locations';
import {
  addItem,
  bagSize,
  createBag,
  createItemInstance,
  replaceItem,
  type Bag,
} from './bag';
import { pickCustomerType } from './customers';
import { isJunk, sellAllJunk, sellToDealer } from './dealer';
import { detectorStats, rollDepths } from './detector';
import { buyDetector, detectorBuyProblem } from './detectors';
import {
  createDig,
  currentStep,
  digResult,
  digTools,
  press,
  travelTo,
} from './dig';
import {
  bestUnlockedLocation,
  unlockLocation,
  unlockProblem,
} from './locations';
import { rollTarget } from './loot';
import { getsFirstFind, rollFirstFind } from './onboarding';
import { createRng, type Rng } from './rng';
import {
  answerGoal,
  ensureTodaysGoal,
  isGoalDone,
  todaysGoal,
  type ShopGoal,
  type ShopGoalKind,
} from './shopGoals';
import { locationToday } from './dailyEvents';
import { runDurationMs } from './run';
import { finishRun } from './runSummary';
import {
  customerArrivals,
  customerVisit,
  openShop,
  placeOnShelf,
  pricedSlots,
  setShelfPrice,
} from './shop';
import { completedSets } from './collection';
import { createNewGame, type GameState } from './state';
import { buyProblem, buyUpgrade, getModifiers } from './upgrades';
import { customerValue, estimatedValue } from './value';

/** How the simulated player plays: assumptions about people, not game rules. */
export interface PlayerModel {
  /**
   * Seconds of walking and sweeping to find and pinpoint one target with a
   * detector of `searchRadiusPx`. A wider coil finds them faster (scaled by
   * radius), a narrower one slower.
   */
  searchSeconds: number;
  /** The radius `searchSeconds` is for, in game pixels (the starter's). */
  searchRadiusPx: number;
  /**
   * Dig skill: the chance to hit a zone is 1 − e^(−window ÷ reactionSeconds),
   * where window is how long the cursor stays inside it (width ÷ speed).
   * 0.095 hits the first zone 95% of the time and a legendary's last about 40%.
   */
  reactionSeconds: number;
  /** How many times faster than normal the player runs the shop day (the x3 button). */
  shopSpeed: number;
  /** Seconds the last customers take to leave after closing. */
  shopTailSeconds: number;
  /** Seconds per day spent in menus: the summary, shelving, the upgrade tree. */
  menuSeconds: number;
  /** Price ÷ value the player asks (assumes they've learned prices from the notebook). */
  priceRatio: number;
  /**
   * Follows the daily shop goal (E9): Bargain or High on just the items the
   * goal needs (goalPriceRatio), priceRatio on the rest. false = always priceRatio.
   */
  followsGoals: boolean;
  /** Non-junk items kept in storage per shelf; the cheaper extra ones go to the dealer. */
  storagePerShelf: number;
}

export const AVERAGE_PLAYER: PlayerModel = {
  searchSeconds: 8,
  searchRadiusPx: 192,
  reactionSeconds: 0.095,
  shopSpeed: SHOP_FAST_FORWARD,
  shopTailSeconds: 5,
  menuSeconds: 30,
  priceRatio: QUICK_PRICE_RATIO.fair,
  followsGoals: true,
  storagePerShelf: 2,
};

/** The same player, but always at Fair: no reason to change prices (E9). */
export const FAIR_PLAYER: PlayerModel = {
  ...AVERAGE_PLAYER,
  followsGoals: false,
};

/** Something the player saves up for: an upgrade level, a detector or a location. */
export interface Goal {
  id: string;
  name: string;
  kind: 'upgrade' | 'detector' | 'location';
  cost: number;
}

const DETECTOR_PREFIX = 'detector:';
/** A location goal's id is its tier, e.g. 'tier-2', so pacing checks don't depend on names. */
const TIER_PREFIX = 'tier-';

/**
 * Upgrade tracks the simulated player never buys because they do nothing for
 * it: the Price Guide (E11) and Call an Expert only reveal values, and the
 * simulation already prices every item from its true value. Buying them would
 * only delay the next location or detector (E11 pushed tier 2 to 21+ min).
 * Real players can put that money elsewhere too, so the economy is paced
 * without them; blind early pricing is for playtests (e11-blind-early-pricing).
 */
export const SIM_SKIPPED_TRACKS: ReadonlySet<string> = new Set([
  ...UPGRADE_TRACKS.filter((t) => t.rarity !== undefined).map((t) => t.id),
  'expert',
]);

/** True for an upgrade level the simulation never buys (SIM_SKIPPED_TRACKS). */
function simSkips(upgradeId: string): boolean {
  const track = upgradeLevel(upgradeId)?.track;
  return track !== undefined && SIM_SKIPPED_TRACKS.has(track.id);
}

/** Every goal in the game, cheapest first. */
export function allGoals(): Goal[] {
  const goals: Goal[] = [
    ...UPGRADES.filter((u) => !simSkips(u.id)).map((u) => ({
      id: u.id,
      name: u.name,
      kind: 'upgrade' as const,
      cost: u.cost,
    })),
    ...DETECTORS.filter((d) => d.cost > 0).map((d) => ({
      id: DETECTOR_PREFIX + d.id,
      name: d.name,
      kind: 'detector' as const,
      cost: d.cost,
    })),
    ...LOCATIONS.filter((l) => l.unlockCost > 0).map((l) => ({
      id: TIER_PREFIX + l.tier,
      name: l.name,
      kind: 'location' as const,
      cost: l.unlockCost,
    })),
  ];
  return goals.sort((a, b) => a.cost - b.cost);
}

/** One day: a run, then the shop, then buying upgrades. */
export interface DayLog {
  run: number;
  /** Minutes of play at the end of this day. */
  minutes: number;
  /** Items brought home from the run. */
  found: number;
  /** Money earned today (shop and dealer). */
  earned: number;
  /** The part of `earned` that customers tipped (E7). */
  tips: number;
  /** Money left after buying. */
  money: number;
  /** Goal ids bought today. */
  bought: string[];
  /** Today's shop goal (E9) and whether it was reached; null = none. */
  shopGoal: { kind: ShopGoalKind; done: boolean } | null;
}

export interface SimResult {
  days: DayLog[];
  /** Goal id → when it was bought. */
  reached: Record<string, { run: number; minutes: number }>;
  /**
   * Collection set id → when it was completed (P10: the selling perks are
   * set rewards, so when they arrive matters for pacing).
   */
  setsCompleted: Record<string, { run: number; minutes: number }>;
}

export interface SimOptions {
  seed: number;
  maxRuns?: number;
  player?: PlayerModel;
  /** false = a game without daily events (P8). */
  events?: boolean;
}

/**
 * Plays one fresh save until every goal is bought or `maxRuns` runs are over.
 * Each run is at the best location unlocked so far (the Beach at first).
 */
export function simulateGame({
  seed,
  maxRuns = 150,
  player = AVERAGE_PLAYER,
  events = true,
}: SimOptions): SimResult {
  const rng = createRng(seed);
  // Their own stream, so a game without events plays as if there were none.
  const eventRng = createRng(seed + 1_000_000);
  const state = createNewGame();
  if (!events) state.dailyEventId = null;
  const goals = allGoals();
  const days: DayLog[] = [];
  const reached: SimResult['reached'] = {};
  const setsCompleted: SimResult['setsCompleted'] = {};
  let seconds = 0;

  for (let run = 1; run <= maxRuns; run++) {
    const before = state.stats.totalEarned;
    const tipsBefore = state.stats.totalTips;
    const found = playRun(state, bestUnlockedLocation(state), rng, player);
    finishRun(state, found.items, eventRng);
    if (!events) state.dailyEventId = null;
    shopDay(state, rng, player);
    seconds +=
      found.seconds +
      SHOP_DAY_MS / 1000 / player.shopSpeed +
      player.shopTailSeconds +
      player.menuSeconds;
    const minutes = seconds / 60;
    const bought = buyGoals(state, goals);
    for (const id of bought) reached[id] = { run, minutes };
    for (const set of completedSets(state)) {
      setsCompleted[set.id] ??= { run, minutes };
    }
    days.push({
      run,
      minutes,
      found: found.items.length,
      earned: state.stats.totalEarned - before,
      tips: state.stats.totalTips - tipsBefore,
      money: state.money,
      bought,
      shopGoal: goalLog(todaysGoal(state)),
    });
    // Played on until every set is complete too, so their times are known.
    const allSets =
      Object.keys(setsCompleted).length === COLLECTION_SETS.length;
    if (Object.keys(reached).length === goals.length && allSets) break;
  }
  return { days, reached, setsCompleted };
}

/**
 * One detecting run: the player finds the targets the detector hears, one
 * after another, and digs each until the clock runs out. A dig still going
 * then is finished first (timeIsUp in run.ts). A full bag drops its cheapest item for a better find.
 */
export function playRun(
  state: GameState,
  place: LocationDef,
  rng: Rng,
  player: PlayerModel = AVERAGE_PLAYER,
): { items: ItemInstance[]; seconds: number } {
  const location = locationToday(state, place); // the day's event (P8)
  const modifiers = getModifiers(state);
  const detector = detectorStats(state);
  const duration = runDurationMs(state) / 1000;
  const searchTime =
    player.searchSeconds * (player.searchRadiusPx / detector.radiusPx);

  const heard: ItemDef[] = [];
  // R2: the guaranteed first find comes first, and its dig can't go badly.
  const firstFind = getsFirstFind(state) ? rollFirstFind(location, rng) : null;
  if (firstFind) heard.push(firstFind);
  for (const depthCm of rollDepths(location.targetCount, rng)) {
    const item = rollTarget(location, depthCm, modifiers, rng);
    const silentJunk = detector.discrimination && item.junk;
    if (depthCm <= detector.maxDepthCm && !silentJunk) heard.push(item);
  }

  let bag = createBag(bagSize(state));
  let time = 0;
  let lastDigEnd = 0;
  for (const [i, def] of heard.entries()) {
    time += searchTime;
    if (time >= duration) break;
    const dig = playDig(
      state,
      def,
      rng,
      player,
      location.groundHardness,
      firstFind && i === 0 ? FIRST_FIND_MIN_CONDITION : 0,
    );
    time += dig.seconds;
    lastDigEnd = time;
    if (dig.condition <= 0) continue; // broke: nothing to keep
    const found = createItemInstance(
      def,
      dig.condition,
      location.id,
      state.day,
      `sim-${state.day}-${rng.int(0, 1e9)}`,
    );
    bag = addItem(bag, found) ?? swapForCheapest(bag, found);
  }
  return { items: [...bag.items], seconds: Math.max(duration, lastDigEnd) };
}

/** Bag full: drops the cheapest item for the new find, if the find is worth more. */
function swapForCheapest(bag: Bag, found: ItemInstance): Bag {
  const cheapest = bag.items.reduce((a, b) =>
    estimatedValue(b) < estimatedValue(a) ? b : a,
  );
  if (estimatedValue(found) <= estimatedValue(cheapest)) return bag;
  return replaceItem(bag, cheapest.uid, found) ?? bag;
}

/**
 * Plays the real dig minigame with the modelled player: wait for the cursor
 * to reach each zone, then press, hitting with the PlayerModel's chance.
 * Harder ground (P4) moves the cursor faster, so zones are missed more often.
 * Returns the item's condition (0 = broke) and the seconds it took.
 */
export function playDig(
  state: GameState,
  def: ItemDef,
  rng: Rng,
  player: PlayerModel = AVERAGE_PLAYER,
  groundHardness = 1,
  minCondition = 0,
): { condition: number; seconds: number } {
  const dig = createDig(
    def.digSteps,
    digTools(state, groundHardness),
    rng,
    minCondition,
  );
  let seconds = 0;
  for (let step = currentStep(dig); step; step = currentStep(dig)) {
    const start = dig.targetStart;
    const end = start + step.targetWidth;
    const window = step.targetWidth / step.speed;
    seconds += travelTo(dig.cursor, start, end) / step.speed + window / 2;
    const hit = rng.float() < 1 - Math.exp(-window / player.reactionSeconds);
    // Put the cursor where the press lands; press() decides hit or miss.
    dig.cursor = hit ? (start + end) / 2 : start > 0 ? 0 : (end + 1) / 2;
    press(dig, rng);
  }
  return { condition: digResult(dig).condition, seconds };
}

/**
 * The shop day: junk to the dealer, the best items on the shelves at the
 * player's price, then the day's customers (restocking after each sale).
 * Afterwards storage keeps only the best few items; the rest go to the dealer.
 */
export function shopDay(
  state: GameState,
  rng: Rng,
  player: PlayerModel = AVERAGE_PLAYER,
): void {
  sellAllJunk(state);
  restock(state, player);
  // Every simulated player takes the goal; only AVERAGE_PLAYER prices for it.
  ensureTodaysGoal(state, rng);
  answerGoal(state, true);
  priceShelves(state, player);
  if (pricedSlots(state).length > 0 && openShop(state)) {
    const modifiers = getModifiers(state);
    const customers = customerArrivals(
      rng,
      SHOP_DAY_MS,
      modifiers.customersPerDay,
    ).length;
    for (let i = 0; i < customers; i++) {
      const priced = pricedSlots(state);
      if (priced.length === 0) break;
      const slot = rng.pick(priced);
      const type = pickCustomerType(rng, modifiers);
      const visit = customerVisit(state, slot, type, rng);
      if (visit?.buys) {
        restock(state, player);
        priceShelves(state, player);
      }
    }
  }
  const keep = state.displaySlots.length * player.storagePerShelf;
  for (const item of byValue(state.backroom).slice(keep)) {
    sellToDealer(state, item.uid);
  }
}

/** Puts the most valuable storage items on empty shelves (priceShelves prices them). */
function restock(state: GameState, player: PlayerModel): void {
  for (const item of byValue(state.backroom)) {
    if (!state.displaySlots.includes(null)) return;
    if (isJunk(item)) continue;
    placeOnShelf(state, item.uid);
  }
  priceShelves(state, player);
}

/**
 * Prices every shelf: the player's priceRatio, or what today's goal needs
 * (goalPriceRatio) for a player who follows goals. Prices are of what
 * customers feel it's worth, as the notebook shows them (Velvet Displays, P3).
 */
function priceShelves(state: GameState, player: PlayerModel): void {
  const goal = player.followsGoals ? todaysGoal(state) : null;
  const tolerance = getModifiers(state).priceTolerance;
  // Cheapest first: the goal's special prices go on the cheapest items.
  const slots = state.displaySlots
    .flatMap((shelf, slot) => (shelf ? [{ shelf, slot }] : []))
    .sort(
      (a, b) => estimatedValue(a.shelf.item) - estimatedValue(b.shelf.item),
    );
  slots.forEach(({ shelf, slot }, rank) => {
    const ratio =
      goal && !isGoalDone(goal)
        ? goalPriceRatio(goal, rank, shelf.item, player.priceRatio)
        : player.priceRatio;
    // Below value, rounded down: Bargain on a $2 item must still be a steal.
    const exact = customerValue(shelf.item, tolerance) * ratio;
    const price = Math.max(
      1,
      ratio < 1 ? Math.floor(exact) : Math.round(exact),
    );
    if (price !== shelf.price) setShelfPrice(state, slot, price);
  });
}

/**
 * The price ÷ value a goal-following player asks for the `rank`-th cheapest
 * shelf item (0 = cheapest) while the goal isn't reached yet:
 * - steals, bargain hunter, tips: Bargain on as many of the cheapest items as
 *   sales are still needed, `fair` on the rest.
 * - pricey: High on that many of the cheapest items.
 * - earn: High on everything.
 * - collector: High on anything better than common (collectors pay more for
 *   those, and others leave them on the shelf), `fair` on commons.
 */
export function goalPriceRatio(
  goal: Readonly<ShopGoal>,
  rank: number,
  item: ItemInstance,
  fair: number,
): number {
  const needed = rank < goal.target - goal.progress;
  switch (goal.kind) {
    case 'steals':
    case 'bargainHunter':
    case 'tips':
      return needed ? QUICK_PRICE_RATIO.bargain : fair;
    case 'pricey':
      return needed ? QUICK_PRICE_RATIO.high : fair;
    case 'earn':
      return QUICK_PRICE_RATIO.high;
    case 'collector':
      return itemDef(item).rarity === 'common' ? fair : QUICK_PRICE_RATIO.high;
  }
}

function itemDef(item: ItemInstance): ItemDef {
  const def = ITEMS.find((d) => d.id === item.defId);
  if (!def) throw new Error(`simulation: unknown item id "${item.defId}"`);
  return def;
}

function goalLog(goal: ShopGoal | null): DayLog['shopGoal'] {
  return goal && { kind: goal.kind, done: isGoalDone(goal) };
}

/** Most valuable first. */
function byValue(items: readonly ItemInstance[]): ItemInstance[] {
  return [...items].sort((a, b) => estimatedValue(b) - estimatedValue(a));
}

/** Buys the cheapest goal it can, again and again. Returns the ids bought. */
function buyGoals(state: GameState, goals: readonly Goal[]): string[] {
  const bought: string[] = [];
  for (;;) {
    const next = goals.find((goal) => canBuy(state, goal));
    if (!next) return bought;
    if (next.kind === 'upgrade') buyUpgrade(state, next.id);
    else if (next.kind === 'detector') {
      buyDetector(state, next.id.slice(DETECTOR_PREFIX.length));
    } else {
      unlockLocation(state, goalLocationId(next));
    }
    bought.push(next.id);
  }
}

/** The location a 'tier-N' goal unlocks. */
function goalLocationId(goal: Goal): string {
  const tier = Number(goal.id.slice(TIER_PREFIX.length));
  return LOCATIONS.find((l) => l.tier === tier)!.id;
}

function canBuy(state: GameState, goal: Goal): boolean {
  switch (goal.kind) {
    case 'upgrade':
      return buyProblem(state, goal.id) === null;
    case 'detector':
      return (
        detectorBuyProblem(state, goal.id.slice(DETECTOR_PREFIX.length)) ===
        null
      );
    case 'location':
      return unlockProblem(state, goalLocationId(goal)) === null;
  }
}

/** Plays `games` fresh saves with seeds 1, 2, 3… */
export function simulateMany(
  games: number,
  options: Omit<SimOptions, 'seed'> = {},
): SimResult[] {
  return Array.from({ length: games }, (_, i) =>
    simulateGame({ ...options, seed: i + 1 }),
  );
}

// --- Summaries and pacing checks --------------------------------------------

/** The middle value (the mean of the two middle ones for an even count). */
export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The value `p` (0–1) of the way up the sorted values: 0.1 = the fastest 10% are below it. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

export interface GoalSummary {
  goal: Goal;
  /** How many of the games bought it. */
  reachedIn: number;
  medianRun: number;
  medianMinutes: number;
  p10Minutes: number;
  p90Minutes: number;
}

/** When each goal was bought, across many games. */
export function summarizeGoals(results: readonly SimResult[]): GoalSummary[] {
  return allGoals().map((goal) => {
    const hits = results.flatMap((r) => r.reached[goal.id] ?? []);
    const minutes = hits.map((h) => h.minutes);
    return {
      goal,
      reachedIn: hits.length,
      medianRun: median(hits.map((h) => h.run)),
      medianMinutes: median(minutes),
      p10Minutes: percentile(minutes, 0.1),
      p90Minutes: percentile(minutes, 0.9),
    };
  });
}

export interface SetSummary {
  set: CollectionSetDef;
  /** How many of the games completed it. */
  completedIn: number;
  medianMinutes: number;
  p10Minutes: number;
  p90Minutes: number;
}

/** When each collection set was completed, across many games (P10). */
export function summarizeSets(results: readonly SimResult[]): SetSummary[] {
  return COLLECTION_SETS.map((set) => {
    const minutes = results.flatMap(
      (r) => r.setsCompleted[set.id]?.minutes ?? [],
    );
    return {
      set,
      completedIn: minutes.length,
      medianMinutes: median(minutes),
      p10Minutes: percentile(minutes, 0.1),
      p90Minutes: percentile(minutes, 0.9),
    };
  });
}

/** The pacing targets, checked on the median game. */
export const PACING_TARGETS = {
  /** The first purchase comes after this many runs. */
  firstPurchaseRun: [1, 2],
  /** The tier 2 location is bought after this many minutes of play. */
  secondLocationMinutes: [15, 20],
  /** Each tier takes this many times longer to reach than the one before. */
  tierGrowth: [1.5, 2],
  /**
   * Each location takes this many times longer to reach than the one before.
   * Looser than tierGrowth (owner's choice, P4): P3's shop upgrades are cheap
   * goals bought before saving up for the Ruins, which stretches that gap.
   */
  locationGrowth: [1.5, 3],
} as const satisfies Record<string, readonly [number, number]>;

/** A group of goals reached together: a ring of the upgrade tree, one detector or one location. */
export interface Tier {
  name: string;
  goalIds: string[];
}

/**
 * The tiers whose spacing is checked: upgrade tier N is level N of every
 * track that starts at the hub (a ring of the tree); side tracks that branch
 * off another upgrade (P3's shop upgrades, `after`) aren't in a ring.
 * Detector tiers are the paid models, cheapest first; location tiers (P4)
 * are the locations you pay for, in tier order.
 */
export function progressionTiers(): {
  upgrades: Tier[];
  detectors: Tier[];
  locations: Tier[];
} {
  // Tracks the simulation skips (Price Guide, Call an Expert) are never
  // reached, so they can't be in a ring.
  const rings = UPGRADE_TRACKS.filter(
    (t) => !t.after && !SIM_SKIPPED_TRACKS.has(t.id),
  );
  const levels = Math.max(...rings.map((t) => t.costs.length));
  const upgrades = Array.from({ length: levels }, (_, i) => ({
    name: `Upgrade level ${i + 1}`,
    goalIds: rings
      .filter((t) => t.costs.length > i)
      .map((t) => levelId(t.id, i + 1)),
  }));
  const detectors = DETECTORS.filter((d) => d.cost > 0).map((d) => ({
    name: d.name,
    goalIds: [DETECTOR_PREFIX + d.id],
  }));
  const locations = LOCATIONS.filter((l) => l.unlockCost > 0).map((l) => ({
    name: l.name,
    goalIds: [TIER_PREFIX + l.tier],
  }));
  return { upgrades, detectors, locations };
}

/** Median minutes until every goal of the tier is bought (Infinity if not in most games). */
export function tierMinutes(results: readonly SimResult[], tier: Tier): number {
  return median(
    results.map((r) =>
      Math.max(...tier.goalIds.map((id) => r.reached[id]?.minutes ?? Infinity)),
    ),
  );
}

export interface PacingCheck {
  name: string;
  value: number;
  range: readonly [number, number];
  ok: boolean;
}

function check(
  name: string,
  value: number,
  range: readonly [number, number],
): PacingCheck {
  return { name, value, range, ok: value >= range[0] && value <= range[1] };
}

/** Each tier's time to reach (from the tier before) ÷ the tier before's. */
function growthChecks(
  results: readonly SimResult[],
  tiers: readonly Tier[],
  range: readonly [number, number] = PACING_TARGETS.tierGrowth,
): PacingCheck[] {
  const times = tiers.map((tier) => tierMinutes(results, tier));
  const gaps = times.map((t, i) => t - (i === 0 ? 0 : times[i - 1]));
  return tiers
    .slice(1)
    .map((tier, i) =>
      check(
        `${tier.name} vs ${tiers[i].name} (time to reach)`,
        gaps[i + 1] / gaps[i],
        range,
      ),
    );
}

/**
 * Every pacing target, measured on the median game. Meant for games without
 * daily events (P8): the targets pace the economy itself, and its medians jump
 * by whole days, so the luck of the events would drown a balance mistake.
 */
export function checkPacing(results: readonly SimResult[]): PacingCheck[] {
  const firstRun = median(
    results.map(
      (r) => r.days.find((d) => d.bought.length > 0)?.run ?? Infinity,
    ),
  );
  const tier2 = median(
    results.map((r) => r.reached['tier-2']?.minutes ?? Infinity),
  );
  const { upgrades, detectors, locations } = progressionTiers();
  return [
    check('First purchase (run)', firstRun, PACING_TARGETS.firstPurchaseRun),
    check(
      'Tier 2 location (minutes)',
      tier2,
      PACING_TARGETS.secondLocationMinutes,
    ),
    ...growthChecks(results, upgrades),
    ...growthChecks(results, detectors),
    ...growthChecks(results, locations, PACING_TARGETS.locationGrowth),
  ];
}
