/**
 * The long-term objective (P9): the lost hoard. Pure rules, no Phaser, tested
 * in objective.test.ts. Milestones live in src/data/objective.ts.
 *
 * Whether a milestone is met is worked out from the save each time (sets,
 * runs, detectors), so an older save gets credit for everything it can
 * already prove. Only two things are stored (GameState.objective): which
 * milestones were celebrated, and whether the hoard was dug up.
 */
import { COLLECTION_SETS } from '../data/collections';
import { HOARD_MILESTONES } from '../data/objective';
import type { MilestoneDef } from '../types/objective';
import type { Modifier } from '../types/upgrades';
import { completedSets } from './collection';
import type { GameState } from './state';

type Milestones = readonly MilestoneDef[];

/** Whether one milestone's goal is met now, on its own. */
export function isMilestoneMet(
  state: Readonly<GameState>,
  milestone: MilestoneDef,
): boolean {
  const { goal } = milestone;
  switch (goal.kind) {
    case 'start':
      return true;
    case 'set':
      return completedSets(state, COLLECTION_SETS).some(
        (set) => set.locationId === goal.locationId,
      );
    case 'detector':
      return state.ownedDetectorIds.includes(goal.detectorId);
    case 'hoard':
      return state.objective.hoardFound;
  }
}

/** Every milestone met now, in data order. */
export function metMilestones(
  state: Readonly<GameState>,
  milestones: Milestones = HOARD_MILESTONES,
): MilestoneDef[] {
  return milestones.filter((m) => isMilestoneMet(state, m));
}

/**
 * The step the game points the player at: the first milestone not met yet,
 * in data order. null once the hoard is found. Steps can be met out of order
 * (a Ruins set before a Beach one); this is just the earliest still open.
 */
export function nextMilestone(
  state: Readonly<GameState>,
  milestones: Milestones = HOARD_MILESTONES,
): MilestoneDef | null {
  return milestones.find((m) => !isMilestoneMet(state, m)) ?? null;
}

/** Map pieces found and how many there are, for "Map 2/4". */
export function mapPieces(
  state: Readonly<GameState>,
  milestones: Milestones = HOARD_MILESTONES,
): { found: number; total: number } {
  const pieces = milestones.filter((m) => m.mapPiece);
  return {
    found: pieces.filter((m) => isMilestoneMet(state, m)).length,
    total: pieces.length,
  };
}

/**
 * The final dig is open: every milestone except the hoard is met and the
 * hoard isn't found yet.
 */
export function canDigHoard(
  state: Readonly<GameState>,
  milestones: Milestones = HOARD_MILESTONES,
): boolean {
  return (
    !state.objective.hoardFound &&
    milestones
      .filter((m) => m.goal.kind !== 'hoard')
      .every((m) => isMilestoneMet(state, m))
  );
}

/** The objective is finished: the hoard was dug up. Play goes on after it. */
export function isObjectiveComplete(state: Readonly<GameState>): boolean {
  return state.objective.hoardFound;
}

/** Marks the hoard as found (the final dig, P9 part 2). */
export function findHoard(state: GameState): void {
  state.objective.hoardFound = true;
}

/** Milestones met but not celebrated yet: each gets a reward moment. */
export function uncelebratedMilestones(
  state: Readonly<GameState>,
  milestones: Milestones = HOARD_MILESTONES,
): MilestoneDef[] {
  return metMilestones(state, milestones).filter(
    (m) => !state.objective.celebrated.includes(m.id),
  );
}

/** Remembers that a milestone's reward moment was shown. */
export function markCelebrated(state: GameState, milestoneId: string): void {
  if (!state.objective.celebrated.includes(milestoneId)) {
    state.objective.celebrated.push(milestoneId);
  }
}

/** The effects of met milestones (the hoard's bonus), for getModifiers(). */
export function objectiveEffects(state: Readonly<GameState>): Modifier[] {
  return metMilestones(state).flatMap((m) => m.effects ?? []);
}

/** The hoard's bonus to what customers will pay, in percent, for the map. */
export function hoardBonusPercent(
  milestones: Milestones = HOARD_MILESTONES,
): number {
  const effects = milestones.flatMap((m) =>
    m.goal.kind === 'hoard' ? (m.effects ?? []) : [],
  );
  const add = effects.reduce(
    (sum, e) => sum + ('add' in e && e.stat === 'priceTolerance' ? e.add : 0),
    0,
  );
  return Math.round(add * 100);
}

/** For each map piece, in order (the wall map's four pieces): found yet? */
export function foundPieces(
  state: Readonly<GameState>,
  milestones: Milestones = HOARD_MILESTONES,
): boolean[] {
  return milestones
    .filter((m) => m.mapPiece)
    .map((m) => isMilestoneMet(state, m));
}

/** Which map piece a milestone is (0-3), or -1 if it isn't one. */
export function pieceIndex(
  milestoneId: string,
  milestones: Milestones = HOARD_MILESTONES,
): number {
  return milestones
    .filter((m) => m.mapPiece)
    .findIndex((m) => m.id === milestoneId);
}
