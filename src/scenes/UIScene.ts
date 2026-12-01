import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { PIXEL_FONT } from '../ui/pixelFont';
import { togglePause } from './PauseScene';
import { fontSize, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';

const MARGIN = 16;
/** The pause button, a small square in the top-right corner. */
const PAUSE_SIZE = 32;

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

    // Pause (A8): the "II" button or P, on every screen from here on.
    const pause = new Button(this, 0, 0, {
      label: 'II',
      width: PAUSE_SIZE,
      height: PAUSE_SIZE,
      onClick: () => togglePause(this),
    });
    this.input.keyboard?.on('keydown-P', (event: KeyboardEvent) => {
      if (!event.repeat) togglePause(this);
    });

    // Anchored to the screen corners, not the safe area (see layout.ts).
    onLayout(this, (width, height) => {
      // Text grows in whole steps with the UI scale (see layout.ts).
      const size = fontSize(8, uiScale(width, height));
      money.setFontSize(size);
      hint.setFontSize(size);
      money.setPosition(MARGIN, MARGIN);
      pause.setPosition(
        width - MARGIN / 2 - PAUSE_SIZE / 2,
        MARGIN / 2 + PAUSE_SIZE / 2,
      );
      hint.setPosition(width - PAUSE_SIZE - MARGIN, MARGIN);
    });
  }
}
