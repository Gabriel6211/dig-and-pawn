import type { Rarity } from '../types/items';
import type {
  Modifier,
  ModifierStat,
  UpgradeBranch,
  UpgradeDef,
} from '../types/upgrades';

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
  /** Where each level sits on the tree, level 1 first (one point per cost; one for a stacked track). */
  points: readonly TreeCell[];
  /** The stat it changes, shown in the popup ("Bag slots: 6 -> 8"). */
  statName: string;
  /** What ONE level does, shown on the tree. */
  perLevel: string;
  /** What level 1 does, when it differs from the others (e.g. unlocks something). */
  firstLevel?: string;
  /** What each level does, when every level differs (Price Guide). Wins over perLevel. */
  levels?: readonly string[];
  /**
   * One tag for every level (E11, owner's choice): the tag shows the next
   * level to buy and a pip per level, so `points` has a single spot.
   */
  stacked?: boolean;
  /** The icon's texture key, when it isn't `upgrade-<id>`. */
  icon?: string;
  /** Price Guide (E11): the rarity it teaches. Its tag's band is that rarity's colour. */
  rarity?: Rarity;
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

/** Each rarity's Price Guide stat, 0-3 (E11). */
export const PRICE_GUIDE_STAT: Record<Rarity, ModifierStat> = {
  common: 'priceGuideCommon',
  uncommon: 'priceGuideUncommon',
  rare: 'priceGuideRare',
  epic: 'priceGuideEpic',
  legendary: 'priceGuideLegendary',
};

// Starting values for the C9 playtest; tune freely. On the tree (A11, the
// owner's design) six arms fan out from START like a star: Batteries
// up-left, Coil up-right, Digging left, Shop right, Gear down-left and
// the Price Guide (E11) in a row under START. Positions are 960x540 design px from START; all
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
  // Dig perks (P13) branch off Better Shovel 1, mirroring the shop's off
  // Extra Shelf 1: Steady Spade above the Digging arm, Trained Eye below it.
  {
    id: 'spade',
    name: 'Steady Spade',
    branch: 'digging',
    after: 'shovel-1',
    points: [
      { x: -204, y: -64 },
      { x: -294, y: -106 },
      { x: -390, y: -148 },
    ],
    statName: 'Dig steps',
    perLevel: 'Every dig takes 1 step less',
    effects: [{ stat: 'digStepCut', add: 1 }],
    // At the top of the tree's prices on purpose: bought mid-game, faster
    // digs squash the later tiers' pacing (npm run sim, P13).
    costs: [2400, 2600, 2800],
  },
  {
    // Digs hide the find's tier (P13); this is the only way to see it before
    // the find comes out. One level per tier, commonest first: see tierCue.
    id: 'eye',
    name: 'Trained Eye',
    branch: 'digging',
    after: 'shovel-1',
    // Between the Digging arm and Bigger Bag, then a column at the left edge.
    points: [
      { x: -204, y: 64 },
      { x: -300, y: 96 },
      { x: -396, y: 70 },
      { x: -396, y: 136 },
      { x: -396, y: 200 },
    ],
    statName: 'Tiers known',
    firstLevel: 'Digs name common finds; other tiers show ???',
    perLevel: 'Digs name one more tier, next rarer',
    effects: [{ stat: 'tierReveal', add: 1 }],
    costs: [250, 500, 800, 1200, 2400],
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
  // Price Guide (E11, the owner's design) replaces Appraisal: no rarity
  // shows its value for free. One stacked tag per rarity, in a row under
  // START, each needing the rarity before it: level 1 shows an approximate
  // range, level 2 a close one, level 3 the exact value (see
  // PRICE_GUIDE_WIDTH in balance.ts and systems/appraisal.ts).
  ...priceGuideTracks(),
  // Call an Expert (owner's request): the paid expert appraisal used to be
  // free to use from day one; now it's a skill. It hangs under Price Guide:
  // Rare 1, right of the Back button (x -100..100, y 183..227 in
  // UpgradesScene's BACK, which covered it at x 96). $1000
  // (owner's pick): a late, luxury skill. The pacing simulation skips it
  // (SIM_SKIPPED_UPGRADES).
  {
    id: 'expert',
    name: 'Call an Expert',
    branch: 'knowledge',
    after: 'guide-rare-1',
    points: [{ x: 140, y: 192 }],
    statName: 'Expert appraisal',
    perLevel: "Pay an expert in storage to learn an item's exact value",
    effects: [{ stat: 'expertAppraisal', add: 1 }],
    costs: [1000],
  },
];

function priceGuideTracks(): UpgradeTrack[] {
  const guides: {
    rarity: Rarity;
    name: string;
    at: TreeCell;
    costs: readonly number[];
  }[] = [
    {
      rarity: 'common',
      name: 'Common',
      at: { x: 0, y: 128 },
      costs: [50, 330, 1760],
    },
    {
      rarity: 'uncommon',
      name: 'Uncommon',
      at: { x: 70, y: 128 },
      costs: [60, 440, 2380],
    },
    {
      rarity: 'rare',
      name: 'Rare',
      at: { x: 140, y: 128 },
      costs: [80, 590, 3230],
    },
    {
      rarity: 'epic',
      name: 'Epic',
      at: { x: 210, y: 128 },
      costs: [110, 780, 4370],
    },
    {
      rarity: 'legendary',
      name: 'Legendary',
      at: { x: 280, y: 192 },
      costs: [150, 1040, 5930],
    },
  ];
  return guides.map((guide, i) => {
    const things = `${guide.name.toLowerCase()} items`;
    return {
      id: `guide-${guide.rarity}`,
      name: `Price Guide: ${guide.name}`,
      branch: 'knowledge',
      after: i > 0 ? `guide-${guides[i - 1].rarity}-1` : undefined,
      points: [guide.at],
      stacked: true,
      icon: 'upgrade-appraisal',
      rarity: guide.rarity,
      statName: `${guide.name} values`,
      perLevel: `${guide.name} values: rough, close, then exact`,
      levels: [
        `Rough value ranges for ${things}`,
        `Close value ranges for ${things}`,
        `Exact values for ${things}`,
      ],
      effects: [{ stat: PRICE_GUIDE_STAT[guide.rarity], add: 1 }],
      costs: guide.costs,
    };
  });
}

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
    description: `${track.levels?.[i] ?? ((i === 0 && track.firstLevel) || track.perLevel)}.`,
    cost,
    prerequisites:
      i > 0 ? [levelId(track.id, i)] : track.after ? [track.after] : [],
    effects: track.effects,
    icon: track.icon ?? `upgrade-${track.id}`, // every level of a track shares its icon
    x: track.points[track.stacked ? 0 : i].x,
    y: track.points[track.stacked ? 0 : i].y,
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
  // Above the arm: Trained Eye (P13) fills the space below it.
  { branch: 'digging', x: -400, y: -42, anchor: 'centre' },
  { branch: 'shop', x: 414, y: 42, anchor: 'centre' },
  { branch: 'gear', x: -322, y: 192, anchor: 'right' },
  { branch: 'knowledge', x: 322, y: 192, anchor: 'left' },
];

/** Free spots for future branches, shown as dashed "?" nodes hanging off START. */
export const TREE_PLACEHOLDERS: readonly TreeCell[] = [{ x: 0, y: -110 }];
