/**
 * Every sprite sheet exported from Aseprite (see docs/ART.md › Getting art
 * into the game). Each key loads public/assets/sprites/<key>.png and
 * <key>.json, and is also the Phaser texture key.
 *
 * To add a sheet: export it into public/assets/sprites/ and add its key here.
 * A test checks every listed JSON against the export rules.
 */
export const SPRITE_SHEETS = [
  // Placeholder for A2's pipeline test; not exported from Aseprite. Redraw it.
  'fx-coin-spin',
  // The player: Chroma Dave's Fantasy Ranger with a metal detector instead
  // of a bow (see CREDITS.md and docs/ART.md).
  'char-player',
] as const;

export type SpriteSheetKey = (typeof SPRITE_SHEETS)[number];

/** Where exported sheets are served from, relative to the page. */
export const SPRITE_PATH = 'assets/sprites/';
