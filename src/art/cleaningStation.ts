/**
 * The Cleaning Station upgrade (P3) on the shop floor, in art pixels: a
 * galvanised bucket heaped with suds, a scrubbing brush stuck in it, a blue
 * rag over the rim and a sponge at its foot. Lit from the top left, with the
 * shop's dark outline, like the Glass Cabinet (src/scenes/GlassCabinet.ts).
 * Rectangles are [x, y, width, height, colour], back to front.
 */

export const CLEANING_STATION_SIZE = { width: 24, height: 25 };

const OUTLINE = 0x0a0d18;
// Galvanised steel.
const STEEL_DARK = 0x5a6988;
const STEEL = 0x8b9bb4;
const STEEL_LIGHT = 0xc0cbdc;
const STEEL_SHINE = 0xe8eef7;
// Suds.
const FOAM = 0xffffff;
const FOAM_SHADE = 0xc0d8ec;
const BUBBLE = 0x9fd8f0;
// The brush's wooden handle.
const WOOD = 0xb86f50;
const WOOD_DARK = 0x733e39;
// The rag.
const RAG = 0x0099db;
const RAG_DARK = 0x124e89;
const RAG_STRIPE = 0xe8eef7;
// The sponge.
const SPONGE = 0xfee761;
const SPONGE_LIGHT = 0xfff5b0;
const SPONGE_DARK = 0xfeae34;

type Rect = [number, number, number, number, number];

/** The brush handle's 2x2 steps, top first. */
const HANDLE_STEPS = [
  [18, 1],
  [17, 3],
  [16, 5],
  [15, 7],
] as const;

export const CLEANING_STATION: readonly Rect[] = [
  // Two bubbles drifting up.
  [7, 0, 2, 1, BUBBLE],
  [6, 1, 1, 2, BUBBLE],
  [9, 1, 1, 2, BUBBLE],
  [7, 3, 2, 1, BUBBLE],
  [7, 1, 1, 1, FOAM],
  [3, 4, 1, 1, BUBBLE],

  // The scrubbing brush's handle, its head down in the water.
  ...HANDLE_STEPS.map(([x, y]): Rect => [x - 1, y - 1, 4, 4, OUTLINE]),
  ...HANDLE_STEPS.flatMap(([x, y]): Rect[] => [
    [x, y, 2, 2, WOOD],
    [x + 1, y + 1, 1, 1, WOOD_DARK],
  ]),

  // A heap of suds above the rim.
  [3, 7, 7, 4, OUTLINE],
  [8, 5, 7, 6, OUTLINE],
  [13, 7, 6, 4, OUTLINE],
  [4, 8, 5, 3, FOAM],
  [9, 6, 5, 5, FOAM],
  [14, 8, 4, 3, FOAM],
  [4, 10, 14, 1, FOAM_SHADE],
  [12, 7, 2, 2, FOAM_SHADE],
  [5, 9, 1, 1, FOAM_SHADE],

  // The bucket, wider at the rim.
  [2, 10, 20, 4, OUTLINE],
  [3, 14, 18, 5, OUTLINE],
  [4, 19, 16, 6, OUTLINE],
  [3, 11, 18, 2, STEEL_LIGHT],
  [3, 11, 18, 1, STEEL_SHINE],
  [3, 13, 18, 1, STEEL_DARK],
  [4, 14, 16, 5, STEEL],
  [5, 19, 14, 5, STEEL],
  // Light down the left, shade down the right.
  [4, 14, 2, 5, STEEL_LIGHT],
  [5, 19, 2, 5, STEEL_LIGHT],
  [5, 15, 1, 2, STEEL_SHINE],
  [18, 14, 2, 5, STEEL_DARK],
  [17, 19, 2, 5, STEEL_DARK],
  // Ribs pressed into the steel.
  [4, 17, 16, 1, STEEL_DARK],
  [5, 22, 14, 1, STEEL_DARK],
  [4, 17, 2, 1, STEEL],
  [5, 22, 2, 1, STEEL],

  // A blue rag hung over the rim on the right.
  [16, 9, 6, 4, OUTLINE],
  [16, 12, 5, 7, OUTLINE],
  [16, 18, 4, 2, OUTLINE],
  [17, 10, 4, 2, RAG],
  [17, 12, 3, 6, RAG],
  [17, 18, 2, 1, RAG],
  [17, 11, 4, 1, RAG_DARK],
  [17, 15, 3, 1, RAG_STRIPE],
  [19, 13, 1, 5, RAG_DARK],
  [19, 15, 1, 1, STEEL_LIGHT],

  // A sponge leaning at its foot.
  [0, 19, 6, 6, OUTLINE],
  [1, 20, 4, 4, SPONGE],
  [1, 20, 4, 1, SPONGE_LIGHT],
  [2, 22, 1, 1, SPONGE_DARK],
  [4, 21, 1, 1, SPONGE_DARK],
  [3, 23, 1, 1, SPONGE_DARK],
];
