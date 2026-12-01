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
 * Every number an upgrade can change. A fixed list, so a typo in the data is a type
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
  | 'sellPriceMultiplier';

/** One effect of an upgrade: add to a stat, or multiply it. */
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
   * Where the node sits on the tree (P1), in tree cells, not pixels: x is the
   * column (0 = leftmost), y the row (0 = top). The scene turns cells into
   * pixels, so node sizes can change without touching the data.
   */
  x: number;
  y: number;
}
