/**
 * Screen layout rules shared by every scene.
 *
 * The game area is at least MIN_WIDTH x MIN_HEIGHT game pixels but grows with
 * the window (see systems/scaling.ts). So:
 * - Put essential content inside the SAFE AREA: a MIN_WIDTH x MIN_HEIGHT box
 *   centred on the screen. It is always fully visible.
 * - Anchor HUD bits (money, timer, buttons) to screen edges or corners, e.g.
 *   "16 px from the right edge", so they stay in the corners on any size.
 * - Fill backgrounds to the full width/height so there are no empty strips.
 * - Re-run your layout when the scene gets a 'resize' event.
 */
export const MIN_WIDTH = 480;
export const MIN_HEIGHT = 270;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The centred MIN_WIDTH x MIN_HEIGHT box, in whole game pixels. */
export function safeArea(screenWidth: number, screenHeight: number): Rect {
  return {
    x: Math.floor((screenWidth - MIN_WIDTH) / 2),
    y: Math.floor((screenHeight - MIN_HEIGHT) / 2),
    width: MIN_WIDTH,
    height: MIN_HEIGHT,
  };
}
