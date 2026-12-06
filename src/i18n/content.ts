import type { CollectionSetDef } from '../types/collections';
import type { ItemDef } from '../types/items';
import type { LocationDef } from '../types/locations';
import { ITEMS_ES } from './content/items.es';
import { COLLECTIONS_ES, LOCATIONS_ES } from './content/places.es';
import { getLanguage } from './index';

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
