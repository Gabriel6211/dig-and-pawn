import type { UpgradeDef } from '../types/upgrades';

// Every upgrade in the tree. Empty for now: the first upgrades come with C9.
// Example entry:
//   {
//     id: 'bag-1',
//     branch: 'gear',
//     name: 'Bigger Bag',
//     description: '+2 bag slots.',
//     cost: 50,
//     prerequisites: [],
//     effects: [{ stat: 'bagSlots', add: 2 }],
//   }

export const UPGRADES: readonly UpgradeDef[] = [];
