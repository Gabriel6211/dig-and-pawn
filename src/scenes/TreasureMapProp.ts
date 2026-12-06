import type Phaser from 'phaser';
import { t } from '../i18n';
import { MAP_WALL, MAP_WALL_SIZE } from '../data/treasureMap';
import { ShopProp, type ShopPropOptions } from './ShopProp';

/**
 * Grandpa's treasure map on the shop wall (P9), the owner's pixel art.
 * Opens the map panel with the pieces found and his notes.
 */
export class TreasureMapProp extends ShopProp {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    options: Omit<ShopPropOptions, 'name'>,
  ) {
    const art = {
      ...MAP_WALL_SIZE,
      rects: [],
      image: MAP_WALL.key,
      // Whole game pixels per art pixel, so the pixels stay square.
      scale: Math.max(1, Math.round(options.k)),
    };
    super(scene, x, y, art, {
      ...options,
      name: t('treasureMap.tooltip'),
      tipBelow: true,
    });
  }
}
