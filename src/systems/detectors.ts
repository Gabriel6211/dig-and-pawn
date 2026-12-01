/**
 * Owning, buying and equipping detector models (P2). Pure: no Phaser, so it's
 * tested in detectors.test.ts. What a detector senses during a run is in
 * detector.ts.
 */
import { DETECTORS, STARTING_DETECTOR_ID } from '../data/detectors';
import type { DetectorDef } from '../types/detectors';
import type { GameState } from './state';

/** The model the player has equipped (the starter if the save names an unknown one). */
export function equippedDetector(
  state: Readonly<GameState>,
  detectors: readonly DetectorDef[] = DETECTORS,
): DetectorDef {
  return (
    detectors.find((d) => d.id === state.equippedDetectorId) ??
    detectors.find((d) => d.id === STARTING_DETECTOR_ID) ??
    detectors[0]
  );
}

/** Why a detector can't be bought, or null when it can. */
export type DetectorBuyProblem = 'unknown' | 'owned' | 'not-enough-money';

export function detectorBuyProblem(
  state: Readonly<GameState>,
  detectorId: string,
  detectors: readonly DetectorDef[] = DETECTORS,
): DetectorBuyProblem | null {
  const detector = detectors.find((d) => d.id === detectorId);
  if (!detector) return 'unknown';
  if (state.ownedDetectorIds.includes(detectorId)) return 'owned';
  if (state.money < detector.cost) return 'not-enough-money';
  return null;
}

/**
 * Buys a detector and equips it straight away (you bought it to use it).
 * Changes `state` in place (call it inside gameStore.update). Returns the
 * problem instead when it can't.
 */
export function buyDetector(
  state: GameState,
  detectorId: string,
  detectors: readonly DetectorDef[] = DETECTORS,
): DetectorBuyProblem | null {
  const problem = detectorBuyProblem(state, detectorId, detectors);
  if (problem) return problem;
  const detector = detectors.find((d) => d.id === detectorId)!;
  state.money -= detector.cost;
  state.ownedDetectorIds.push(detectorId);
  state.equippedDetectorId = detectorId;
  return null;
}

/** Equips an owned detector. Returns false (and changes nothing) if it isn't owned. */
export function equipDetector(state: GameState, detectorId: string): boolean {
  if (!state.ownedDetectorIds.includes(detectorId)) return false;
  state.equippedDetectorId = detectorId;
  return true;
}

/**
 * Cleans the detector fields of a loaded save: drops unknown or repeated ids,
 * always owns the starter, and equips the starter if the equipped one isn't
 * owned. A detector removed from the game can't break a save.
 */
export function readDetectors(
  owned: readonly string[],
  equipped: string,
  detectors: readonly DetectorDef[] = DETECTORS,
): Pick<GameState, 'ownedDetectorIds' | 'equippedDetectorId'> {
  const known = new Set(detectors.map((d) => d.id));
  const ownedDetectorIds = [
    STARTING_DETECTOR_ID,
    ...owned.filter((id) => known.has(id) && id !== STARTING_DETECTOR_ID),
  ].filter((id, i, all) => all.indexOf(id) === i);
  return {
    ownedDetectorIds,
    equippedDetectorId: ownedDetectorIds.includes(equipped)
      ? equipped
      : STARTING_DETECTOR_ID,
  };
}
