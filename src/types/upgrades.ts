/** The upgrade tree's branches. */
export type UpgradeBranch =
  'detector' | 'digging' | 'gear' | 'shop' | 'knowledge';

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
}
