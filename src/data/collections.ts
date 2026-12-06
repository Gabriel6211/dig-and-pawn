import type { CollectionSetDef } from '../types/collections';

// Every collection set (P6), in book order. An item joins a set with `setId`
// in items.ts. No set needs a legendary or junk, so luck can't block one for
// ever. Each reward is worth at most about one upgrade level, except the
// selling perks (P10): the Glass Cabinet and Velvet Displays left the skill
// tree to become these rewards, so collecting pays more than buying. The two
// 1.5x-collector rewards they replaced merged into the cabinet's 2x.

export const COLLECTION_SETS: readonly CollectionSetDef[] = [
  {
    id: 'pocket-change',
    name: 'Pocket Change',
    locationId: 'beach',
    rewardText: '+1 bag slot',
    effects: [{ stat: 'bagSlots', add: 1 }],
  },
  {
    id: 'lost-jewellery',
    name: 'Lost Jewellery',
    locationId: 'beach',
    rewardText: 'Glass Cabinet: twice as many collectors',
    effects: [{ stat: 'collectorWeight', multiply: 2 }],
    shopDecor: 'cabinet',
  },
  {
    id: 'shot-and-powder',
    name: 'Shot and Powder',
    locationId: 'battlefield',
    rewardText: 'Dig zones 10% wider',
    effects: [{ stat: 'shovelAccuracy', add: 0.1 }],
  },
  {
    id: 'dress-uniform',
    name: 'Dress Uniform',
    locationId: 'battlefield',
    rewardText: 'Velvet Displays: customers pay 10% more',
    effects: [{ stat: 'priceTolerance', add: 0.1 }],
    shopDecor: 'velvet',
  },
  {
    id: 'ancient-coins',
    name: 'Ancient Coins',
    locationId: 'ruins',
    rewardText: 'Customers pay 10% more',
    effects: [{ stat: 'priceTolerance', add: 0.1 }],
  },
  {
    id: 'bronze-hoard',
    name: 'Bronze Hoard',
    locationId: 'ruins',
    // More than a Fresh Batteries level (+15 s): it comes late, ~65 min in.
    rewardText: '+20 s per run',
    effects: [{ stat: 'runSeconds', add: 20 }],
  },
];
