import type { MilestoneDef } from '../types/objective';

// The long-term objective (P9): rebuild Grandpa's treasure map, one piece per
// location, then dig up the hoard it marks. The lore: the shop was Grandpa's;
// he chased the Lost Hoard all his life and left you the map's torn corner. Spanish is in
// src/i18n/content/objective.es.ts.
//
// A piece needs ANY set of its location, never a particular one: every
// location has a set with no epic in it (Pocket Change, Shot and Powder,
// Bronze Hoard), so a piece never waits on one unlucky roll. Don't make a
// piece need a specific set, a legendary or a random drop.

export const HOARD_MILESTONES: readonly MilestoneDef[] = [
  {
    // Not dug up: Grandpa left it in the shop, with his letter (shown on day
    // 1). A find on the first run felt like a piece out of nowhere.
    id: 'torn-corner',
    name: 'Torn corner',
    todo: "Read Grandpa's letter.",
    story:
      'The shop is yours now. I spent my life chasing the Lost Hoard and never dug it up. This corner is all I kept: the rest of the map was torn up and lost on this island. Find the pieces, and finish what I started. Love, Grandpa',
    mapPiece: true,
    goal: { kind: 'start' },
  },
  {
    id: 'beach-piece',
    name: 'Beach piece',
    todo: 'Complete a Beach set in the collections book.',
    story:
      'Grandpa\'s note, pinned to it: "A beachcomber traded me this for a pocketful of coins. The coastline! The hoard is inland, I\'m sure of it."',
    mapPiece: true,
    goal: { kind: 'set', locationId: 'beach' },
  },
  {
    id: 'battlefield-piece',
    name: 'Battlefield piece',
    todo: 'Complete an Old Battlefield set in the collections book.',
    story:
      'Grandpa\'s note: "Folded in a soldier\'s powder pouch. The middle of the map: a road through the clay, up towards the old stones."',
    mapPiece: true,
    goal: { kind: 'set', locationId: 'battlefield' },
  },
  {
    id: 'ruins-piece',
    name: 'Ruins piece',
    todo: 'Complete an Ancient Ruins set in the collections book.',
    story:
      'Grandpa\'s note: "The last piece, and it has the X! Deep under the Ruins. Deeper than my old detector could ever hear."',
    mapPiece: true,
    goal: { kind: 'set', locationId: 'ruins' },
  },
  {
    id: 'deep-enough',
    name: 'Deep enough',
    todo: 'Get the Prospector Pro: the hoard is buried deep.',
    story:
      'Grandpa\'s note: "With a detector that reaches that deep, the hoard is there for the taking. I was too old. You aren\'t."',
    goal: { kind: 'detector', detectorId: 'pro' },
  },
  {
    id: 'the-hoard',
    name: 'The Lost Hoard',
    todo: 'Dig up the hoard at the X in the Ruins.',
    story:
      'You did what Grandpa never could. Word spreads, and customers pay a little more at the shop that found the Lost Hoard.',
    goal: { kind: 'hoard' },
    // The bonus for finishing (the owner's choice): about one upgrade level.
    effects: [{ stat: 'priceTolerance', add: 0.05 }],
  },
];

/** Where the hoard is buried: the X on the location map. */
export const HOARD_LOCATION_ID = 'ruins';
