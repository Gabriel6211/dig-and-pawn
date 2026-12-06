import type Phaser from 'phaser';
import { t } from '../i18n';
import { MAP_ART, treasureMapRects } from '../art/treasureMap';
import { ShopProp, type ShopPropOptions } from './ShopProp';

/**
 * Grandpa's treasure map on the shop wall (P9): the pieces found so far,
 * gaps for the rest. Opens the map panel with his notes.
 */
export class TreasureMapProp extends ShopProp {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    found: readonly boolean[],
    options: Omit<ShopPropOptions, 'name'>,
  ) {
    const art = {
      width: MAP_ART.width,
      height: MAP_ART.height,
      rects: treasureMapRects({ found }),
      scale: Math.max(1, Math.round(1.2 * options.k)),
    };
    super(scene, x, y, art, {
      ...options,
      name: t('treasureMap.tooltip'),
      tipBelow: true,
    });
  }
}
