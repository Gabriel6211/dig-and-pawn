import Phaser from 'phaser';
import type { SpriteSheetKey } from '../data/spriteSheets';
import { spriteOrigin } from '../systems/spriteSheets';

/**
 * Adds a sprite from an Aseprite sheet (loaded in PreloadScene) with the
 * right origin for its kind, and turns the sheet's animation tags into
 * animations. Pass `tag` to start one playing, looping.
 *
 * The animations belong to this sprite only, so two sheets can both have a
 * "walk-left" tag without clashing.
 */
export function addAsepriteSprite(
  scene: Phaser.Scene,
  x: number,
  y: number,
  key: SpriteSheetKey,
  tag?: string,
): Phaser.GameObjects.Sprite {
  const origin = spriteOrigin(key);
  const sprite = scene.add.sprite(x, y, key).setOrigin(origin.x, origin.y);
  sprite.anims.createFromAseprite(key);
  if (tag) sprite.play({ key: tag, repeat: -1 });
  return sprite;
}
