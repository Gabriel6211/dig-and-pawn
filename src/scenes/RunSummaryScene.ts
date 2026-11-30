import Phaser from 'phaser';
import { buildPlaceholderScreen } from './placeholderScreen';
import { SceneKey, type RunSummaryData } from './sceneKeys';
import { fadeTo } from './transition';

/** What you found on the run, before heading back to the shop. */
export class RunSummaryScene extends Phaser.Scene {
  private summary: RunSummaryData = { locationName: '?', itemsFound: 0 };

  constructor() {
    super(SceneKey.RunSummary);
  }

  init(data: Partial<RunSummaryData>): void {
    this.summary = {
      locationName: data.locationName ?? '?',
      itemsFound: data.itemsFound ?? 0,
    };
  }

  create(): void {
    buildPlaceholderScreen(this, {
      title: 'RUN SUMMARY',
      lines: [
        `Location: ${this.summary.locationName}`,
        `Items in bag: ${this.summary.itemsFound}`,
      ],
      buttons: [
        { label: 'Back to shop', onClick: () => fadeTo(this, SceneKey.Shop) },
      ],
      background: 0x2e2433,
    });
  }
}
