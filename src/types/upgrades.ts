/** The upgrade tree's branches, in the order the tree shows them. */
export const UPGRADE_BRANCHES = [
  'detector',
  'digging',
  'gear',
  'shop',
  'knowledge',
] as const;
export type UpgradeBranch = (typeof UPGRADE_BRANCHES)[number];

/**
 * Every number an upgrade, set or daily event can change. A fixed list, so a typo in the data is a type
 * error instead of an upgrade that silently does nothing. Add a name here when a new
 * system needs one.
 */
export type ModifierStat =
  | 'bagSlots'
  | 'runSeconds'
  | 'detectorDepthCm'
  | 'detectorRadius'
  | 'shovelAccuracy'
  | 'displaySlots'
  | 'customersPerDay'
  | 'collectorWeight'
  | 'priceTolerance'
  | 'cleaning'
  | 'touristWeight'
  | 'groundHardness'
  | 'tidalTargets'
  | 'rareFinds'
  /** Tip chance multiplier (Friendly shop perk, E9). */
  | 'tipChance'
  /** Steps taken off every dig (Steady Spade, P13). */
  | 'digStepCut'
  /** How much a dig shows of the buried item's tier (Trained Eye, P13; DIG_TIER_REVEAL). */
  | 'tierReveal'
  // Price Guide (E11): 0-3 per rarity, see PRICE_GUIDE_STAT in data/upgrades.ts.
  | 'priceGuideCommon'
  | 'priceGuideUncommon'
  | 'priceGuideRare'
  | 'priceGuideEpic'
  | 'priceGuideLegendary'
  /** 1 once Call an Expert is bought: the shop's Appraise button appears. */
  | 'expertAppraisal';

/** One effect of an upgrade, set or daily event: add to a stat, or multiply it. */
export type Modifier =
  | { stat: ModifierStat; add: number }
  | { stat: ModifierStat; multiply: number };

/** One node in the upgrade tree. */
export interface UpgradeDef {
  id: string;
  branch: UpgradeBranch;
  name: string;
  description: string;
  cost: number;
  /** Ids of upgrades that must be bought first. */
  prerequisites: readonly string[];
  effects: readonly Modifier[];
  /**
   * Texture key of the node's 16x16 icon, e.g. 'upgrade-bag' (A11,
   * src/art/upgradeIcons.ts).
   */
  icon: string;
  /**
   * Where the node's centre sits on the tree (A11), in design pixels (the
   * 960x540 design) measured from START at (0, 0). Up is negative y. The
   * scene scales them with the UI.
   */
  x: number;
  y: number;
}
