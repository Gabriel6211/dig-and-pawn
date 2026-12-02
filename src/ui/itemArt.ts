import Phaser from 'phaser';
import { ITEM_ICONS } from '../art/itemIcons';
import { PALETTE, type PixelMap } from '../art/palette';
import {
  FRAME_BORDER,
  FRAME_SIZE,
  legendaryShineFrames,
  rarityFrame,
} from '../art/rarityFrames';
import { gameStore } from '../systems/gameStore';
import type { ItemDef, Rarity } from '../types/items';

/** An item slot is a rarity frame with the icon inside: 28x28. */
export const ITEM_SLOT_SIZE = FRAME_SIZE;

/**
 * Whole-number scale to draw item slots at, for UI scale k (see uiScale in
 * scenes/layout.ts): 2x (56 px) in the 960x540 design, 3x, 4x... in bigger
 * windows. Pixel art is never scaled by a fraction, so it stays crisp.
 */
export function itemSlotScale(k = 1): number {
  // Rounded down, so a slot never outgrows the rest of the layout (px(56, k)).
  return Math.max(2, Math.floor(2 * k));
}

const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const SHINE_ANIM = 'frame-legendary-shine';
/** Shine sweep speed, and the pause between sweeps. */
const SHINE_FPS = 30;
const SHINE_PAUSE_MS = 2500;

/** Texture key of a rarity's frame (docs/ART.md naming). */
export function frameKey(rarity: Rarity): string {
  return `frame-${rarity}`;
}

/** Makes texture `key` from a pixel map (src/art), once. */
export function generatePixelTexture(
  scene: Phaser.Scene,
  key: string,
  map: PixelMap,
): void {
  if (scene.textures.exists(key)) return;
  scene.textures.generate(key, {
    data: [...map],
    pixelWidth: 1,
    // Phaser's type only lists hex-digit keys, but any character works.
    palette: PALETTE as unknown as Phaser.Types.Create.Palette,
  });
}

/**
 * Turns the pixel maps in src/art into textures: one `item-<id>` per item
 * icon and one `frame-<rarity>` per rarity, plus the legendary shine
 * animation. A texture is an image held by the graphics card that sprites
 * draw from; making them once here means every scene can use them by key.
 * Call once, before any scene shows an item (BootScene does).
 */
export function registerItemArt(scene: Phaser.Scene): void {
  for (const [key, map] of Object.entries(ITEM_ICONS)) {
    generatePixelTexture(scene, key, map);
  }
  for (const rarity of RARITIES) {
    generatePixelTexture(scene, frameKey(rarity), rarityFrame(rarity));
  }
  if (scene.anims.exists(SHINE_ANIM)) return;
  const shine = legendaryShineFrames().map((map, i) => {
    const key = `${SHINE_ANIM}-${i}`;
    generatePixelTexture(scene, key, map);
    return { key };
  });
  scene.anims.create({
    key: SHINE_ANIM,
    // Ends on the plain frame, which stays up during the pause.
    frames: [...shine, { key: frameKey('legendary') }],
    frameRate: SHINE_FPS,
    repeat: -1,
    repeatDelay: SHINE_PAUSE_MS,
  });
}

/**
 * One item in its rarity frame, 28x28 with the top-left at (x, y). Show an
 * item with setItem(def), or nothing with setItem(null). Draw the slot's
 * background behind it; the frame's inside and corners are transparent.
 * Legendary frames shine unless "reduce motion" is on.
 */
export class ItemSlot extends Phaser.GameObjects.Container {
  private readonly frameSprite: Phaser.GameObjects.Sprite;
  private readonly icon: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    this.icon = scene.make
      .image({ x: FRAME_BORDER, y: FRAME_BORDER }, false)
      .setOrigin(0);
    this.frameSprite = scene.make
      .sprite({ key: frameKey('common') }, false)
      .setOrigin(0);
    this.add([this.icon, this.frameSprite]);
    this.setVisible(false);
    scene.add.existing(this);
  }

  setItem(def: ItemDef | null): this {
    if (!def) {
      this.frameSprite.stop();
      return this.setVisible(false);
    }
    this.icon.setTexture(def.sprite);
    const shine =
      def.rarity === 'legendary' && !gameStore.get().settings.reduceMotion;
    if (shine) {
      this.frameSprite.play(SHINE_ANIM, true);
    } else {
      this.frameSprite.stop();
      this.frameSprite.setTexture(frameKey(def.rarity));
    }
    return this.setVisible(true);
  }
}
