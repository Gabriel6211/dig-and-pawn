import { t } from '../i18n';
import { conditionLabel } from '../systems/value';

/** A condition as the player reads it, in their language: "Good 87%". */
export function conditionText(condition: number): string {
  return `${t(`condition.${conditionLabel(condition)}`)} ${condition}%`;
}
