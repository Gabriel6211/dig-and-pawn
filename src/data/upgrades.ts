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
export const TREE_ROOT: TreeCell = { x: 15, y: 6 };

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
  /**
   * The upgrade level 1 needs (P3), e.g. 'shelf-1'. Without it, level 1
   * hangs off the tree's hub.
   */
  after?: string;
  /** Each level's effects. */
  effects: readonly Modifier[];
  /** One cost per level, rising. */
  costs: readonly number[];
}

// Starting values for the C9 playtest; tune freely. On the tree, Detector
// fans out from the hub: Batteries up-left, Coil up-right, Digging right,
// Shop left (with its P3 side arms) and Gear down-left. Cells are 32 px on screen, so arms can
// run at any angle; nodes need about 3 cells between them.
export const UPGRADE_TRACKS: readonly UpgradeTrack[] = [
  {
    id: 'bag',
    name: 'Bigger Bag',
    branch: 'gear',
    cells: [
      { x: 14, y: 9 },
      { x: 13, y: 12 },
      { x: 10, y: 15 },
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
      { x: 12, y: 4 },
      { x: 9, y: 2 },
      { x: 6, y: 0 },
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
      { x: 18, y: 4 },
      { x: 21, y: 2 },
      { x: 24, y: 0 },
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
      { x: 19, y: 7 },
      { x: 23, y: 8 },
      { x: 27, y: 9 },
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
      { x: 11, y: 7 },
      { x: 7, y: 8 },
      { x: 3, y: 9 },
    ],
    perLevel: '+1 shelf in the shop',
    effects: [{ stat: 'displaySlots', add: 1 }],
    costs: [80, 260, 660],
  },
  // Shop upgrades (P3) branch off Extra Shelf, filling the left of the tree.
  {
    id: 'lights',
    name: 'Bright Lights',
    branch: 'shop',
    after: 'shelf-1',
    cells: [
      { x: 8, y: 5 },
      { x: 5, y: 4 },
      { x: 2, y: 3 },
    ],
    perLevel: '+2 customers a day',
    effects: [{ stat: 'customersPerDay', add: 2 }],
    costs: [240, 560, 950],
  },
  {
    id: 'velvet',
    name: 'Velvet Displays',
    branch: 'shop',
    after: 'shelf-1',
    cells: [
      { x: 7, y: 11 },
      { x: 4, y: 12 },
      { x: 1, y: 13 },
    ],
    perLevel: 'Customers happy to pay 5% more',
    effects: [{ stat: 'priceTolerance', add: 0.05 }],
    costs: [280, 620, 1150],
  },
  {
    id: 'cabinet',
    name: 'Glass Cabinet',
    branch: 'shop',
    after: 'shelf-2',
    cells: [{ x: 0, y: 6 }],
    perLevel: 'Twice as many collectors',
    effects: [{ stat: 'collectorWeight', multiply: 2 }],
    costs: [760],
  },
  {
    id: 'cleaning',
    name: 'Cleaning Station',
    branch: 'shop',
    after: 'shelf-1',
    cells: [{ x: 10, y: 11 }],
    perLevel: 'New finds +15 condition (not broken ones)',
    effects: [{ stat: 'cleaning', add: 15 }],
    costs: [300],
  },
  {
    id: 'appraisal',
    name: 'Appraisal',
    branch: 'knowledge',
    cells: [
      { x: 18, y: 10 },
      { x: 21, y: 11 },
      { x: 24, y: 12 },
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

/** Turns each track into one UpgradeDef per level. */
function trackLevels(track: UpgradeTrack): UpgradeDef[] {
  return track.costs.map((cost, i) => ({
    id: levelId(track.id, i + 1),
    branch: track.branch,
    name: `${track.name} ${i + 1}`,
    description: `${(i === 0 && track.firstLevel) || track.perLevel}.`,
    cost,
    prerequisites:
      i > 0 ? [levelId(track.id, i)] : track.after ? [track.after] : [],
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
  { branch: 'detector', x: 15, y: 1 },
  { branch: 'digging', x: 25, y: 6 },
  { branch: 'gear', x: 7, y: 15 },
  { branch: 'shop', x: 0, y: 9 },
  { branch: 'knowledge', x: 27, y: 12 },
];
