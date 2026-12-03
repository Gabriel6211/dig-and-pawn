/**
 * The top band (A7): money and pause (UIScene, on every screen) and the run's
 * timer and bag count (RunScene) are wooden plaques (hudPlaque.ts, A15) on one
 * centre line, so the band reads as a single row.
 */
export const HUD_MARGIN = 16;
/** Room the top row takes; the player stays below it. */
export const HUD_BAND_HEIGHT = 64;
export const HUD_CENTRE_Y = HUD_BAND_HEIGHT / 2;
/** The run's bottom row: the signal meter and the detector's name. */
export const HUD_BOTTOM_HEIGHT = 40;
/** Space between things in the band. */
export const HUD_GAP = 12;
/** Height of the plaques and End run, outline included. Pause: ui/pauseButton.ts. */
export const HUD_PLAQUE_HEIGHT = 48;
