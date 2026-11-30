import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { totalValue } from '../systems/runSummary';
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

    const { day, backroom } = gameStore.get();
    buildPlaceholderScreen(this, {
      title: 'PAWN SHOP',
      // Until C8 draws the backroom, two lines show that run finds arrived.
      lines: [
        `Day ${day}`,
        `Backroom: ${backroom.length} ${backroom.length === 1 ? 'item' : 'items'}, ~$${totalValue(backroom)}`,
      ],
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
