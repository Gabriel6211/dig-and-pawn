import Phaser from 'phaser';
import { buildPlaceholderScreen } from './placeholderScreen';
import { SceneKey } from './sceneKeys';
import { fadeTo } from './transition';

/** The hub: shelves, selling, haggling and upgrades will live here. */
export class ShopScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Shop);
  }

  create(): void {
    // The HUD overlay starts the first time we reach the shop and then stays
    // running on top of every scene that follows.
    if (!this.scene.isActive(SceneKey.UI)) this.scene.launch(SceneKey.UI);

    buildPlaceholderScreen(this, {
      title: 'PAWN SHOP',
      lines: ['Shelves, prices and upgrades will go here.'],
      buttons: [
        {
          label: 'Go detecting',
          onClick: () => fadeTo(this, SceneKey.LocationSelect),
        },
      ],
      background: 0x2a2320,
    });
  }
}
