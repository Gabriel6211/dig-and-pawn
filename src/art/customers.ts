import type { PaletteKey, PixelMap } from './palette';

/*
 * Shop customers (A6), hand-placed pixel maps like the item icons: one letter
 * per pixel (palette.ts), '.' transparent. Facing right; the shop mirrors
 * them to walk left. Feet on the bottom row, so they stand on the floor line.
 *
 * Owner feedback on the A3 player (docs/ART.md will follow once approved):
 * no dark outline around characters. Edges are a darker shade of each part's
 * own colour, and the character should have some attitude.
 *
 * The owner approved the tourist's style; the collector and the bargain
 * hunter followed. Each type comes in a few colours (CUSTOMER_VARIANTS) so
 * the same person doesn't walk in every time. Walk, look, happy and angry
 * frames are still to come: for now each customer is one standing pose.
 */

/** The tourist: sunburnt, smug, camera ready, socks with sandals. 40x65. */
export const TOURIST_IDLE: PixelMap = [
  '................RRRRRRR.................',
  '..............RRkkEEEEERR...............',
  '.............RkkEEEEEEEEER..............',
  '............RkEEEEEEEEEEEER.............',
  '............REEEEEEEEEEEEER.............',
  '............RRRRRRRRRRRRRRR.............',
  '............eeeuuuukEEEEEEEEEEEE........',
  '............eeuuuuuRRRRRRRRRRRRR........',
  '............euwwwwwwwwwwwwd.............',
  '............euccuoooo3ooooow............',
  '............euccuooooouoooow............',
  '............wuuuuukuuuuuukuu............',
  '............wuuuuuuuuuuuuuuc............',
  '.............wuuuuuuuuddddu.............',
  '.............wwuwuwuwuwuww..............',
  '..............wccccccccww...............',
  '.................wwwwww.................',
  '...........LLBBBBwwwwBBBBBB11...........',
  '.......LB.LLBBBBBBwwBeBBBBBBB11.........',
  '.......LB1LBBkBBBBBBBeBBBkBBB11.........',
  '.......LB1LBBBBBBBBBBBeBBBBBB11.........',
  '.......LB1LBBBBBBBByBBeBBBBBB11.........',
  '.......LB1LBBBBBBBBBBBBeyBBBB11.........',
  '.......LB1LBBBBBBBBBBBBeBBBBB11.........',
  '.......11.LLBBBBBB22222BeBB1uuw1........',
  '.......uw.LLBBByB23333323Buuuw11........',
  '.......uw.LLBBBBB235533235uwBBB11.......',
  '.......uw.LLBBBBB2333332wwwwBBB11.......',
  '.......uw.LLBBBBB1222221BBBBBBB11.......',
  '.......uw.LLBBBBBBBBBBBBBBBBBBB11.......',
  '.......uw.LLkBBBBBBBBBBBBBBBBkB11.......',
  '.......uw.LLBBBBBByBBBBBBBBBBBB11.......',
  '.......uw.LLBBBBBBBBBBBBBBBBBB11........',
  '.......uw.LLBBBBBBBBBBBBBBkBBB11........',
  '.......uuw.LLBBBBBBBBBBBBBBBBB11........',
  '.......wcw.LLByBBBBBBBBBBBBBB11.........',
  '............LLBBBBBBBkBBBBBBB11.........',
  '............LLBBBBBBBBBBBBBB11..........',
  '............111111111111111111..........',
  '............dddddddddddddddddd..........',
  '............stttttttttttttttbb..........',
  '............stttttttttttttttbb..........',
  '............sbbbbtttttttbbbbbb..........',
  '............sbtttbttttttbtttbb..........',
  '............sbtttbttttttbtttbb..........',
  '............sbbbbbttttttbbbbbb..........',
  '............stttttb...stttttbb..........',
  '............stttttb...stttttbb..........',
  '............stttttb...stttttbb..........',
  '.............uuuuw.....uuuuw............',
  '.............uuuuw.....uuuuw............',
  '.............uuuuw.....uuuuw............',
  '.............uuwuw.....uuwuw............',
  '.............uuuuw.....uuuuw............',
  '.............uuuuw.....uuuuw............',
  '.............uuuuw.....uuuuw............',
  '.............uuuuw.....uuuuw............',
  '.............uuuuw.....uuuuw............',
  '.............Wsss5.....Wsss5............',
  '.............Wsss5.....Wsss5............',
  '.............Wsss5.....Wsss5............',
  '.............55555.....55555............',
  '............dddddde...dddddde...........',
  '............sssssssd..sssssssd..........',
  '...........eeeeeeeee.eeeeeeeee..........',
];

/** The collector: tweed jacket, bow tie, loupe up to judge your goods. 40x65. */
export const COLLECTOR_IDLE: PixelMap = [
  '...............wuuuuw...................',
  '.............wuuuuuuuuw.................',
  '............wuuuuuuuuuuw................',
  '...........4wuuuuuuuuuuuw...............',
  '..........45uuuuuuuuuuuuw...............',
  '..........455uuu55555u555...............',
  '..........45uuuu2555255u2w..............',
  '..........45uuuu2o52o52uuw..............',
  '..........455uuuu222u22uuuw.............',
  '..........45wuuuuuuuuuuuuuw.............',
  '...........4wuuuuuuu55555uw.............',
  '...........4wuuuuuu5555555..............',
  '............wuuuuuuuwRkRw...............',
  '............wwuuuuuuuuuw................',
  '.............wwuuuuuuww.................',
  '...............wuuuuw...................',
  '.............sssuuuss...................',
  '..........dbbbsssEREsbbbd...............',
  '.........dbbbbbssREsbbbbbd..............',
  '........dbtbbbbbsRsbbbtbbbd.............',
  '........dbbbbbbbbssbbbbbbbbd.....YYY....',
  '........dbbtbbbbbsbbbbbbtbbd....Y555Y...',
  '........dbbbbbbbbsbbbbbbbbbd...Y55555Y..',
  '........dbbbbbbbbebbbbbbbbbbd..Y55W55Y..',
  '........dbtbbbbbbsbbbbbtbbbbbd.Y55555Y..',
  '........dbbbbbbbbsbbbbbbbbbbbbduY555Y...',
  '........dbbbbbbbbebbbbbbbbbbbbuuwYYY....',
  '........dbbbbtbbbsbbbbbbbbbbbbbuww......',
  '........dbbbbbbbbsbbbbbtbbbbbbdd........',
  '........dbbbbbbbbebbbbbbbbbbbd..........',
  '........dbtbbbbbbsbbbbbbbbbbd...........',
  '........dbbbbbbbbsbbbbbbbtbbd...........',
  '........dbbbbbbbbebbbbbbbbbbd...........',
  '........dbbbbtbbbsbbbbbbbbbbd...........',
  '........dbbbbbbbbsbbbtbbbbbbd...........',
  '........wudbbbbbbsbbbbbbbbbd............',
  '........uwdbbbbbbsbbbbbbbbbd............',
  '.........dbbbbbbbsbbbbbbbbbd............',
  '.........dbbbbbbbbsbbbbbbbbd............',
  '.........dbbbbbbbbsbbbbbbbbd............',
  '..........eeeeeeeeeeeeeeeee.............',
  '..........1222222222222221..............',
  '..........12222222222222221.............',
  '..........1222222212222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........12222221.1222221..............',
  '..........eRRRRe...eRRRRe...............',
  '..........RRRRRRRe.RRRRRRRe.............',
  '..........RRRRRRRR.RRRRRRRR.............',
  '..........eeeeeeee.eeeeeeee.............',
];

/** The bargain hunter: beanie, tote bag, a coupon held out. 40x65. */
export const BARGAIN_HUNTER_IDLE: PixelMap = [
  '..................FF....................',
  '.................GFFF...................',
  '..............FFFFFFFFF.................',
  '.............FGFFFFFFFFF................',
  '............FGFFFFFFFFFFF...............',
  '............fffffffffffff...............',
  '...........eddbbbbbbbbbbb...............',
  '...........edbbbbbbbbbbbbd..............',
  '...........edbbbbeebbbeebd..............',
  '...........edbbbbbbbbbbbbbd.............',
  '...........eddbbbbbbbbbbbd..............',
  '............edbbbbbbRRbbd...............',
  '............eddbbbbbbbbd................',
  '.............dddbbbbbdd.................',
  '...............ddbbbd...................',
  '..............pPPbbPPp..................',
  '...........pPPPPPssPPPPPp...............',
  '..........pPPPPPPssPPPPPPp..............',
  '.........ppPPPPPPssPPPPPPPp.............',
  '.......b.ppPPPPPPPsPPPPPPPPp............',
  '......b..ppPPPPPPPsPPPPPPPPp............',
  '.....b...ppPPPPPPPYPPPPPPPPPp...........',
  '...ttttt.ppPPPPPPPsPPPPPPPPPp...........',
  '..tsssstbppPPPPPPPsPPPPPPPPPPp..........',
  '..tsttttb.pPPPPPPPsPPPPPPpPPPpbbssss....',
  '..ttttttb.pPPPPPPPYPPPPPpPPPPbbsRRRs....',
  '..tGtttGb.pPPPPPPPsPPPPPpPPPpbbssss.....',
  '..ttttttb.pPPPPPPPsPPPPPPpppp...........',
  '..ttttttb.pPPPPPPPsPPPPPPPPp............',
  '..tttttb..pPPPPPPPYPPPPPPPPp............',
  '..bbbbbb..pPPPPPPPsPPPPPPPPp............',
  '..........pPPPPPPPsPPPPPPPPp............',
  '..........ppPPPPPPsPPPPPPPpp............',
  '..........ppPPPPPPsPPPPPPPpp............',
  '..........ppppppppppppppppp.............',
  '...........BLLLLLLLLLLLLLB..............',
  '...........BLLLLLLLBLLLLLB..............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........BLLLLLB.BLLLLB...............',
  '...........ssssss..ssssss...............',
  '...........WWWWWWW.WWWWWWW..............',
  '...........WRRWWWW.WRRWWWW..............',
  '...........WWWWWWWW.WWWWWWWW............',
  '...........55555555.55555555............',
];

/** Swaps palette keys, e.g. a blue shirt to green. Keys not listed stay. */
export function recolor(
  map: PixelMap,
  swaps: Partial<Record<PaletteKey, PaletteKey>>,
): PixelMap {
  const table = swaps as Record<string, string>;
  return map.map((row) => [...row].map((ch) => table[ch] ?? ch).join(''));
}

type Swaps = Partial<Record<PaletteKey, PaletteKey>>;

/** Each type's colour variants: the drawn colours first, then swaps. */
const VARIANTS: Record<string, [PixelMap, Swaps[]]> = {
  tourist: [TOURIST_IDLE, [{}, { B: 'f', L: 'F' }, { B: 'p', L: 'P' }]],
  collector: [
    COLLECTOR_IDLE,
    [{}, { b: '3', t: '4', d: '2' }, { b: 'f', t: 'F', d: 'h' }],
  ],
  bargainHunter: [
    BARGAIN_HUNTER_IDLE,
    [
      {},
      { p: 'R', P: 'E', F: 'Y', f: 'O', G: 'y' },
      { p: 'f', P: 'F', F: 'R', f: 'R', G: 'E' },
    ],
  ],
};

/** The texture keys of each customer type's variants (`char-<type>-<n>`). */
export const CUSTOMER_VARIANTS: Readonly<Record<string, string[]>> =
  Object.fromEntries(
    Object.entries(VARIANTS).map(([type, [, swaps]]) => [
      type,
      swaps.map((_, n) => `char-${type}-${n}`),
    ]),
  );

/** Customer textures by key (`char-<type>-<n>`, docs/ART.md naming). */
export const CUSTOMER_ART: Readonly<Record<string, PixelMap>> =
  Object.fromEntries(
    Object.entries(VARIANTS).flatMap(([type, [map, swaps]]) =>
      swaps.map((swap, n) => [`char-${type}-${n}`, recolor(map, swap)]),
    ),
  );
