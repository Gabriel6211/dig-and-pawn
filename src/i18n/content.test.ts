import { afterEach, describe, expect, it } from 'vitest';
import { COLLECTION_SETS } from '../data/collections';
import { ITEMS } from '../data/items';
import { DAILY_EVENTS } from '../data/dailyEvents';
import { DETECTORS } from '../data/detectors';
import { CUSTOMER_LESSON, FIRST_DAY_TASKS, HINTS } from '../data/hints';
import { LOCATIONS } from '../data/locations';
import { UPGRADES, UPGRADE_TRACKS } from '../data/upgrades';
import {
  collectionName,
  customerLesson,
  firstDayTaskText,
  hintText,
  collectionReward,
  itemDescription,
  detectorDescription,
  detectorName,
  eventDescription,
  eventEffect,
  eventName,
  itemName,
  locationDescription,
  locationName,
  trackName,
  trackStatName,
  upgradeDescription,
  upgradeName,
} from './content';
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
import { HOARD_MILESTONES } from '../data/objective';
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
    expect(Object.keys(MILESTONES_ES).sort()).toEqual(ids(HOARD_MILESTONES));
  });

  it('has text everywhere', () => {
    expect(filled(ITEMS_ES)).toBe(true);
    expect(filled(COLLECTIONS_ES)).toBe(true);
    expect(filled(LOCATIONS_ES)).toBe(true);
    expect(filled(MILESTONES_ES)).toBe(true);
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

describe('Spanish upgrades, detectors and events', () => {
  it('cover every id and nothing else', () => {
    expect(Object.keys(TRACKS_ES).sort()).toEqual(ids(UPGRADE_TRACKS));
    expect(Object.keys(DETECTORS_ES).sort()).toEqual(ids(DETECTORS));
    expect(Object.keys(EVENTS_ES).sort()).toEqual(ids(DAILY_EVENTS));
  });

  it('have text everywhere', () => {
    expect(filled(TRACKS_ES)).toBe(true);
    expect(filled(DETECTORS_ES)).toBe(true);
    for (const entry of Object.values(EVENTS_ES)) {
      expect(entry.name.trim()).not.toBe('');
      expect(entry.effectText().trim()).not.toBe('');
      expect(entry.description().trim()).not.toBe('');
    }
  });

  it('keep the numbers of the English texts', () => {
    const numbers = (text: string) => text.match(/\d+/g) ?? [];
    for (const def of DAILY_EVENTS) {
      expect(numbers(EVENTS_ES[def.id].effectText())).toEqual(
        numbers(def.effectText),
      );
      expect(numbers(EVENTS_ES[def.id].description())).toEqual(
        numbers(def.description),
      );
    }
    for (const def of UPGRADES) {
      setLanguage('es');
      const spanish = upgradeDescription(def);
      setLanguage('en');
      expect(numbers(spanish)).toEqual(numbers(def.description));
    }
  });

  it('keep event names short enough for a calendar cell', () => {
    for (const entry of Object.values(EVENTS_ES)) {
      // A calendar cell fits about 15 characters ("Suelo afortunado", 16, spilled over).
      expect(entry.name.length).toBeLessThanOrEqual(15);
    }
  });

  it('follow the language when asked', () => {
    const upgrade = UPGRADES.find((u) => u.id === 'bag-2')!;
    const track = UPGRADE_TRACKS[0];
    const detector = DETECTORS[1];
    const event = DAILY_EVENTS[0];
    expect(upgradeName(upgrade)).toBe(upgrade.name);
    expect(upgradeDescription(upgrade)).toBe(upgrade.description);
    expect(trackName(track)).toBe(track.name);
    expect(trackStatName(track)).toBe(track.statName);
    expect(detectorName(detector)).toBe(detector.name);
    expect(detectorDescription(detector)).toBe(detector.description);
    expect(eventName(event)).toBe(event.name);
    expect(eventEffect(event)).toBe(event.effectText);
    expect(eventDescription(event)).toBe(event.description);
    setLanguage('es');
    expect(upgradeName(upgrade)).toBe('Bolsa más grande 2');
    expect(upgradeDescription(upgrade)).toBe('+2 espacios en la bolsa.');
    expect(trackName(track)).toBe('Bolsa más grande');
    expect(trackStatName(track)).toBe('Espacios en la bolsa');
    expect(detectorName(detector)).toBe('Barrido amplio');
    expect(detectorDescription(detector)).toBe(DETECTORS_ES.wide.description);
    expect(eventName(event)).toBe('Marea baja');
    expect(eventEffect(event)).toBe(EVENTS_ES['low-tide'].effectText());
    expect(eventDescription(event)).toBe(EVENTS_ES['low-tide'].description());
  });
});

describe('Spanish tutorial', () => {
  it('covers every hint, customer and first-day task, and nothing else', () => {
    expect(Object.keys(HINTS_ES).sort()).toEqual(HINTS.map((h) => h.id).sort());
    expect(Object.keys(CUSTOMER_LESSON_ES).sort()).toEqual(
      Object.keys(CUSTOMER_LESSON).sort(),
    );
    expect(Object.keys(FIRST_DAY_TASKS_ES).sort()).toEqual(
      FIRST_DAY_TASKS.map((task) => task.id).sort(),
    );
  });

  it('has Spanish touch wording for every hint with touch wording', () => {
    expect(Object.keys(HINTS_TOUCH_ES).sort()).toEqual(
      HINTS.filter((h) => h.touchText)
        .map((h) => h.id)
        .sort(),
    );
  });

  it('names no key, click or hover while playing by touch (M3)', () => {
    const keyish =
      /WASD|\bspace\b|espacio|arrow|flecha|click|clic|point at|cursor|\bkeys?\b|tecla/i;
    for (const language of ['en', 'es'] as const) {
      setLanguage(language);
      for (const hint of HINTS) {
        expect(hintText(hint, true), `${language} ${hint.id}`).not.toMatch(
          keyish,
        );
      }
    }
    // Without touch the key wording stays.
    setLanguage('en');
    const walk = HINTS.find((h) => h.id === 'run-walk')!;
    expect(hintText(walk, false)).toMatch(keyish);
  });

  it('follows the language when asked', () => {
    const welcome = HINTS.find((h) => h.id === 'welcome')!;
    const task = FIRST_DAY_TASKS[0];
    expect(hintText(welcome)).toBe(welcome.text);
    expect(firstDayTaskText(task)).toBe(task.text);
    expect(customerLesson('collector', 'x')).toBe('x');
    setLanguage('es');
    expect(hintText(welcome)).toBe(HINTS_ES.welcome);
    expect(firstDayTaskText(task)).toBe(FIRST_DAY_TASKS_ES[task.id]);
    expect(customerLesson('collector', 'x')).toBe(CUSTOMER_LESSON_ES.collector);
  });
});
