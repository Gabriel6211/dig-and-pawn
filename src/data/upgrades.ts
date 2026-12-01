import type { Modifier, UpgradeBranch, UpgradeDef } from '../types/upgrades';

/** A spot on the upgrade tree's grid, in cells (see UpgradeDef.x/y). */
export interface TreeCell {
  x: number;
  y: number;
}

/**
 * The tree's centre (P1): the START hub, owned from the start. It isn't an
 * upgrade (nothing to buy or save); every node with no prerequisites hangs
 * off it, and the branches grow outwards from it.
 */
export const TREE_ROOT: TreeCell = { x: 4, y: 3 };

/**
 * A line of upgrades bought one level at a time (C9). Each level is its own
 * UpgradeDef that needs the level before it. On the tree (P1) a track is an
 * arm growing away from the hub, one cell per level.
 */
export interface UpgradeTrack {
  id: string;
  name: string;
  branch: UpgradeBranch;
  /** Where each level sits on the tree, level 1 first (one cell per cost). */
  cells: readonly TreeCell[];
  /** What ONE level does, shown on the tree. */
  perLevel: string;
  /** Each level's effects. */
  effects: readonly Modifier[];
  /** One cost per level, rising. */
  costs: readonly number[];
}

// Starting values for the C9 playtest; tune freely. On the tree, Detector
// grows up from the hub, Digging right, Gear down and Shop left.
export const UPGRADE_TRACKS: readonly UpgradeTrack[] = [
  {
    id: 'bag',
    name: 'Bigger Bag',
    branch: 'gear',
    cells: [
      { x: 4, y: 4 },
      { x: 4, y: 5 },
      { x: 4, y: 6 },
    ],
    perLevel: '+2 bag slots',
    effects: [{ stat: 'bagSlots', add: 2 }],
    costs: [40, 120, 300],
  },
  {
    id: 'battery',
    name: 'Fresh Batteries',
    branch: 'detector',
    cells: [
      { x: 3, y: 2 },
      { x: 3, y: 1 },
      { x: 3, y: 0 },
    ],
    perLevel: '+15 s per run',
    effects: [{ stat: 'runSeconds', add: 15 }],
    costs: [50, 150, 350],
  },
  {
    id: 'coil',
    name: 'Deeper Coil',
    branch: 'detector',
    cells: [
      { x: 5, y: 2 },
      { x: 5, y: 1 },
      { x: 5, y: 0 },
    ],
    perLevel: '+10 cm detector depth',
    effects: [{ stat: 'detectorDepthCm', add: 10 }],
    costs: [60, 180, 400],
  },
  {
    id: 'shovel',
    name: 'Better Shovel',
    branch: 'digging',
    cells: [
      { x: 6, y: 3 },
      { x: 7, y: 3 },
      { x: 8, y: 3 },
    ],
    perLevel: 'Dig zones 15% wider',
    effects: [{ stat: 'shovelAccuracy', add: 0.15 }],
    costs: [40, 120, 300],
  },
  {
    id: 'shelf',
    name: 'Extra Shelf',
    branch: 'shop',
    cells: [
      { x: 2, y: 3 },
      { x: 1, y: 3 },
      { x: 0, y: 3 },
    ],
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
    icon: `upgrade-${track.id}`, // every level of a track shares its icon
    x: track.cells[i].x,
    y: track.cells[i].y,
  }));
}

/** Every upgrade in the game. */
export const UPGRADES: readonly UpgradeDef[] =
  UPGRADE_TRACKS.flatMap(trackLevels);

/** Each branch's name on the tree. */
export const BRANCH_NAMES: Record<UpgradeBranch, string> = {
  detector: 'DETECTOR',
  digging: 'DIGGING',
  gear: 'GEAR',
  shop: 'SHOP',
  knowledge: 'KNOWLEDGE',
};

/** A branch's name, placed on the tree at the end of its arm. */
export const TREE_LABELS: readonly (TreeCell & {
  branch: UpgradeBranch;
  /** Shown dimmed, e.g. a branch with no upgrades yet. */
  soon?: boolean;
})[] = [
  { branch: 'detector', x: 4, y: 0 },
  { branch: 'digging', x: 7, y: 2 },
  { branch: 'gear', x: 5, y: 6 },
  { branch: 'shop', x: 1, y: 2 },
  { branch: 'knowledge', x: 1, y: 5, soon: true },
];
