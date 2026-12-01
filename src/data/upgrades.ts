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
export const TREE_ROOT: TreeCell = { x: 20, y: 10 };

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
  /** What level 1 does, when it differs from the others (e.g. unlocks something). */
  firstLevel?: string;
  /** Each level's effects. */
  effects: readonly Modifier[];
  /** One cost per level, rising. */
  costs: readonly number[];
}

// Starting values for the C9 playtest; tune freely. On the tree (A11) six
// arms fan out from the hub at even angles, like a star: Batteries up-left,
// Coil up-right, Digging right, Appraisal down-right, Gear down-left and
// Shop left. Cells are 32 px on screen; nodes are about 4 cells apart, so
// the tree is bigger than the screen and you drag to see the ends.
export const UPGRADE_TRACKS: readonly UpgradeTrack[] = [
  {
    id: 'bag',
    name: 'Bigger Bag',
    branch: 'gear',
    cells: [
      { x: 17, y: 13 },
      { x: 14, y: 15 },
      { x: 11, y: 17 },
    ],
    perLevel: '+2 bag slots',
    effects: [{ stat: 'bagSlots', add: 2 }],
    costs: [40, 160, 460],
  },
  {
    id: 'battery',
    name: 'Fresh Batteries',
    branch: 'detector',
    cells: [
      { x: 17, y: 7 },
      { x: 14, y: 5 },
      { x: 11, y: 3 },
    ],
    perLevel: '+15 s per run',
    effects: [{ stat: 'runSeconds', add: 15 }],
    costs: [50, 200, 520],
  },
  {
    id: 'coil',
    name: 'Deeper Coil',
    branch: 'detector',
    cells: [
      { x: 23, y: 7 },
      { x: 26, y: 5 },
      { x: 29, y: 3 },
    ],
    perLevel: '+10 cm detector depth',
    effects: [{ stat: 'detectorDepthCm', add: 10 }],
    costs: [60, 230, 560],
  },
  {
    id: 'shovel',
    name: 'Better Shovel',
    branch: 'digging',
    cells: [
      { x: 24, y: 10 },
      { x: 28, y: 10 },
      { x: 32, y: 10 },
    ],
    perLevel: 'Dig zones 15% wider',
    effects: [{ stat: 'shovelAccuracy', add: 0.15 }],
    costs: [40, 160, 460],
  },
  {
    id: 'shelf',
    name: 'Extra Shelf',
    branch: 'shop',
    cells: [
      { x: 16, y: 10 },
      { x: 12, y: 10 },
      { x: 8, y: 10 },
    ],
    perLevel: '+1 shelf in the shop',
    effects: [{ stat: 'displaySlots', add: 1 }],
    costs: [80, 260, 660],
  },
  {
    id: 'appraisal',
    name: 'Appraisal',
    branch: 'knowledge',
    cells: [
      { x: 23, y: 13 },
      { x: 26, y: 15 },
      { x: 29, y: 17 },
    ],
    firstLevel: 'See value ranges for rare and better items',
    perLevel: 'Value ranges 30% narrower',
    effects: [{ stat: 'appraisal', add: 1 }],
    costs: [60, 210, 540],
  },
];

/** The id of a track's level (1-based), e.g. levelId('bag', 2) = 'bag-2'. */
export function levelId(trackId: string, level: number): string {
  return `${trackId}-${level}`;
}

/**
 * Which track an upgrade belongs to and which level of it it is, e.g.
 * 'bag-2' is level 2 of Bigger Bag. Undefined for an unknown id.
 */
export function upgradeLevel(
  id: string,
): { track: UpgradeTrack; level: number } | undefined {
  for (const track of UPGRADE_TRACKS) {
    for (let level = 1; level <= track.costs.length; level++) {
      if (levelId(track.id, level) === id) return { track, level };
    }
  }
  return undefined;
}

/** Turns each track into one UpgradeDef per level. */
function trackLevels(track: UpgradeTrack): UpgradeDef[] {
  return track.costs.map((cost, i) => ({
    id: levelId(track.id, i + 1),
    branch: track.branch,
    name: `${track.name} ${i + 1}`,
    description: `${(i === 0 && track.firstLevel) || track.perLevel}.`,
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

/**
 * A branch's name on a wooden sign, just past the end of its arm (Detector's
 * two arms share one, between them above the hub).
 */
export const TREE_LABELS: readonly (TreeCell & {
  branch: UpgradeBranch;
  /** Shown dimmed, e.g. a branch with no upgrades yet. */
  soon?: boolean;
})[] = [
  { branch: 'detector', x: 20, y: 4 },
  { branch: 'digging', x: 36, y: 10 },
  { branch: 'gear', x: 8, y: 19 },
  { branch: 'shop', x: 4, y: 10 },
  { branch: 'knowledge', x: 32, y: 19 },
];
