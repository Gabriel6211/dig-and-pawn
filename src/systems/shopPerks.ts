/**
 * Shop perks (E9): small bonuses that last forever, earned by reaching daily
 * shop goals (shopGoals.ts). Each goal adds a point to one perk; points turn
 * into levels at SHOP_PERK_LEVELS, and each level adds SHOP_PERK_EFFECTS.
 * Pure, tested in shopPerks.test.ts.
 *
 * Perks reuse bonuses the shop upgrades already have (more customers, more
 * collectors, higher prices accepted) plus the tip chance, so they plug into
 * getModifiers() like an upgrade does.
 */
import { SHOP_PERK_EFFECTS, SHOP_PERK_LEVELS } from '../data/balance';
import type { Modifier } from '../types/upgrades';
import type { GameState } from './state';

export type ShopPerkId = keyof typeof SHOP_PERK_EFFECTS;

export const SHOP_PERK_IDS = Object.keys(SHOP_PERK_EFFECTS) as ShopPerkId[];

/** Points per perk. A perk with no points may be missing. */
export type PerkPoints = Partial<Record<ShopPerkId, number>>;

export function isShopPerkId(value: unknown): value is ShopPerkId {
  return typeof value === 'string' && Object.hasOwn(SHOP_PERK_EFFECTS, value);
}

/** The perk's level, 0 (none yet) to SHOP_PERK_LEVELS.length, from its points. */
export function perkLevel(points: number): number {
  return SHOP_PERK_LEVELS.filter((needed) => points >= needed).length;
}

/**
 * Where the points sit inside the current level: `have` of the `need` points
 * that level takes on its own (levels at 1/3/6 take 1, 2 and 3). At the top
 * level it is the last level's span, full. The board draws one square per
 * point of this, so the squares always equal the wins still to go.
 */
export function levelProgress(points: number): { have: number; need: number } {
  const level = perkLevel(points);
  const top = level >= SHOP_PERK_LEVELS.length;
  const index = top ? level - 1 : level;
  const from = index === 0 ? 0 : SHOP_PERK_LEVELS[index - 1];
  const need = SHOP_PERK_LEVELS[index] - from;
  return { have: top ? need : points - from, need };
}

/** Points the next level needs, or null at the top level. */
export function nextLevelAt(points: number): number | null {
  return SHOP_PERK_LEVELS.find((needed) => points < needed) ?? null;
}

/** One effect per level of every perk, for getModifiers(). */
export function perkEffects(state: Readonly<GameState>): Modifier[] {
  return SHOP_PERK_IDS.flatMap((id) => {
    const effect: Modifier = SHOP_PERK_EFFECTS[id];
    return Array.from(
      { length: perkLevel(state.perkPoints[id] ?? 0) },
      () => effect,
    );
  });
}

/** The same state with no perks: for telling upgrades' bonuses apart (day report). */
export function withoutPerks(state: Readonly<GameState>): Readonly<GameState> {
  return { ...state, perkPoints: {} };
}
