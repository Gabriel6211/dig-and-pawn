/**
 * Grandpa's treasure map (P9): pixel art made by the owner, in
 * public/assets/treasure-map/. Each piece is the whole 320x240 canvas with
 * only that piece drawn, so the pieces found stack into the map.
 *
 * Pieces, in HOARD_MILESTONES' map-piece order: Grandpa's torn corner (top
 * left, the compass), Beach (top right), Battlefield (bottom left), Ruins
 * (bottom right, the X).
 */
export const TREASURE_MAP_PATH = 'assets/treasure-map/';

/** One image: its Phaser texture key and file. */
export interface MapImage {
  key: string;
  file: string;
}

export const MAP_PIECES: readonly MapImage[] = [1, 2, 3, 4].map((n) => ({
  key: `treasure-map-piece-${n}`,
  file: `map-piece-${n}.png`,
}));

/** The whole map, small, for the shop wall. */
export const MAP_WALL: MapImage = {
  key: 'treasure-map-wall',
  file: 'map-wall.png',
};

/** Native sizes in art pixels. */
export const MAP_PIECE_SIZE = { width: 320, height: 240 } as const;
export const MAP_WALL_SIZE = { width: 96, height: 72 } as const;
