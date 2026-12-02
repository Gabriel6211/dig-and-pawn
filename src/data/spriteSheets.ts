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
  // The player, made with Meshy AI and converted to clean pixel art (see
  // CREDITS.md and docs/ART.md).
  'char-player',
  // Shop customers (A6), made by the owner with an image AI and converted by
  // scripts/convert-customers.mjs (see CREDITS.md and docs/ART.md).
  'char-tourist',
  'char-collector',
  'char-bargain-hunter',
] as const;

export type SpriteSheetKey = (typeof SPRITE_SHEETS)[number];

/** Where exported sheets are served from, relative to the page. */
export const SPRITE_PATH = 'assets/sprites/';
