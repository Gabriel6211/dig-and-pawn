import type { CollectionSetDef } from '../types/collections';
import type { ItemDef } from '../types/items';
import type { LocationDef } from '../types/locations';
import type { DailyEventDef } from '../types/dailyEvents';
import type { DetectorDef } from '../types/detectors';
import type { UpgradeDef } from '../types/upgrades';
import { upgradeLevel, type UpgradeTrack } from '../data/upgrades';
import type { CustomerType } from '../systems/customers';
import {
  CUSTOMER_LESSON_ES,
  FIRST_DAY_TASKS_ES,
  HINTS_ES,
  HINTS_TOUCH_ES,
} from './content/hints.es';
import { DETECTORS_ES } from './content/detectors.es';
import { EVENTS_ES } from './content/events.es';
import { TRACKS_ES } from './content/upgrades.es';
import { ITEMS_ES } from './content/items.es';
import { COLLECTIONS_ES, LOCATIONS_ES } from './content/places.es';
import { MILESTONES_ES } from './content/objective.es';
import type { MilestoneDef } from '../types/objective';
import { getLanguage } from './index';
import { usingTouch } from '../ui/touch';

/**
 * Item, collection and location text in the player's language (T3). English lives
 * on the defs in src/data; Spanish is looked up by id. Call these when a scene is
 * built or a message is made, never in a module-level constant.
 */
const spanish = () => getLanguage() === 'es';

export function itemName(def: Pick<ItemDef, 'id' | 'name'>): string {
  return (spanish() ? ITEMS_ES[def.id]?.name : undefined) ?? def.name;
}

export function itemDescription(
  def: Pick<ItemDef, 'id' | 'description'>,
): string {
  return (
    (spanish() ? ITEMS_ES[def.id]?.description : undefined) ?? def.description
  );
}

export function collectionName(
  set: Pick<CollectionSetDef, 'id' | 'name'>,
): string {
  return (spanish() ? COLLECTIONS_ES[set.id]?.name : undefined) ?? set.name;
}

export function collectionReward(
  set: Pick<CollectionSetDef, 'id' | 'rewardText'>,
): string {
  return (
    (spanish() ? COLLECTIONS_ES[set.id]?.rewardText : undefined) ??
    set.rewardText
  );
}

type MilestoneText = Pick<MilestoneDef, 'id' | 'name' | 'todo' | 'story'>;

/** The lost hoard's milestones (P9). */
export function milestoneName(def: Pick<MilestoneText, 'id' | 'name'>): string {
  return (spanish() ? MILESTONES_ES[def.id]?.name : undefined) ?? def.name;
}

export function milestoneTodo(def: Pick<MilestoneText, 'id' | 'todo'>): string {
  return (spanish() ? MILESTONES_ES[def.id]?.todo : undefined) ?? def.todo;
}

export function milestoneStory(
  def: Pick<MilestoneText, 'id' | 'story'>,
): string {
  return (spanish() ? MILESTONES_ES[def.id]?.story : undefined) ?? def.story;
}

export function locationName(def: Pick<LocationDef, 'id' | 'name'>): string {
  return (spanish() ? LOCATIONS_ES[def.id]?.name : undefined) ?? def.name;
}

export function locationDescription(
  def: Pick<LocationDef, 'id' | 'description'>,
): string {
  return (
    (spanish() ? LOCATIONS_ES[def.id]?.description : undefined) ??
    def.description
  );
}

export function trackName(track: Pick<UpgradeTrack, 'id' | 'name'>): string {
  return (spanish() ? TRACKS_ES[track.id]?.name : undefined) ?? track.name;
}

export function trackStatName(
  track: Pick<UpgradeTrack, 'id' | 'statName'>,
): string {
  return (
    (spanish() ? TRACKS_ES[track.id]?.statName : undefined) ?? track.statName
  );
}

/** "Bigger Bag 2": the track's name and the level. */
export function upgradeName(def: Pick<UpgradeDef, 'id' | 'name'>): string {
  const found = upgradeLevel(def.id);
  if (!spanish() || !found || !TRACKS_ES[found.track.id]) return def.name;
  return `${trackName(found.track)} ${found.level}`;
}

export function upgradeDescription(
  def: Pick<UpgradeDef, 'id' | 'description'>,
): string {
  const found = upgradeLevel(def.id);
  const text = spanish() && found ? TRACKS_ES[found.track.id] : undefined;
  if (!text || !found) return def.description;
  return `${(found.level === 1 && text.firstLevel) || text.perLevel}.`;
}

export function detectorName(def: Pick<DetectorDef, 'id' | 'name'>): string {
  return (spanish() ? DETECTORS_ES[def.id]?.name : undefined) ?? def.name;
}

export function detectorDescription(
  def: Pick<DetectorDef, 'id' | 'description'>,
): string {
  return (
    (spanish() ? DETECTORS_ES[def.id]?.description : undefined) ??
    def.description
  );
}

export function eventName(def: Pick<DailyEventDef, 'id' | 'name'>): string {
  return (spanish() ? EVENTS_ES[def.id]?.name : undefined) ?? def.name;
}

export function eventEffect(
  def: Pick<DailyEventDef, 'id' | 'effectText'>,
): string {
  return (
    (spanish() ? EVENTS_ES[def.id]?.effectText() : undefined) ?? def.effectText
  );
}

export function eventDescription(
  def: Pick<DailyEventDef, 'id' | 'description'>,
): string {
  return (
    (spanish() ? EVENTS_ES[def.id]?.description() : undefined) ??
    def.description
  );
}

/**
 * A tutorial hint's text (src/data/hints.ts): its touch wording while playing
 * by touch (M3), so no hint names a key or a click on a phone.
 */
export function hintText(
  hint: { id: string; text: string; touchText?: string },
  touch = usingTouch(),
): string {
  if (touch && hint.touchText) {
    return (spanish() ? HINTS_TOUCH_ES[hint.id] : undefined) ?? hint.touchText;
  }
  return (spanish() ? HINTS_ES[hint.id] : undefined) ?? hint.text;
}

/** What a kind of customer likes, for the tutorial; english is CUSTOMER_LESSON's. */
export function customerLesson(type: CustomerType, english: string): string {
  return (spanish() ? CUSTOMER_LESSON_ES[type] : undefined) ?? english;
}

/** One of the first day's tasks (FIRST_DAY_TASKS). */
export function firstDayTaskText(task: { id: string; text: string }): string {
  return (spanish() ? FIRST_DAY_TASKS_ES[task.id] : undefined) ?? task.text;
}
