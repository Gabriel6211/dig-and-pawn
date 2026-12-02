import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { applyPixelCursor } from '../ui/cursor';
import { registerItemArt } from '../ui/itemArt';
import { loadPixelFont, smoothFonts } from '../ui/pixelFont';
import { loadShopFonts } from '../ui/shopText';
import { registerUiKit } from '../ui/uiKit';
import { SceneKey } from './sceneKeys';
import { registerShopArt } from './ShopRoom';

/**
 * First scene to run. Loads the save (or starts a new game) and the pixel
 * font (the loading screen needs it to show text), makes the item icon,
 * rarity frame, UI kit and shop interior textures (drawn in code, src/art), then hands over
 * to Preload.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot);
  }

  /** The font is a file, so it loads before the loading screen needs it. */
  preload(): void {
    loadPixelFont(this.load);
    loadShopFonts(this.load);
  }

  create(): void {
    const status = gameStore.load();
    console.info(`[save] ${status}`);
    smoothFonts(this.textures);
    registerItemArt(this);
    registerUiKit(this);
    registerShopArt(this);
    applyPixelCursor(this.game);
    this.scene.start(SceneKey.Preload);
  }
}
