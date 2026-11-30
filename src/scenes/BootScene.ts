import Phaser from 'phaser';
import { registerPixelFont } from '../ui/pixelFont';
import { SceneKey } from './sceneKeys';

/**
 * First scene to run. Sets up what the loading screen itself needs (the pixel
 * font, so it can show text), then hands over to Preload. Later: read
 * settings and the save file here.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot);
  }

  create(): void {
    registerPixelFont(this);
    this.scene.start(SceneKey.Preload);
  }
}
