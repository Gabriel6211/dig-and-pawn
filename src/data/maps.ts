/**
 * Tile maps made in Tiled (A4), one per location that has one. Each map is a
 * Tiled JSON file (.tmj) with its tileset embedded, plus the tileset's PNG.
 * PreloadScene loads every map listed here; RunScene draws the one for the
 * chosen location (see docs/ART.md › Maps).
 */
export interface MapDef {
  /** Phaser cache key for the map JSON. */
  key: string;
  /** The map file, relative to the page. */
  file: string;
  /** The tileset's name inside the map (Tiled's tileset name). */
  tileset: string;
  /** Texture key for the tileset's PNG. */
  tilesetKey: string;
  /** The tileset's PNG, relative to the page. */
  image: string;
}

const MAP_PATH = 'assets/maps/';

/** Maps by location id. */
export const MAPS: Readonly<Record<string, MapDef>> = {
  beach: {
    key: 'map-beach',
    file: `${MAP_PATH}beach.tmj`,
    tileset: 'tiles-beach',
    tilesetKey: 'tiles-beach',
    image: `${MAP_PATH}tiles-beach.png`,
  },
};

/** Locations without their own map yet use the beach's. */
export function mapFor(locationId: string): MapDef {
  return MAPS[locationId] ?? MAPS.beach;
}
