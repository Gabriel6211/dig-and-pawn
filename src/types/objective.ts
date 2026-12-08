import type { Modifier } from './upgrades';

/**
 * What a milestone of the long-term objective (P9) asks for. Every goal is
 * something the player earns by playing, never a random drop, so bad luck
 * can't block it for ever.
 */
export type MilestoneGoal =
  /** Given at the start: Grandpa's letter and the torn corner. */
  | { kind: 'start' }
  /** Complete any one collection set of this location (P6). */
  | { kind: 'set'; locationId: string }
  /** Own this detector (DetectorDef id). */
  | { kind: 'detector'; detectorId: string }
  /** Dig up the hoard: the final dig, once every other milestone is met. */
  | { kind: 'hoard' };

/** One step towards the lost hoard, in the order the game shows them. */
export interface MilestoneDef {
  id: string;
  /** Short name, e.g. "Beach piece". */
  name: string;
  /** What to do to reach it, shown while it's the next step. */
  todo: string;
  /** Grandpa's note that comes with it: the map's story (lore). */
  story: string;
  /** Counts as a piece of the map (the map strip shows pieces 2/4). */
  mapPiece?: boolean;
  goal: MilestoneGoal;
  /** Granted for good once it's reached (the hoard's bonus). */
  effects?: readonly Modifier[];
}
