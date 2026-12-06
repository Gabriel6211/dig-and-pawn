/**
 * Daily shop goals (E9): one small goal per shop day that pricing everything
 * at Fair rarely reaches, so Bargain or High is sometimes the better price.
 * Reaching it adds a point to a shop perk (shopPerks.ts) for good. Pure,
 * tested in shopGoals.test.ts. Functions that take `state` change it in
 * place, so call them inside gameStore.update().
 *
 * A goal is offered once a day, on the shop's notice board, and only from
 * goals the player's stock (shelves and storage, junk left out) can reach.
 * The player accepts or declines it before opening the shop (owner's
 * choice); only an accepted goal counts sales. Opening the shop without
 * answering lets the offer go.
 */
import {
  GOAL_EARN_RATIO,
  GOAL_STEALS,
  GOAL_MORE_TIPS_STOCK,
  SHOP_PERK_EFFECTS,
} from '../data/balance';
import { ITEMS } from '../data/items';
import { t } from '../i18n';
import type { ItemDef, ItemInstance } from '../types/items';
import { isJunk } from './dealer';
import type { Rng } from './rng';
import type { Visit } from './shop';
import {
  nextLevelAt,
  perkLevel,
  SHOP_PERK_IDS,
  type ShopPerkId,
} from './shopPerks';
import type { GameState } from './state';
import { getModifiers } from './upgrades';
import { customerValue } from './value';

/**
 * What a goal asks, and the price it pushes:
 * - `steals`: sell N priced as a steal (Bargain).
 * - `bargainHunter`: sell to N bargain hunters, who rarely pay Fair (Bargain).
 * - `tips`: get N tips; cheaper prices tip more often (Bargain).
 * - `pricey`: sell one a customer calls pricey (High).
 * - `earn`: take $N from sales, more than Fair on the best items gives (High).
 * - `collector`: sell to a collector at a pricey price; collectors pay more
 *   for things better than common (High).
 */
export type ShopGoalKind =
  'steals' | 'bargainHunter' | 'tips' | 'pricey' | 'earn' | 'collector';

/** The perk each kind of goal adds a point to. */
export const GOAL_PERK: Record<ShopGoalKind, ShopPerkId> = {
  steals: 'wordOfMouth',
  bargainHunter: 'wordOfMouth',
  tips: 'friendlyShop',
  pricey: 'goodName',
  earn: 'goodName',
  collector: 'collectors',
};

export const SHOP_GOAL_KINDS = Object.keys(GOAL_PERK) as ShopGoalKind[];

export function isShopGoalKind(value: unknown): value is ShopGoalKind {
  return typeof value === 'string' && Object.hasOwn(GOAL_PERK, value);
}

/** Waiting on the board, taken, or turned down. */
export type GoalStatus = 'offered' | 'accepted' | 'declined';

export function isGoalStatus(value: unknown): value is GoalStatus {
  return value === 'offered' || value === 'accepted' || value === 'declined';
}

export interface ShopGoal {
  /** The day it's for. A goal from an earlier day is over. */
  day: number;
  status: GoalStatus;
  kind: ShopGoalKind;
  /** How many sales, tips or dollars it asks for. */
  target: number;
  /** How many so far. Reached when progress >= target. */
  progress: number;
}

/** Items the player could sell today: on the shelves and in storage, no junk. */
export function stockToday(
  state: Readonly<GameState>,
  defs: readonly ItemDef[] = ITEMS,
): ItemInstance[] {
  const shelved = state.displaySlots.flatMap((s) => (s ? [s.item] : []));
  return [...shelved, ...state.backroom].filter((i) => !isJunk(i, defs));
}

/**
 * Every goal today's stock can reach, with its target. Empty without stock.
 * - steals: GOAL_STEALS, or fewer with fewer items.
 * - tips: 3 with GOAL_MORE_TIPS_STOCK items or more, else 2 (needs 2 items).
 * - earn: GOAL_EARN_RATIO × what customers feel the best shelves-full of
 *   stock is worth (needs 2 items).
 * - bargainHunter: 2, or 1 with a single item.
 * - collector: needs an item better than common (collectors pass on those).
 */
export function possibleGoals(
  state: Readonly<GameState>,
  defs: readonly ItemDef[] = ITEMS,
): { kind: ShopGoalKind; target: number }[] {
  const stock = stockToday(state, defs);
  if (stock.length === 0) return [];
  const { priceTolerance } = getModifiers(state);
  const worth = (item: ItemInstance) =>
    customerValue(item, priceTolerance, defs);
  const best = stock
    .map(worth)
    .sort((a, b) => b - a)
    .slice(0, state.displaySlots.length);
  const earn = Math.round(GOAL_EARN_RATIO * best.reduce((s, v) => s + v, 0));
  const rarity = (item: ItemInstance) =>
    defs.find((d) => d.id === item.defId)?.rarity;
  const goals: { kind: ShopGoalKind; target: number }[] = [
    { kind: 'steals', target: Math.min(GOAL_STEALS, stock.length) },
    { kind: 'bargainHunter', target: Math.min(2, stock.length) },
    { kind: 'pricey', target: 1 },
  ];
  if (stock.length >= 2) {
    goals.push({
      kind: 'tips',
      target: stock.length >= GOAL_MORE_TIPS_STOCK ? 3 : 2,
    });
    goals.push({ kind: 'earn', target: Math.max(1, earn) });
  }
  if (stock.some((item) => rarity(item) !== 'common')) {
    goals.push({ kind: 'collector', target: 1 });
  }
  return goals;
}

/** Today's goal, or null if it's from another day (or there's none). */
export function todaysGoal(state: Readonly<GameState>): ShopGoal | null {
  const goal = state.shopGoal;
  return goal && goal.day === state.day ? goal : null;
}

/** True once the goal's progress reaches its target. */
export function isGoalDone(goal: Readonly<ShopGoal>): boolean {
  return goal.progress >= goal.target;
}

/**
 * Picks today's goal if there isn't one yet and the shop hasn't opened
 * today: one of possibleGoals(), not the same kind as the last goal. Does
 * nothing without stock (it tries again next time). Returns today's goal.
 */
export function ensureTodaysGoal(
  state: GameState,
  rng: Rng,
  defs: readonly ItemDef[] = ITEMS,
): ShopGoal | null {
  const current = todaysGoal(state);
  if (current || state.lastShopDay >= state.day) return current;
  const options = possibleGoals(state, defs);
  const fresh = options.filter((g) => g.kind !== state.shopGoal?.kind);
  const pool = fresh.length > 0 ? fresh : options;
  if (pool.length === 0) return null;
  const { kind, target } = rng.pick(pool);
  state.shopGoal = {
    day: state.day,
    status: 'offered',
    kind,
    target,
    progress: 0,
  };
  return state.shopGoal;
}

/**
 * Today's goal while it's waiting for an answer: offered, and the shop
 * hasn't opened today (opening lets it go). Null otherwise.
 */
export function offeredGoal(state: Readonly<GameState>): ShopGoal | null {
  const goal = todaysGoal(state);
  return goal?.status === 'offered' && state.lastShopDay < state.day
    ? goal
    : null;
}

/** Today's goal once accepted, else null. Only this one counts sales. */
export function acceptedGoal(state: Readonly<GameState>): ShopGoal | null {
  const goal = todaysGoal(state);
  return goal?.status === 'accepted' ? goal : null;
}

/** Accepts (true) or declines today's offered goal. False if none is offered. */
export function answerGoal(state: GameState, accept: boolean): boolean {
  const goal = offeredGoal(state);
  if (!goal) return false;
  goal.status = accept ? 'accepted' : 'declined';
  return true;
}

/** How a sale moved today's goal. */
export interface GoalProgress {
  goal: ShopGoal;
  /** True on the sale that reached it: its perk got a point. */
  justDone: boolean;
}

/**
 * Counts a customer's visit towards today's goal (only sales count). When it
 * reaches the target, the goal's perk gets a point. Returns null when the
 * visit didn't move the goal.
 */
export function recordGoalProgress(
  state: GameState,
  visit: Readonly<Visit>,
): GoalProgress | null {
  const goal = acceptedGoal(state);
  if (!goal || !visit.buys || isGoalDone(goal)) return null;
  const add = progressFrom(goal.kind, visit);
  if (add === 0) return null;
  goal.progress = Math.min(goal.target, goal.progress + add);
  const justDone = isGoalDone(goal);
  if (justDone) {
    const perk = GOAL_PERK[goal.kind];
    state.perkPoints[perk] = (state.perkPoints[perk] ?? 0) + 1;
  }
  return { goal, justDone };
}

function progressFrom(kind: ShopGoalKind, visit: Readonly<Visit>): number {
  switch (kind) {
    case 'steals':
      return visit.reaction === 'steal' ? 1 : 0;
    case 'bargainHunter':
      return visit.customer === 'bargainHunter' ? 1 : 0;
    case 'tips':
      return visit.tip > 0 ? 1 : 0;
    case 'pricey':
      return visit.reaction === 'pricey' ? 1 : 0;
    case 'earn':
      return visit.price;
    case 'collector':
      return visit.customer === 'collector' && visit.reaction === 'pricey'
        ? 1
        : 0;
  }
}

// --- Text --------------------------------------------------------------------

/** What the goal asks, e.g. "Sell 2 as a steal" or "Earn $120 from sales". */
export function goalText(goal: Readonly<ShopGoal>): string {
  return t(`goal.${goal.kind}`, { count: goal.target });
}

/** Progress, e.g. "1/2", or "$40/$120" for an earn goal. */
export function goalProgressText(goal: Readonly<ShopGoal>): string {
  return goal.kind === 'earn'
    ? `$${goal.progress}/$${goal.target}`
    : `${goal.progress}/${goal.target}`;
}

/** The perk's name. */
export function perkName(perk: ShopPerkId): string {
  return t(`perk.${perk}`);
}

/**
 * Where the goal's perk stands, e.g. "Good name 3/5" (points towards the
 * next level), or "Good name: top level".
 */
export function perkProgressText(
  state: Readonly<GameState>,
  perk: ShopPerkId,
): string {
  const points = state.perkPoints[perk] ?? 0;
  const next = nextLevelAt(points);
  return next === null
    ? t('perk.max', { perk: perkName(perk) })
    : t('perk.progress', { perk: perkName(perk), points, next });
}

/** What the perk does, in a full sentence, e.g. "Good name: customers pay 8% more…". */
export function perkEffectText(perk: ShopPerkId): string {
  switch (perk) {
    case 'wordOfMouth':
      return t('perk.effect.wordOfMouth', {
        amount: SHOP_PERK_EFFECTS.wordOfMouth.add,
      });
    case 'goodName':
      return t('perk.effect.goodName', {
        percent: Math.round(SHOP_PERK_EFFECTS.goodName.add * 100),
      });
    case 'friendlyShop':
    case 'collectors':
      // "50% more", not "1.5x": no decimals to write per language.
      return t(`perk.effect.${perk}`, {
        percent: Math.round((SHOP_PERK_EFFECTS[perk].multiply - 1) * 100),
      });
  }
}

/** The goal in full, for the board's note: "Sell 1 item at a High price". */
export function goalFullText(goal: Readonly<ShopGoal>): string {
  return t(`goal.full.${goal.kind}`, { count: goal.target });
}

/** The perk's level now: "Good name: level 1 now". */
export function perkNowText(
  state: Readonly<GameState>,
  perk: ShopPerkId,
): string {
  const level = perkLevel(state.perkPoints[perk] ?? 0);
  return t('goal.perkNow', {
    perk: perkName(perk),
    level,
    bonus: perkBonusText(perk, level),
  });
}

/**
 * What the perk gives in all at this level, like getModifiers adds it up:
 * "add" perks add per level, "multiply" perks multiply per level.
 */
function perkBonusText(perk: ShopPerkId, level: number): string {
  if (level === 0) return t('perk.now.none');
  switch (perk) {
    case 'wordOfMouth':
      return t('perk.now.wordOfMouth', {
        amount: SHOP_PERK_EFFECTS.wordOfMouth.add * level,
      });
    case 'goodName':
      return t('perk.now.goodName', {
        percent: Math.round(SHOP_PERK_EFFECTS.goodName.add * level * 100),
      });
    case 'friendlyShop':
    case 'collectors':
      return t(`perk.now.${perk}`, {
        percent: Math.round(
          (SHOP_PERK_EFFECTS[perk].multiply ** level - 1) * 100,
        ),
      });
  }
}

/** Where the perk stands: "(0 of 1 points to reach level 1)", or at its top. */
export function perkNextText(
  state: Readonly<GameState>,
  perk: ShopPerkId,
): string {
  const points = state.perkPoints[perk] ?? 0;
  const next = nextLevelAt(points);
  return next === null
    ? t('goal.rewardMax')
    : t('goal.rewardNext', { points, next, level: perkLevel(points) + 1 });
}

/** One line per perk the shop has, e.g. "Good name lv 2", for the day report. */
export function perkLevelLines(state: Readonly<GameState>): string[] {
  return SHOP_PERK_IDS.flatMap((perk) => {
    const level = perkLevel(state.perkPoints[perk] ?? 0);
    return level > 0 ? [t('perk.level', { perk: perkName(perk), level })] : [];
  });
}

/**
 * How today's accepted goal went, for the day report: null without one. A
 * goal reached today may have taken its perk up a level.
 */
export function goalResult(
  state: Readonly<GameState>,
): { goal: ShopGoal; perk: ShopPerkId; newLevel: number | null } | null {
  const goal = acceptedGoal(state);
  if (!goal) return null;
  const perk = GOAL_PERK[goal.kind];
  const leveled = isGoalDone(goal) && justLeveledUp(state, perk);
  return {
    goal: { ...goal },
    perk,
    newLevel: leveled ? perkLevel(state.perkPoints[perk] ?? 0) : null,
  };
}

/** True when the point just added took the perk up a level. */
export function justLeveledUp(
  state: Readonly<GameState>,
  perk: ShopPerkId,
): boolean {
  const points = state.perkPoints[perk] ?? 0;
  return points > 0 && perkLevel(points) > perkLevel(points - 1);
}
