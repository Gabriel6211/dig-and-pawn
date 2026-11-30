import Phaser from 'phaser';
import { buildPlaceholderScreen } from './placeholderScreen';
import { SceneKey, type RunData, type RunSummaryData } from './sceneKeys';
import { fadeTo } from './transition';

/** The timed detecting run. For now it only shows where you are. */
export class RunScene extends Phaser.Scene {
  private runData: RunData = { locationName: 'Beach' };

  constructor() {
    super(SceneKey.Run);
  }

  /** init() runs before create() and receives the data passed to start(). */
  init(data: Partial<RunData>): void {
    this.runData = { locationName: data.locationName ?? 'Beach' };
  }

  create(): void {
    const { locationName } = this.runData;
    buildPlaceholderScreen(this, {
      title: 'DETECTING',
      lines: [
        `Location: ${locationName}`,
        'Walking, beeping and digging come later.',
      ],
      buttons: [
        {
          label: 'End run',
          onClick: () => {
            // Fake result so the summary has something to show.
            const result: RunSummaryData = {
              locationName,
              itemsFound: Phaser.Math.Between(0, 5),
            };
            fadeTo(this, SceneKey.RunSummary, result);
          },
        },
      ],
      background: 0x2b3322,
    });
  }
}
