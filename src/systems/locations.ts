/**
 * Unlocking locations (P4). Pure: no Phaser, so it's tested in
 * locations.test.ts. What a location drops is its data (src/data/locations.ts)
 * and loot.ts.
 */
import { detectorName } from '../i18n/content';
import { DETECTORS } from '../data/detectors';
import { LOCATIONS } from '../data/locations';
import type { LocationDef } from '../types/locations';
import type { GameState } from './state';

/** The location with this id, or undefined. */
export function locationById(
  id: string,
  locations: readonly LocationDef[] = LOCATIONS,
): LocationDef | undefined {
  return locations.find((location) => location.id === id);
}

/** True when the player can go detecting there. Free locations are always open. */
export function isLocationUnlocked(
  state: Readonly<GameState>,
  location: LocationDef,
): boolean {
  return (
    location.unlockCost === 0 || state.unlockedLocationIds.includes(location.id)
  );
}

/**
 * Why a location can't be unlocked yet, or null when it can. Checked in this
 * order, so the screen shows the first thing to fix:
 * - 'previous-tier': the tier before it is still locked (tiers open in order).
 * - 'needs-detector': its `requiresDetectorId` isn't owned.
 * - 'not-enough-money'.
 */
export type UnlockProblem =
  | 'unknown'
  | 'unlocked'
  | 'previous-tier'
  | 'needs-detector'
  | 'not-enough-money';

export function unlockProblem(
  state: Readonly<GameState>,
  locationId: string,
  locations: readonly LocationDef[] = LOCATIONS,
): UnlockProblem | null {
  const location = locationById(locationId, locations);
  if (!location) return 'unknown';
  if (isLocationUnlocked(state, location)) return 'unlocked';
  const previous = locations.filter((l) => l.tier === location.tier - 1);
  if (previous.some((l) => !isLocationUnlocked(state, l))) {
    return 'previous-tier';
  }
  const detector = location.requiresDetectorId;
  if (detector && !state.ownedDetectorIds.includes(detector)) {
    return 'needs-detector';
  }
  if (state.money < location.unlockCost) return 'not-enough-money';
  return null;
}

/**
 * Pays for a location and unlocks it. Changes `state` in place (call it
 * inside gameStore.update). Returns the problem instead when it can't.
 */
export function unlockLocation(
  state: GameState,
  locationId: string,
  locations: readonly LocationDef[] = LOCATIONS,
): UnlockProblem | null {
  const problem = unlockProblem(state, locationId, locations);
  if (problem) return problem;
  const location = locationById(locationId, locations)!;
  state.money -= location.unlockCost;
  state.unlockedLocationIds.push(location.id);
  return null;
}

/** The name of the detector a location needs, e.g. "Wide Sweep", or null. */
export function requiredDetectorName(location: LocationDef): string | null {
  const id = location.requiresDetectorId;
  if (!id) return null;
  const detector = DETECTORS.find((d) => d.id === id);
  return detector ? detectorName(detector) : id;
}

/** The highest-tier location the player has unlocked (the Beach at first). */
export function bestUnlockedLocation(
  state: Readonly<GameState>,
  locations: readonly LocationDef[] = LOCATIONS,
): LocationDef {
  const open = locations.filter((l) => isLocationUnlocked(state, l));
  return open.reduce((best, l) => (l.tier > best.tier ? l : best), open[0]);
}

/** What the map's main button does for a location (P5). */
export type LocationAction =
  | 'go'
  | 'unlock'
  /** Its detector isn't owned: go and buy one. */
  | 'buy-detector'
  /** Nothing to press yet: too little money, or an earlier tier is locked. */
  | 'blocked';

/**
 * A missing detector comes before everything else, even a locked earlier
 * tier: buying it is something the player can do right now.
 */
export function locationAction(
  state: Readonly<GameState>,
  location: LocationDef,
): LocationAction {
  if (isLocationUnlocked(state, location)) return 'go';
  const detector = location.requiresDetectorId;
  if (detector && !state.ownedDetectorIds.includes(detector)) {
    return 'buy-detector';
  }
  return unlockProblem(state, location.id) === null ? 'unlock' : 'blocked';
}
