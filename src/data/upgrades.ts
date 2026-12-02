import type { Modifier, UpgradeBranch, UpgradeDef } from '../types/upgrades';

/** A spot on the upgrade tree, in design px from START (see UpgradeDef.x/y). */
export interface TreeCell {
  x: number;
  y: number;
}

/**
 * The tree's centre (P1): the START hub, owned from the start. It isn't an
 * upgrade (nothing to buy or save); every node with no prerequisites hangs
 * off it, and the branches grow outwards from it.
 */
export const TREE_ROOT: TreeCell = { x: 0, y: 0 };

/**
 * A line of upgrades bought one level at a time (C9). Each level is its own
 * UpgradeDef that needs the level before it. On the tree a track is an arm
 * growing away from the hub, one node per level.
 */
export interface UpgradeTrack {
  id: string;
  name: string;
  branch: UpgradeBranch;
  /** Where each level sits on the tree, level 1 first (one point per cost). */
  points: readonly TreeCell[];
  /** The stat it changes, shown in the popup ("Bag slots: 6 -> 8"). */
  statName: string;
  /** What ONE level does, shown on the tree. */
  perLevel: string;
  /** What level 1 does, when it differs from the others (e.g. unlocks something). */
  firstLevel?: string;
  /** Each level's effects. */
  effects: readonly Modifier[];
  /** One cost per level, rising. */
  costs: readonly number[];
}

// Starting values for the C9 playtest; tune freely. On the tree (A11, the
// owner's design) six arms fan out from START like a star: Batteries
// up-left, Coil up-right, Digging left, Shop right, Gear down-left and
// Appraisal down-right. Positions are design px from START, spaced so
// arms and levels never crowd (A11 owner feedback).
export const UPGRADE_TRACKS: readonly UpgradeTrack[] = [
  {
    id: 'bag',
    name: 'Bigger Bag',
    branch: 'gear',
    points: [
      { x: -150, y: 130 },
      { x: -300, y: 260 },
      { x: -450, y: 390 },
    ],
    statName: 'Bag slots',
    perLevel: '+2 bag slots',
    effects: [{ stat: 'bagSlots', add: 2 }],
    costs: [40, 160, 460],
  },
  {
    id: 'battery',
    name: 'Fresh Batteries',
    branch: 'detector',
    points: [
      { x: -150, y: -130 },
      { x: -300, y: -260 },
      { x: -450, y: -390 },
    ],
    statName: 'Run length',
    perLevel: '+15 s per run',
    effects: [{ stat: 'runSeconds', add: 15 }],
    costs: [50, 200, 520],
  },
  {
    id: 'coil',
    name: 'Deeper Coil',
    branch: 'detector',
    points: [
      { x: 150, y: -130 },
      { x: 300, y: -260 },
      { x: 450, y: -390 },
    ],
    statName: 'Detect depth',
    perLevel: '+10 cm detector depth',
    effects: [{ stat: 'detectorDepthCm', add: 10 }],
    costs: [60, 230, 560],
  },
  {
    id: 'shovel',
    name: 'Better Shovel',
    branch: 'digging',
    points: [
      { x: -220, y: 0 },
      { x: -440, y: 0 },
      { x: -660, y: 0 },
    ],
    statName: 'Dig zone width',
    perLevel: 'Dig zones 15% wider',
    effects: [{ stat: 'shovelAccuracy', add: 0.15 }],
    costs: [40, 160, 460],
  },
  {
    id: 'shelf',
    name: 'Extra Shelf',
    branch: 'shop',
    points: [
      { x: 220, y: 0 },
      { x: 440, y: 0 },
      { x: 660, y: 0 },
    ],
    statName: 'Shop shelves',
    perLevel: '+1 shelf in the shop',
    effects: [{ stat: 'displaySlots', add: 1 }],
    costs: [80, 260, 660],
  },
  {
    id: 'appraisal',
    name: 'Appraisal',
    branch: 'knowledge',
    points: [
      { x: 150, y: 130 },
      { x: 300, y: 260 },
      { x: 450, y: 390 },
    ],
    statName: 'Value ranges',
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
    x: track.points[i].x,
    y: track.points[i].y,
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

/** Branch names at the outer end of each arm; `anchor` is the side of the text at (x, y). */
export const TREE_LABELS: readonly (TreeCell & {
  branch: UpgradeBranch;
  anchor: 'left' | 'right';
})[] = [
  { branch: 'detector', x: -496, y: -390, anchor: 'right' },
  { branch: 'detector', x: 496, y: -390, anchor: 'left' },
  { branch: 'digging', x: -706, y: 0, anchor: 'right' },
  { branch: 'shop', x: 706, y: 0, anchor: 'left' },
  { branch: 'gear', x: -496, y: 390, anchor: 'right' },
  { branch: 'knowledge', x: 496, y: 390, anchor: 'left' },
];

/** Free spots for future branches, shown as dashed "?" nodes hanging off START. */
export const TREE_PLACEHOLDERS: readonly TreeCell[] = [
  { x: 0, y: -150 },
  { x: 0, y: 150 },
];
