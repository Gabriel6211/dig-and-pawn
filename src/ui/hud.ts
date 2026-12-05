/**
 * The top band (A7): money and pause (UIScene, on every screen) and the run's
 * timer and bag count (RunScene) are wooden plaques (hudPlaque.ts, A15), all
 * as tall as the pause button (pauseButton.ts), on one centre line, so the band reads as a single row.
 */
export const HUD_MARGIN = 16;
/** Room the top row takes; the player stays below it. */
export const HUD_BAND_HEIGHT = 64;
export const HUD_CENTRE_Y = HUD_BAND_HEIGHT / 2;
/** Room kept free at the bottom of the run (the find card and the dig dial stay above it). */
export const HUD_BOTTOM_HEIGHT = 40;
/** Font pixels of all text in the band, at every window size. */
export const HUD_TEXT_SCALE = 2;
/** Space between things in the band. */
export const HUD_GAP = 12;
