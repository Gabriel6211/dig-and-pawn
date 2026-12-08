import type { Modifier, UpgradeBranch, UpgradeDef } from '../types/upgrades';

/** Size of an upgrade's tag on the tree, in design px. */
export const TREE_TAG = { width: 52, height: 56 };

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

// Starting values for the C9 playtest; tune freely. On the tree (A11, the
// owner's design) six arms fan out from START like a star: Batteries
// up-left, Coil up-right, Digging left, Shop right, Gear down-left and
// Appraisal down-right. Positions are 960x540 design px from START; all
// of it fits on one sheet without tags touching (a test checks it).
export const UPGRADE_TRACKS: readonly UpgradeTrack[] = [
  {
    id: 'bag',
    name: 'Bigger Bag',
    branch: 'gear',
    points: [
      { x: -96, y: 64 },
      { x: -192, y: 128 },
      { x: -288, y: 192 },
    ],
    statName: 'Bag slots',
    perLevel: '+2 bag slots',
    effects: [{ stat: 'bagSlots', add: 2 }],
    costs: [40, 160, 1610],
  },
  {
    id: 'battery',
    name: 'Fresh Batteries',
    branch: 'detector',
    points: [
      { x: -96, y: -64 },
      { x: -192, y: -128 },
      { x: -288, y: -192 },
    ],
    statName: 'Run length',
    perLevel: '+15 s per run',
    effects: [{ stat: 'runSeconds', add: 15 }],
    costs: [50, 200, 1820],
  },
  {
    id: 'coil',
    name: 'Deeper Coil',
    branch: 'detector',
    points: [
      { x: 96, y: -64 },
      { x: 192, y: -128 },
      { x: 288, y: -192 },
    ],
    statName: 'Detect depth',
    perLevel: '+10 cm detector depth',
    effects: [{ stat: 'detectorDepthCm', add: 10 }],
    costs: [60, 230, 1960],
  },
  {
    id: 'shovel',
    name: 'Better Shovel',
    branch: 'digging',
    points: [
      { x: -136, y: 0 },
      { x: -270, y: 0 },
      { x: -400, y: 0 },
    ],
    statName: 'Dig zone width',
    perLevel: 'Dig zones 15% wider',
    effects: [{ stat: 'shovelAccuracy', add: 0.15 }],
    costs: [40, 160, 1610],
  },
  {
    id: 'shelf',
    name: 'Extra Shelf',
    branch: 'shop',
    points: [
      { x: 136, y: 0 },
      { x: 270, y: 0 },
      { x: 400, y: 0 },
    ],
    statName: 'Shop shelves',
    perLevel: '+1 shelf in the shop',
    effects: [{ stat: 'displaySlots', add: 1 }],
    costs: [80, 260, 2310],
  },
  // Shop upgrades (P3) branch off Extra Shelf: Lights in the gap above the
  // Shop arm, Velvet mirrored below, Cabinet and Cleaning off Extra Shelf 2.
  {
    id: 'lights',
    name: 'Bright Lights',
    branch: 'shop',
    after: 'shelf-1',
    points: [
      { x: 204, y: -64 },
      { x: 294, y: -106 },
      { x: 390, y: -148 },
    ],
    statName: 'Customers/day',
    perLevel: '+2 customers a day',
    effects: [{ stat: 'customersPerDay', add: 2 }],
    costs: [240, 560, 950],
  },
  {
    id: 'velvet',
    name: 'Velvet Displays',
    branch: 'shop',
    after: 'shelf-1',
    points: [
      { x: 204, y: 64 },
      { x: 294, y: 106 },
      { x: 390, y: 148 },
    ],
    statName: 'Price bonus',
    perLevel: 'Customers happy to pay 5% more',
    effects: [{ stat: 'priceTolerance', add: 0.05 }],
    costs: [280, 620, 1150],
  },
  {
    id: 'cabinet',
    name: 'Glass Cabinet',
    branch: 'shop',
    after: 'shelf-2',
    points: [{ x: 352, y: -62 }],
    statName: 'Collector share',
    perLevel: 'Twice as many collectors',
    effects: [{ stat: 'collectorWeight', multiply: 2 }],
    costs: [760],
  },
  {
    id: 'cleaning',
    name: 'Cleaning Station',
    branch: 'shop',
    after: 'shelf-2',
    points: [{ x: 352, y: 62 }],
    statName: 'Find condition',
    perLevel: 'New finds +15 condition (not broken ones)',
    effects: [{ stat: 'cleaning', add: 15 }],
    costs: [300],
  },
  {
    id: 'appraisal',
    name: 'Appraisal',
    branch: 'knowledge',
    points: [
      { x: 96, y: 64 },
      { x: 192, y: 128 },
      { x: 288, y: 192 },
    ],
    statName: 'Value ranges',
    firstLevel: 'See value ranges for rare and better items',
    perLevel: 'Value ranges 30% narrower',
    effects: [{ stat: 'appraisal', add: 1 }],
    costs: [60, 210, 1890],
  },
  // Clean Dig (P12, the owner's design): a dig with no misses adds run time.
  // The root sits on the free spot above START; two arms fork from it and
  // stack: Steady Hands adds seconds, Keen Eye lets rarer-than-common finds
  // below epic count too (never commons: see CLEAN_DIG_LOWEST_RARITY).
  {
    id: 'cleandig',
    name: 'Clean Dig',
    branch: 'digging',
    points: [{ x: 0, y: -110 }],
    statName: 'Clean dig bonus',
    perLevel: 'A dig with no misses on an epic or better find adds 3 s',
    effects: [{ stat: 'cleanDigSeconds', add: 3 }],
    costs: [450],
  },
  {
    id: 'cleantime',
    name: 'Steady Hands',
    branch: 'digging',
    after: 'cleandig-1',
    points: [
      { x: -64, y: -140 },
      { x: -134, y: -164 },
    ],
    statName: 'Clean dig bonus',
    perLevel: 'Clean digs add 2 s more',
    effects: [{ stat: 'cleanDigSeconds', add: 2 }],
    costs: [800, 2000],
  },
  {
    id: 'cleanreach',
    name: 'Keen Eye',
    branch: 'digging',
    after: 'cleandig-1',
    points: [
      { x: 64, y: -140 },
      { x: 134, y: -164 },
    ],
    statName: 'Counts from',
    firstLevel: 'Clean digs on rare finds count too',
    perLevel: 'Clean digs on uncommon finds count too',
    effects: [{ stat: 'cleanDigReach', add: 1 }],
    costs: [1000, 2400],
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
    prerequisites:
      i > 0 ? [levelId(track.id, i)] : track.after ? [track.after] : [],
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

/** Branch names at the outer end of each arm; `anchor` is the part of the text at (x, y). */
export const TREE_LABELS: readonly (TreeCell & {
  branch: UpgradeBranch;
  anchor: 'left' | 'centre' | 'right';
})[] = [
  { branch: 'detector', x: -322, y: -192, anchor: 'right' },
  { branch: 'detector', x: 322, y: -192, anchor: 'left' },
  { branch: 'digging', x: -400, y: 42, anchor: 'centre' },
  { branch: 'shop', x: 414, y: 42, anchor: 'centre' },
  { branch: 'gear', x: -322, y: 192, anchor: 'right' },
  { branch: 'knowledge', x: 322, y: 192, anchor: 'left' },
];

/**
 * Half the height of the tree's window (P12): the sheet minus the title strip
 * pinned at its top. Every tag fits in it with the tree centred (a test checks
 * it), so the whole tree shows when the screen opens; dragging slides the
 * tags under the title.
 */
export const TREE_HALF_HEIGHT = 220;

/** Free spots for future branches, shown as dashed "?" nodes hanging off START. */
export const TREE_PLACEHOLDERS: readonly TreeCell[] = [{ x: 0, y: 110 }];
