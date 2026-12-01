import type { Modifier, UpgradeBranch, UpgradeDef } from '../types/upgrades';

/**
 * A line of upgrades bought one level at a time (C9). Each level is its own
 * UpgradeDef that needs the level before it, so the P1 tree can use them as they are.
 */
export interface UpgradeTrack {
  id: string;
  name: string;
  branch: UpgradeBranch;
  /** What ONE level does, shown in the upgrade list. */
  perLevel: string;
  /** Each level's effects. */
  effects: readonly Modifier[];
  /** One cost per level, rising. */
  costs: readonly number[];
}

// Starting values for the C9 playtest; tune freely.
export const UPGRADE_TRACKS: readonly UpgradeTrack[] = [
  {
    id: 'bag',
    name: 'Bigger Bag',
    branch: 'gear',
    perLevel: '+2 bag slots',
    effects: [{ stat: 'bagSlots', add: 2 }],
    costs: [40, 120, 300],
  },
  {
    id: 'battery',
    name: 'Fresh Batteries',
    branch: 'detector',
    perLevel: '+15 s per run',
    effects: [{ stat: 'runSeconds', add: 15 }],
    costs: [50, 150, 350],
  },
  {
    id: 'coil',
    name: 'Deeper Coil',
    branch: 'detector',
    perLevel: '+10 cm detector depth',
    effects: [{ stat: 'detectorDepthCm', add: 10 }],
    costs: [60, 180, 400],
  },
  {
    id: 'shovel',
    name: 'Better Shovel',
    branch: 'digging',
    perLevel: 'Dig zones 15% wider',
    effects: [{ stat: 'shovelAccuracy', add: 0.15 }],
    costs: [40, 120, 300],
  },
  {
    id: 'shelf',
    name: 'Extra Shelf',
    branch: 'shop',
    perLevel: '+1 shelf in the shop',
    effects: [{ stat: 'displaySlots', add: 1 }],
    costs: [80, 200, 450],
  },
];

/** The id of a track's level (1-based), e.g. levelId('bag', 2) = 'bag-2'. */
export function levelId(trackId: string, level: number): string {
  return `${trackId}-${level}`;
}

/** Turns each track into one UpgradeDef per level. */
function trackLevels(track: UpgradeTrack): UpgradeDef[] {
  return track.costs.map((cost, i) => ({
    id: levelId(track.id, i + 1),
    branch: track.branch,
    name: `${track.name} ${i + 1}`,
    description: `${track.perLevel}.`,
    cost,
    prerequisites: i === 0 ? [] : [levelId(track.id, i)],
    effects: track.effects,
  }));
}

/** Every upgrade in the game. */
export const UPGRADES: readonly UpgradeDef[] =
  UPGRADE_TRACKS.flatMap(trackLevels);
