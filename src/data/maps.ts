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

/** A location's map: `<id>.tmj` with its tileset `tiles-<id>.png`, both
 * named after the location id (the tileset inside the map is named `<id>`). */
function mapOf(id: string): MapDef {
  return {
    key: `map-${id}`,
    file: `${MAP_PATH}${id}.tmj`,
    tileset: id,
    tilesetKey: `tiles-${id}`,
    image: `${MAP_PATH}tiles-${id}.png`,
  };
}

/** Maps by location id. */
export const MAPS: Readonly<Record<string, MapDef>> = {
  beach: mapOf('beach'),
  battlefield: mapOf('battlefield'),
  ruins: mapOf('ruins'),
};

/** A location without its own map would use the beach's (a test checks every location has one). */
export function mapFor(locationId: string): MapDef {
  return MAPS[locationId] ?? MAPS.beach;
}
