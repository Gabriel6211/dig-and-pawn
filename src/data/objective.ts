import type { MilestoneDef } from '../types/objective';

// The long-term objective (P9): rebuild an old treasure map, one piece per
// location, then dig up the hoard it marks. Spanish is in
// src/i18n/content/objective.es.ts.
//
// A piece needs ANY set of its location, never a particular one: every
// location has a set with no epic in it (Pocket Change, Shot and Powder,
// Bronze Hoard), so a piece never waits on one unlucky roll. Don't make a
// piece need a specific set, a legendary or a random drop.

export const HOARD_MILESTONES: readonly MilestoneDef[] = [
  {
    id: 'torn-corner',
    name: 'Torn corner',
    todo: 'Go detecting on the Beach.',
    story:
      'A torn corner of an old map, washed up in the sand. Someone marked a hoard on it. Find the rest!',
    mapPiece: true,
    goal: { kind: 'runs', count: 1 },
  },
  {
    id: 'beach-piece',
    name: 'Beach piece',
    todo: 'Complete a Beach set in the collections book.',
    story:
      'Tucked in a bottle among the beach finds: the map’s coastline. The hoard is inland.',
    mapPiece: true,
    goal: { kind: 'set', locationId: 'beach' },
  },
  {
    id: 'battlefield-piece',
    name: 'Battlefield piece',
    todo: 'Complete an Old Battlefield set in the collections book.',
    story:
      'Folded inside an old powder pouch: the map’s middle, with a road to the hills.',
    mapPiece: true,
    goal: { kind: 'set', locationId: 'battlefield' },
  },
  {
    id: 'ruins-piece',
    name: 'Ruins piece',
    todo: 'Complete an Ancient Ruins set in the collections book.',
    story:
      'Scratched on a bronze plate: the last piece. The X sits deep under the Ruins.',
    mapPiece: true,
    goal: { kind: 'set', locationId: 'ruins' },
  },
  {
    id: 'deep-enough',
    name: 'Deep enough',
    todo: 'Get the Prospector Pro: the hoard is buried deep.',
    story: 'The Prospector Pro can hear things buried that deep. Time to dig.',
    goal: { kind: 'detector', detectorId: 'pro' },
  },
  {
    id: 'the-hoard',
    name: 'The lost hoard',
    todo: 'Dig up the hoard at the X in the Ruins.',
    story:
      'You found the lost hoard! Word spreads, and customers pay a little more at the shop that found it.',
    goal: { kind: 'hoard' },
    // The bonus for finishing (the owner's choice): about one upgrade level.
    effects: [{ stat: 'priceTolerance', add: 0.05 }],
  },
];

/** Where the hoard is buried: the X on the location map. */
export const HOARD_LOCATION_ID = 'ruins';
