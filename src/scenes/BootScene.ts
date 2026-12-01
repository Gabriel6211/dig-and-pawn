import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { registerItemArt } from '../ui/itemArt';
import { registerPixelFont } from '../ui/pixelFont';
import { registerPlayerArt } from '../ui/playerArt';
import { SceneKey } from './sceneKeys';

/**
 * First scene to run. Loads the save (or starts a new game) and sets up what
 * the loading screen itself needs (the pixel font, so it can show text), makes
 * the item icon, rarity frame and player textures (drawn in code, src/art),
 * then hands over to Preload.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot);
  }

  create(): void {
    const status = gameStore.load();
    console.info(`[save] ${status}`);
    registerPixelFont(this);
    registerItemArt(this);
    registerPlayerArt(this);
    this.scene.start(SceneKey.Preload);
  }
}
