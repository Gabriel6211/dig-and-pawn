import Phaser from 'phaser';
import { COLORS } from '../ui/colors';
import { applyPixelCursor } from '../ui/cursor';
import { PIXEL_FONT } from '../ui/pixelFont';
import { loadUiKit } from '../ui/uiKit';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeTo } from './transition';

const BAR_WIDTH = 160;
const BAR_HEIGHT = 6;

/**
 * Loading screen. Phaser calls preload() first: queue every image, sound and
 * data file there with this.load.*, and the bar fills as they arrive. create()
 * runs once everything has loaded.
 *
 * Later tasks only add this.load.image(...) lines here. The bar is drawn flat
 * because the UI kit images are among the files it is waiting for.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Preload);
  }

  preload(): void {
    const bar = this.add.graphics();
    const label = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'Loading...')
      .setTint(COLORS.textDim);
    let progress = 0;

    const draw = () => {
      const x = Math.floor((this.scale.width - BAR_WIDTH) / 2);
      const y = Math.floor(this.scale.height / 2);
      bar.clear();
      bar.fillStyle(COLORS.barEmpty).fillRect(x, y, BAR_WIDTH, BAR_HEIGHT);
      bar
        .fillStyle(COLORS.barFull)
        .fillRect(x, y, Math.round(BAR_WIDTH * progress), BAR_HEIGHT);
      label.setPosition(x, y - 12);
    };

    // progress goes from 0 to 1 as files finish loading.
    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      progress = value;
      draw();
    });
    // With nothing queued the loader finishes without a progress event.
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      progress = 1;
      draw();
    });
    onLayout(this, draw);

    loadUiKit(this.load);
  }

  create(): void {
    applyPixelCursor(this.game);
    fadeTo(this, SceneKey.Shop);
  }
}
