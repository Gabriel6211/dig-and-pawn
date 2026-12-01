import { TIER_UNLOCK_COSTS } from './balance';
import type { LocationDef } from '../types/locations';

// Every location, in tier order (P4). Unlock costs come from TIER_UNLOCK_COSTS in balance.ts.
// Better tiers have less junk, better rarity odds, more valuable items and harder ground.
// After changing a number here, run `npm run sim`.

export const LOCATIONS: readonly LocationDef[] = [
  {
    id: 'beach',
    name: 'Beach',
    description: 'Soft sand, lost jewellery and a lot of bottle caps.',
    tier: 1,
    unlockCost: TIER_UNLOCK_COSTS[1],
    runSecondsModifier: 1,
    groundHardness: 1, // soft sand
    groundTint: 0xffffff, // its own map: no tint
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
  {
    id: 'park',
    name: 'City Park',
    description: 'A century of picnics, concerts and dropped pocket change.',
    tier: 2,
    unlockCost: TIER_UNLOCK_COSTS[2],
    runSecondsModifier: 1,
    groundHardness: 1.1, // packed turf
    groundTint: 0xb8e0a0, // grassy green
    targetCount: 12,
    junkRatio: 0.4,
    lootTable: {
      rarityWeights: {
        common: 55,
        uncommon: 27,
        rare: 12,
        epic: 5,
        legendary: 1,
      },
      itemIds: [
        'bottle-cap',
        'pull-tab',
        'crushed-can',
        'bent-spoon',
        'dime',
        'pet-tag',
        'toy-soldier',
        'transit-token',
        'mercury-dime',
        'buffalo-nickel',
        'saint-medal',
        'silver-locket',
        'walking-liberty-half',
        'gold-earring',
        'diamond-ring',
        'victorian-brooch',
        'gold-eagle',
      ],
    },
  },
  {
    id: 'battlefield',
    name: 'Old Battlefield',
    description: 'Musket balls, buttons and buckles under iron-rich clay.',
    tier: 3,
    unlockCost: TIER_UNLOCK_COSTS[3],
    // So much iron in the ground that you need a detector that ignores junk.
    requiresDetectorId: 'wide',
    runSecondsModifier: 1,
    groundHardness: 1.2, // heavy clay
    groundTint: 0xd8c090, // dry brown
    targetCount: 12,
    junkRatio: 0.45,
    lootTable: {
      rarityWeights: {
        common: 50,
        uncommon: 28,
        rare: 14,
        epic: 6,
        legendary: 2,
      },
      itemIds: [
        'rusty-nail',
        'shrapnel',
        'horseshoe-nail',
        'barbed-wire',
        'musket-ball',
        'minie-ball',
        'uniform-button',
        'canister-shot',
        'brass-buckle',
        'eagle-button',
        'cavalry-spur',
        'large-cent',
        'officers-button',
        'powder-flask',
        'regimental-badge',
        'sword-hilt',
        'campaign-medal',
      ],
    },
  },
  {
    id: 'ruins',
    name: 'Ancient Ruins',
    description: 'Roman coins and bronze, buried deep among the stones.',
    tier: 4,
    unlockCost: TIER_UNLOCK_COSTS[4],
    // The best relics lie deep: you need a detector that reaches them.
    requiresDetectorId: 'deep',
    runSecondsModifier: 1,
    groundHardness: 1.3, // stony
    groundTint: 0xc8c0d8, // cool grey stone
    targetCount: 12,
    junkRatio: 0.3,
    lootTable: {
      rarityWeights: {
        common: 45,
        uncommon: 30,
        rare: 16,
        epic: 7,
        legendary: 2,
      },
      itemIds: [
        'rusty-nail',
        'iron-slag',
        'lead-scrap',
        'bronze-scrap',
        'bronze-nummus',
        'iron-arrowhead',
        'sling-bullet',
        'bronze-ring',
        'silver-denarius',
        'bronze-fibula',
        'bronze-figurine',
        'silver-signet-ring',
        'bronze-dagger',
        'silver-tetradrachm',
        'gold-solidus',
        'gold-fibula',
        'gold-torc',
      ],
    },
  },
];
