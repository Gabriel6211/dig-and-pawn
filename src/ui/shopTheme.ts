import Phaser from 'phaser';

/*
 * The shop screen redesign (owner's brief, made with Claude Design): its own
 * colours and the "pixel frame" used on its panels and buttons. The brief's
 * reference canvas is 1600x900; our design canvas is 960x540, so its numbers
 * are multiplied by 0.6 here.
 */

export const SHOP_THEME = {
  /** Behind the tray, under the panels. */
  tray: 0x10142a,
  /** Inside a panel. */
  panel: 0x1d2440,
  /** Darker boxes inside a panel (sell options, value row). */
  well: 0x141a30,
  /** Small secondary buttons and chips. */
  chip: 0x2b3458,
  /** Every frame's outer outline. */
  outline: 0x0a0d18,
  /** The line under the shop scene, above the tray. */
  trimDark: 0x0a0d18,
  trimGold: 0xc98a4a,
  wood: 0x6e3b2e,
  woodDark: 0x3a1912,
  ink: 0x1a0f0a,
  text: 0xf3e6c8,
  label: 0x9fa8c8,
  gold: 0xf5c542,
  primary: 0xf5b53a,
  primaryText: 0x2a160a,
  blue: 0x2f6fae,
} as const;

/**
 * Draws the brief's pixel frame (§6) into `g`: a solid outline around the
 * box, the fill, a light line along the inner top and a shadow along the
 * inner bottom. `line` is the outline's thickness in game pixels; the
 * highlight and shadow follow it. No rounded corners.
 */
export function pixelFrame(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: number,
  line = 2,
): Phaser.GameObjects.Graphics {
  const shadow = Math.round(line * 1.34);
  return g
    .fillStyle(SHOP_THEME.outline)
    .fillRect(x - line, y - line, width + 2 * line, height + 2 * line)
    .fillStyle(fill)
    .fillRect(x, y, width, height)
    .fillStyle(0xffffff, 0.14)
    .fillRect(x, y, width, line)
    .fillStyle(0x000000, 0.35)
    .fillRect(x, y + height - shadow, width, shadow)
    .fillStyle(0xffffff, 1);
}
