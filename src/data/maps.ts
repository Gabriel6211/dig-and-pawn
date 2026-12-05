/**
 * The run maps, one per location: a painted picture plus a Tiled JSON file
 * (.tmj) with the invisible shapes over it (what's solid, where to dig).
 * Both are built by art/maps/build.py (see docs/ART.md › Maps). PreloadScene
 * loads every map listed here; RunScene draws the chosen location's.
 */
export interface MapDef {
  /** Phaser cache key for the map JSON. */
  key: string;
  /** The map file, relative to the page. */
  file: string;
  /** Texture key for the picture. */
  imageKey: string;
  /** The picture, relative to the page. */
  image: string;
  /** A moving strip drawn over the top of the picture (the beach's sea). */
  strip?: MapStrip;
}

/** A looping animation as wide as the map, from its top-left corner. */
export interface MapStrip {
  /** One sprite sheet per file, keyed `<key>-<index>`; frames play in order. */
  key: string;
  files: string[];
  /** Frame size, in the picture's pixels. */
  frameWidth: number;
  frameHeight: number;
  /** Pixels between frames in the sheet. */
  spacing: number;
  frameMs: number;
}

const MAP_PATH = 'assets/maps/';

/** A location's map: `<id>.tmj` and `<id>.webp`, named after the location id. */
function mapOf(id: string, strip?: MapStrip): MapDef {
  return {
    key: `map-${id}`,
    file: `${MAP_PATH}${id}.tmj`,
    imageKey: `map-image-${id}`,
    image: `${MAP_PATH}${id}.webp`,
    strip,
  };
}

/** Maps by location id. */
export const MAPS: Readonly<Record<string, MapDef>> = {
  beach: mapOf('beach', {
    key: 'map-strip-beach',
    files: [0, 1, 2, 3].map((i) => `${MAP_PATH}beach-shore-${i}.webp`),
    frameWidth: 1920,
    frameHeight: 360,
    spacing: 2,
    frameMs: 225, // 16 frames: a wave every 3.6 s
  }),
  battlefield: mapOf('battlefield'),
  ruins: mapOf('ruins'),
};

/** A location without its own map would use the beach's (a test checks every location has one). */
export function mapFor(locationId: string): MapDef {
  return MAPS[locationId] ?? MAPS.beach;
}
