import type { CollectionSetDef } from '../types/collections';

// Every collection set (P6), in book order. An item joins a set with `setId`
// in items.ts. No set needs a legendary or junk, so luck can't block one for
// ever. Each reward is worth at most about one upgrade level.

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
    rewardText: '1.5x as many collectors',
    effects: [{ stat: 'collectorWeight', multiply: 1.5 }],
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
    rewardText: 'Customers happy to pay 5% more',
    effects: [{ stat: 'priceTolerance', add: 0.05 }],
  },
  {
    id: 'ancient-coins',
    name: 'Ancient Coins',
    locationId: 'ruins',
    rewardText: '1.5x as many collectors',
    effects: [{ stat: 'collectorWeight', multiply: 1.5 }],
  },
  {
    id: 'bronze-hoard',
    name: 'Bronze Hoard',
    locationId: 'ruins',
    rewardText: '+10 s per run',
    effects: [{ stat: 'runSeconds', add: 10 }],
  },
];
