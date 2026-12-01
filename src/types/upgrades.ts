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
  | 'collectorWeight'
  | 'priceTolerance'
  | 'cleaning'
  | 'sellPriceMultiplier'
  | 'appraisal';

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
   * Texture key of the node's 24x24 icon, e.g. 'upgrade-bag' (see docs/ART.md).
   * Until the art exists (A7) the tree draws a placeholder with the name's
   * initials, so an icon appears as soon as a file with this name is loaded.
   */
  icon: string;
  /**
   * Where the node's centre sits on the tree (P1), in 16 px cells, not pixels:
   * x counts from the left, y from the top. The scene turns cells into
   * pixels, so node sizes can change without touching the data.
   */
  x: number;
  y: number;
}
