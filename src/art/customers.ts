import type { PixelMap } from './palette';

/*
 * Shop customers (A6), hand-placed pixel maps like the item icons: one letter
 * per pixel (palette.ts), '.' transparent. Facing right; the shop mirrors
 * them to walk left. Feet on the bottom row, so they stand on the floor line.
 *
 * Owner feedback on the A3 player (docs/ART.md will follow once approved):
 * no dark outline around characters. Edges are a darker shade of each part's
 * own colour, and the character should have some attitude.
 *
 * First pose for approval: the tourist, standing. Walk, look, happy and angry
 * frames, and the other customer types, follow once the style is approved.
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

/** Customer textures by key (`char-<name>`, docs/ART.md naming). */
export const CUSTOMER_ART: Readonly<Record<string, PixelMap>> = {
  'char-tourist': TOURIST_IDLE,
};
