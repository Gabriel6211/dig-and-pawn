import type { LocationDef } from '../types/locations';

// Every location, in tier order. Numbers are placeholders until balancing (E6).

export const LOCATIONS: readonly LocationDef[] = [
  {
    id: 'beach',
    name: 'Beach',
    tier: 1,
    unlockCost: 0,
    runSecondsModifier: 1,
    groundHardness: 1, // soft sand
    targetCount: 12,
    junkRatio: 0.5, // half of all beeps are trash
    lootTable: {
      rarityWeights: {
        common: 60,
        uncommon: 25,
        rare: 10,
        epic: 4,
        legendary: 1,
      },
      itemIds: [
        'bottle-cap',
        'pull-tab',
        'foil-scrap',
        'rusty-nail',
        'bobby-pin',
        'toy-car',
        'penny',
        'quarter',
        'house-key',
        'fishing-lure',
        'costume-earring',
        'wheat-penny',
        'silver-ring',
        'sterling-charm',
        'silver-dollar',
        'gold-chain',
        'wedding-band',
        'class-ring',
        'pocket-watch',
        'spanish-escudo',
      ],
    },
  },
];
