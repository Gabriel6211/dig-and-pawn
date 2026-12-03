import type Phaser from 'phaser';
import { px, uiScale } from '../scenes/layout';
import { Button } from './Button';
import { HUD_BAND_HEIGHT } from './hud';
import { SHOP_ICONS, SHOP_THEME } from './shopTheme';

/** Side of the pause button in the 960x540 design. */
const SIZE = 31.2;
const FILL = 0x1a2038;

/** The HUD's pause button size: the shop's, as long as it fits the top band. */
export function pauseButtonSize(width: number, height: number): number {
  return Math.min(px(SIZE, uiScale(width, height)), HUD_BAND_HEIGHT - 12);
}

/** The outline around the pause button and the plaques, outside their box. */
export function hudLine(width: number, height: number): number {
  return Math.max(2, px(2, uiScale(width, height)));
}

/**
 * The pause button, the same dark blue one on every screen (A15): the shop's
 * and the book's top rows and the HUD's corner.
 */
export function createPauseButton(
  scene: Phaser.Scene,
  size: number,
  k: number,
  onClick: () => void,
): Button {
  return new Button(scene, 0, 0, {
    label: '',
    width: size,
    height: size,
    k,
    onClick,
    flat: {
      fill: FILL,
      text: SHOP_THEME.text,
      pixelIcon: SHOP_ICONS.pause,
      iconPixel: Math.max(1, Math.round((size / SIZE) * 1.8)),
      padX: 0,
    },
  });
}
