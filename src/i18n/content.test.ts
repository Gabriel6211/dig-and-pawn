import { afterEach, describe, expect, it } from 'vitest';
import { COLLECTION_SETS } from '../data/collections';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import {
  collectionName,
  collectionReward,
  itemDescription,
  itemName,
  locationDescription,
  locationName,
} from './content';
import { ITEMS_ES } from './content/items.es';
import { COLLECTIONS_ES, LOCATIONS_ES } from './content/places.es';
import { setLanguage } from './index';

afterEach(() => setLanguage('en'));

const ids = (list: readonly { id: string }[]) => list.map((d) => d.id).sort();
const filled = (record: Record<string, object>) =>
  Object.values(record).every((entry) =>
    (Object.values(entry) as string[]).every((text) => text.trim().length > 0),
  );

describe('Spanish content', () => {
  it('covers every item, collection and location, and nothing else', () => {
    expect(Object.keys(ITEMS_ES).sort()).toEqual(ids(ITEMS));
    expect(Object.keys(COLLECTIONS_ES).sort()).toEqual(ids(COLLECTION_SETS));
    expect(Object.keys(LOCATIONS_ES).sort()).toEqual(ids(LOCATIONS));
  });

  it('has text everywhere', () => {
    expect(filled(ITEMS_ES)).toBe(true);
    expect(filled(COLLECTIONS_ES)).toBe(true);
    expect(filled(LOCATIONS_ES)).toBe(true);
  });

  it('keeps names short enough for the cards', () => {
    for (const def of ITEMS) {
      expect(ITEMS_ES[def.id].name.length).toBeLessThanOrEqual(
        Math.ceil(def.name.length * 2),
      );
    }
  });
});

describe('content helpers', () => {
  it('follow the language when asked', () => {
    const item = ITEMS[0];
    const set = COLLECTION_SETS[0];
    const place = LOCATIONS[0];
    expect(itemName(item)).toBe(item.name);
    expect(itemDescription(item)).toBe(item.description);
    expect(collectionName(set)).toBe(set.name);
    expect(collectionReward(set)).toBe(set.rewardText);
    expect(locationName(place)).toBe(place.name);
    expect(locationDescription(place)).toBe(place.description);
    setLanguage('es');
    expect(itemName(item)).toBe('Tapita');
    expect(itemDescription(item)).toBe(ITEMS_ES[item.id].description);
    expect(collectionName(set)).toBe('Monedas sueltas');
    expect(collectionReward(set)).toBe(COLLECTIONS_ES[set.id].rewardText);
    expect(locationName(place)).toBe('Playa');
    expect(locationDescription(place)).toBe(LOCATIONS_ES[place.id].description);
    setLanguage('en');
    expect(itemName(item)).toBe('Bottle Cap');
  });
});
