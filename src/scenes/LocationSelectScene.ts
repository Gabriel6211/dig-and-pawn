import Phaser from 'phaser';
import { paletteColor } from '../ui/colors';
import { buildPlaceholderScreen } from './placeholderScreen';
import { SceneKey, type RunData } from './sceneKeys';
import { fadeTo } from './transition';

/** Pick where to go detecting. Real locations come from src/data later. */
export class LocationSelectScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.LocationSelect);
  }

  create(): void {
    const beach: RunData = { locationId: 'beach' };
    buildPlaceholderScreen(this, {
      title: 'CHOOSE A LOCATION',
      lines: ['Parks, fields and ruins unlock later.'],
      buttons: [
        { label: 'Beach', onClick: () => fadeTo(this, SceneKey.Run, beach) },
        { label: 'Back', onClick: () => fadeTo(this, SceneKey.Shop) },
      ],
      background: paletteColor('h'),
    });
  }
}
