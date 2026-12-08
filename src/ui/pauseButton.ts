import type Phaser from 'phaser';
import { Button } from './Button';
import { PAUSE_DESIGN_SIZE as SIZE } from './hud';
import { SHOP_ICONS, SHOP_THEME } from './shopTheme';

const FILL = 0x1a2038;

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
