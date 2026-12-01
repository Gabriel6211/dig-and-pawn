import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { loadPixelFont } from '../ui/pixelFont';
import { SceneKey } from './sceneKeys';

/**
 * First scene to run. Loads the save (or starts a new game) and what the
 * loading screen itself needs (the pixel font, so it can show text), then
 * hands over to Preload, which loads everything else.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot);
  }

  preload(): void {
    loadPixelFont(this.load);
  }

  create(): void {
    const status = gameStore.load();
    console.info(`[save] ${status}`);
    this.scene.start(SceneKey.Preload);
  }
}
