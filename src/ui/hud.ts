import { PIXEL_FONT_SIZE, TEXT_HEIGHT } from './pixelFont';

/**
 * The top band (A7): money and pause (UIScene, on every screen) and the run's
 * timer and bag count (RunScene) share one size and one centre line, so the
 * band reads as a single row.
 *
 * - Text is 2x the body size (28 px capitals), icons are drawn 4x (32 px).
 * - Everything is centred on HUD_CENTRE_Y, the middle of the run's dark band.
 */
export const HUD_MARGIN = 16;
/** The run's dark band behind the top row. */
export const HUD_BAND_HEIGHT = 64;
export const HUD_CENTRE_Y = HUD_BAND_HEIGHT / 2;
/** The run's bottom row: the signal meter and the detector's name. */
export const HUD_BOTTOM_HEIGHT = 40;
export const HUD_TEXT_SIZE = 2 * PIXEL_FONT_SIZE;
export const HUD_ICON_SCALE = 4;
/** Space between an icon and its number. */
export const HUD_ICON_GAP = 8;
/** Height of buttons in the band (End run). Pause: see ui/pauseButton.ts. */
export const HUD_BUTTON_SIZE = 44;

/**
 * Text's y is the top of its capitals, which are 2 * TEXT_HEIGHT tall at
 * HUD_TEXT_SIZE: this centres them on the band.
 */
export const HUD_TEXT_Y = HUD_CENTRE_Y - TEXT_HEIGHT;
/** The top of an 8x8 icon drawn 4x, centred on the band. */
export const HUD_ICON_Y = HUD_CENTRE_Y - (8 * HUD_ICON_SCALE) / 2;
