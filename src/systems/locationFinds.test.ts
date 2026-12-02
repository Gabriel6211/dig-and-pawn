import { describe, expect, it } from 'vitest';
import { LOCATIONS } from '../data/locations';
import { MAP_PLACES } from '../data/locationMap';
import { ITEMS } from '../data/items';
import { locationFinds, notableItems } from './locationFinds';
import { createNewGame } from './state';

describe('notableItems', () => {
  it('has rare, epic and legendary items of every location, rarest first', () => {
    for (const { id } of LOCATIONS) {
      const rarities = notableItems(id).map((def) => def.rarity);
      expect(new Set(rarities)).toEqual(new Set(['legendary', 'epic', 'rare']));
      expect(rarities[0]).toBe('legendary');
      expect(rarities.at(-1)).toBe('rare');
      // The map's panel has two rows of four.
      expect(rarities.length).toBeLessThanOrEqual(8);
    }
  });
});

describe('locationFinds', () => {
  it('is empty in a new game', () => {
    const finds = locationFinds(createNewGame(), 'beach');
    expect(finds.found).toBe(0);
    expect(finds.best).toBeNull();
    expect(finds.total).toBe(
      ITEMS.filter((d) => !d.junk && d.locationIds.includes('beach')).length,
    );
  });

  it('counts kinds found there and the best rarity, not other places', () => {
    const state = createNewGame();
    state.discovered = { penny: 80, 'pocket-watch': null, 'sword-hilt': 50 };
    expect(locationFinds(state, 'beach')).toMatchObject({
      found: 2,
      best: 'epic',
    });
    expect(locationFinds(state, 'ruins').found).toBe(0);
  });

  it('ignores junk, which several places share', () => {
    const state = createNewGame();
    state.discovered = { 'rusty-nail': 90 };
    for (const { id } of LOCATIONS) {
      expect(locationFinds(state, id).found).toBe(0);
    }
  });
});

describe('the map', () => {
  it('has a place and its art for every location', () => {
    const files = Object.keys(
      import.meta.glob('../../public/assets/worldmap/*.png'),
    ).join();
    for (const { id } of LOCATIONS) {
      expect(MAP_PLACES[id], id).toBeDefined();
      expect(files).toContain(`/place-${id}.png`);
      expect(files).toContain(`/place-${id}-locked.png`);
    }
  });

  it('keeps every pin and label where the smallest window shows them', () => {
    // The map's middle 644x540 at 960x540: the rest is under the panel.
    for (const { pin, label } of Object.values(MAP_PLACES)) {
      for (const { x, y } of [pin, label]) {
        expect(Math.abs(x - 960)).toBeLessThanOrEqual(250);
        expect(Math.abs(y - 540)).toBeLessThanOrEqual(220);
      }
    }
  });
});
