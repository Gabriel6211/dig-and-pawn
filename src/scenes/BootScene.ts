import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { registerPixelFont } from '../ui/pixelFont';
import { SceneKey } from './sceneKeys';

/**
 * First scene to run. Loads the save (or starts a new game) and sets up what
 * the loading screen itself needs (the pixel font, so it can show text), then
 * hands over to Preload.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot);
  }

  create(): void {
    const status = gameStore.load();
    console.info(`[save] ${status}`);
    registerPixelFont(this);
    this.scene.start(SceneKey.Preload);
  }
}
