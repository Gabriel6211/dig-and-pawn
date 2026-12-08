import type Phaser from 'phaser';
import { t } from '../i18n';
import {
  MAP_PIECE_SIZE,
  MAP_PIECES,
  MAP_WALL,
  MAP_WALL_SIZE,
} from '../data/treasureMap';
import { ShopProp, type ShopPropOptions } from './ShopProp';

/**
 * Grandpa's treasure map on the shop wall (P9), the owner's pixel art, with
 * only the pieces found. Opens the map panel with his notes.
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
      ...MAP_WALL_SIZE,
      rects: [],
      image: wallTexture(scene, found),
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

/**
 * The wall map with only the pieces found: the found pieces' shapes, shrunk
 * to the wall map's size, cut out of the whole wall map. Made once per set
 * of pieces found, then kept.
 */
function wallTexture(scene: Phaser.Scene, found: readonly boolean[]): string {
  const key = `${MAP_WALL.key}-${found.map((f) => (f ? 1 : 0)).join('')}`;
  if (scene.textures.exists(key)) return key;
  const { width, height } = MAP_WALL_SIZE;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return MAP_WALL.key;
  const ctx = texture.getContext();
  // Hard edges, like the rest of the pixel art.
  ctx.imageSmoothingEnabled = false;
  const image = (key: string) =>
    scene.textures.get(key).getSourceImage() as CanvasImageSource;
  MAP_PIECES.forEach(({ key: piece }, i) => {
    if (!found[i]) return;
    const { width: w, height: h } = MAP_PIECE_SIZE;
    ctx.drawImage(image(piece), 0, 0, w, h, 0, 0, width, height);
  });
  // Keep the wall map's own pixels only where a found piece is.
  ctx.globalCompositeOperation = 'source-in';
  ctx.drawImage(image(MAP_WALL.key), 0, 0);
  texture.refresh();
  return key;
}
