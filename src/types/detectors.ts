/**
 * One metal detector model (P2): a bundle of stats. The player owns some,
 * equips one in the shop, and the run uses its numbers. Upgrades (Deeper
 * Coil, Fresh Batteries) add on top of whichever model is equipped.
 */
export interface DetectorDef {
  id: string;
  name: string;
  /** One short line for the Detectors screen. */
  description: string;
  /** Price in dollars. 0 = the detector you start with. */
  cost: number;
  /** Signal range around the player, in game pixels. */
  radiusPx: number;
  /** Deepest target it can sense, in cm. */
  maxDepthCm: number;
  /** Battery: how long a run lasts with it, in seconds. */
  runSeconds: number;
  /** Junk gives no signal at all. */
  discrimination: boolean;
  /** The HUD guesses the target's metal before you dig. */
  targetId: boolean;
}
