import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { COLORS } from '../ui/colors';
import { PIXEL_FONT } from '../ui/pixelFont';
import { ICON_MONEY, ICON_SIZE } from '../ui/uiKit';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';

const MARGIN = 8;

/**
 * The HUD: an overlay scene that runs at the same time as the screen below it
 * and is drawn on top (it's last in the scene list in main.ts). Keeping the
 * HUD in its own scene means it doesn't fade or rebuild when the screen under
 * it changes. Its camera has no background, so the scene below shows through.
 */
export class UIScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.UI);
  }

  create(): void {
    const coin = this.add.image(0, 0, ICON_MONEY).setOrigin(0);
    const money = this.add.bitmapText(0, 0, PIXEL_FONT).setTint(COLORS.gold);
    const showMoney = () => money.setText(`$${gameStore.get().money}`);
    showMoney();
    // Redraw whenever the state changes; stop listening if the HUD closes.
    const unsubscribe = gameStore.subscribe(showMoney);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    const hint = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'Tab / arrows + Enter also work')
      .setOrigin(1, 0) // measure from the right edge
      .setTint(COLORS.textDim);

    // Anchored to the screen corners, not the safe area (see layout.ts).
    onLayout(this, (width) => {
      // The coin is 8 px tall and the capitals 7, so the coin sits 1 px
      // higher to line up with the text's top and bottom.
      coin.setPosition(MARGIN, MARGIN - 1);
      money.setPosition(MARGIN + ICON_SIZE + 3, MARGIN);
      hint.setPosition(width - MARGIN, MARGIN);
    });
  }
}
