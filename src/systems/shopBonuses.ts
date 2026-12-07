/**
 * Every bonus the player has now, for the Bonuses page of the shop's notice
 * board (E9): one row per stat, its total and where it comes from. Pure, so
 * it's tested in shopBonuses.test.ts.
 */
import { formatTimes, t } from '../i18n';
import type { ModifierStat } from '../types/upgrades';
import type { GameState } from './state';
import {
  applyEffects,
  type BonusSource,
  bonusSources,
  NO_MODIFIERS,
  type Modifiers,
} from './upgrades';

/** The page's two columns. */
export type BonusGroup = 'shop' | 'dig';

/** The shop's stats; the rest are the run's and the dig's. */
const SHOP_STATS: ReadonlySet<ModifierStat> = new Set<ModifierStat>([
  'customersPerDay',
  'priceTolerance',
  'tipChance',
  'collectorWeight',
  'touristWeight',
  'displaySlots',
  'cleaning',
  'appraisal',
]);

/** The rows' order: the shop's bonuses, then the run's and the dig's. */
const STAT_ORDER: readonly ModifierStat[] = [
  'customersPerDay',
  'priceTolerance',
  'tipChance',
  'collectorWeight',
  'touristWeight',
  'displaySlots',
  'cleaning',
  'appraisal',
  'bagSlots',
  'runSeconds',
  'detectorDepthCm',
  'detectorRadius',
  'shovelAccuracy',
  'rareFinds',
  'groundHardness',
  'tidalTargets',
];

const SOURCE_ORDER: readonly BonusSource[] = [
  'upgrades',
  'sets',
  'perks',
  'event',
];

/** `{ add }` stats shown as a percentage (they're fractions). */
const PERCENT_ADD: ReadonlySet<ModifierStat> = new Set<ModifierStat>([
  'priceTolerance',
  'shovelAccuracy',
]);
const UNIT: Partial<Record<ModifierStat, string>> = {
  runSeconds: ' s',
  detectorDepthCm: ' cm',
};

export interface BonusRow {
  stat: ModifierStat;
  group: BonusGroup;
  /** e.g. "Customers a day". */
  label: string;
  /** What it does, e.g. "More customers come in each day". */
  what: string;
  /** e.g. "+6". */
  total: string;
  /** e.g. "upgrades +2, perks +4". */
  sources: string;
}

/** A stat's change from its neutral value, e.g. "+15 s", "+5%", "x2.3", "-15%". */
export function bonusValue(
  stat: ModifierStat,
  modifiers: Readonly<Modifiers>,
): string {
  const value = modifiers[stat];
  const signed = (n: number, unit = '') =>
    `${n < 0 ? '-' : '+'}${Math.abs(n)}${unit}`;
  // Multiplied stats start at 1: "x2.3" as a multiplier, or a cut in
  // percent ("-15%"), which reads better than "x0.85".
  if (NO_MODIFIERS[stat] === 1) {
    return value >= 1
      ? `x${formatTimes(value)}`
      : signed(Math.round((value - 1) * 100), '%');
  }
  if (PERCENT_ADD.has(stat)) return signed(Math.round(value * 100), '%');
  return signed(Math.round(value * 100) / 100, UNIT[stat] ?? '');
}

function changes(modifiers: Readonly<Modifiers>, stat: ModifierStat): boolean {
  return Math.abs(modifiers[stat] - NO_MODIFIERS[stat]) > 1e-9;
}

/**
 * Where a stat's bonus comes from: "upgrades +2, perks +4", or just
 * "upgrades" when there's one source (the total already says how much).
 */
function sourcesText(
  stat: ModifierStat,
  bySource: readonly (readonly [BonusSource, Modifiers])[],
): string {
  const parts = bySource.filter(([, modifiers]) => changes(modifiers, stat));
  if (parts.length === 1) return t(`bonus.from.${parts[0][0]}`);
  return parts
    .map(
      ([source, modifiers]) =>
        `${t(`bonus.from.${source}`)} ${bonusValue(stat, modifiers)}`,
    )
    .join(', ');
}

/** The rows for every stat a bonus changes now, in STAT_ORDER. */
export function activeBonuses(state: Readonly<GameState>): BonusRow[] {
  const sources = bonusSources(state);
  const total: Modifiers = { ...NO_MODIFIERS };
  const bySource = SOURCE_ORDER.map((source) => {
    const modifiers: Modifiers = { ...NO_MODIFIERS };
    applyEffects(modifiers, sources[source]);
    applyEffects(total, sources[source]);
    return [source, modifiers] as const;
  });
  return STAT_ORDER.filter((stat) => changes(total, stat)).map((stat) => ({
    stat,
    group: SHOP_STATS.has(stat) ? 'shop' : 'dig',
    label: t(`bonus.${stat}`),
    what: t(`bonus.what.${stat}`),
    total: bonusValue(stat, total),
    sources: sourcesText(stat, bySource),
  }));
}
