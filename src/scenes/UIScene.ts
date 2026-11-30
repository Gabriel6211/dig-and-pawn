import Phaser from 'phaser';
import { COLORS } from '../ui/colors';
import { PIXEL_FONT } from '../ui/pixelFont';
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
    // Placeholder money; the economy task wires up the real value.
    const money = this.add
      .bitmapText(0, 0, PIXEL_FONT, '$0')
      .setTint(COLORS.gold);
    const hint = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'Tab / arrows + Enter also work')
      .setOrigin(1, 0) // measure from the right edge
      .setTint(COLORS.textDim);

    // Anchored to the screen corners, not the safe area (see layout.ts).
    onLayout(this, (width) => {
      money.setPosition(MARGIN, MARGIN);
      hint.setPosition(width - MARGIN, MARGIN);
    });
  }
}
