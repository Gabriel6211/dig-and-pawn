import Phaser from 'phaser';
import { t } from '../i18n';
import { initAudio } from '../audio/audio';
import { CHARACTERS } from '../data/characters';
import { LOCATIONS } from '../data/locations';
import {
  MAP_ANIMATIONS,
  MAP_BACKGROUND,
  MAP_PATH,
  MAP_PINS,
  placeArt,
} from '../data/locationMap';
import { MAPS } from '../data/maps';
import { MUSIC } from '../data/sounds';
import { SPRITE_PATH, SPRITE_SHEETS } from '../data/spriteSheets';
import { MAP_PIECES, MAP_WALL, TREASURE_MAP_PATH } from '../data/treasureMap';
import { COLORS } from '../ui/colors';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeTo } from './transition';

const BAR_WIDTH = 320;
const BAR_HEIGHT = 16;
/** The green fill sits inside the well's 2 px rim. */
const BAR_INSET = 2;

/**
 * Loading screen. Phaser calls preload() first: queue every image, sound and
 * data file there with this.load.*, and the bar fills as they arrive. create()
 * runs once everything has loaded.
 *
 * Queued so far: the music (A8). Phaser picks the first file in each list the
 * browser can play (.ogg, else .mp3). Sound effects aren't files: create()
 * renders them (see src/audio/audio.ts). Also every sprite sheet listed in
 * data/spriteSheets.ts (A2), and every run map in data/maps.ts; adding
 * one there is enough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Preload);
  }

  preload(): void {
    for (const [key, track] of Object.entries(MUSIC)) {
      this.load.audio(key, track.files);
    }

    const well = new Panel(this, 0, 0, BAR_WIDTH, BAR_HEIGHT, 'inset');
    const bar = this.add.graphics();
    const label = this.add
      .bitmapText(0, 0, PIXEL_FONT, t('loading'))
      .setTint(COLORS.textDim);
    let progress = 0;

    const draw = () => {
      const x = Math.floor((this.scale.width - BAR_WIDTH) / 2);
      const y = Math.floor(this.scale.height / 2);
      const inner = BAR_WIDTH - 2 * BAR_INSET;
      well.setPosition(x, y);
      bar.clear();
      bar
        .fillStyle(COLORS.barFull)
        .fillRect(
          x + BAR_INSET,
          y + BAR_INSET,
          Math.round(inner * progress),
          BAR_HEIGHT - 2 * BAR_INSET,
        );
      label.setPosition(x, y - 28);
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

    // Run maps: the picture, its shapes (Tiled's JSON), any props atlas and
    // any moving strip.
    for (const map of Object.values(MAPS)) {
      this.load.json(map.key, map.file);
      this.load.image(map.imageKey, map.image);
      if (map.props) {
        this.load.atlas(map.props.key, map.props.image, map.props.atlas);
      }
      if (map.strip) {
        const { key, files, frameWidth, frameHeight, spacing } = map.strip;
        files.forEach((file, i) =>
          this.load.spritesheet(`${key}-${i}`, file, {
            frameWidth,
            frameHeight,
            spacing,
          }),
        );
      }
    }

    // The location select map (P5).
    const mapImages = [
      MAP_BACKGROUND,
      ...Object.values(MAP_PINS),
      ...LOCATIONS.flatMap((l) => [
        placeArt(l.id, false),
        placeArt(l.id, true),
      ]),
    ];
    for (const { key, file } of mapImages) {
      this.load.image(key, MAP_PATH + file);
    }
    for (const anim of MAP_ANIMATIONS) {
      this.load.spritesheet(anim.key, MAP_PATH + anim.file, {
        frameWidth: anim.frameWidth,
        frameHeight: anim.frameHeight,
      });
    }

    // Grandpa's treasure map (P9).
    for (const { key, file } of [...MAP_PIECES, MAP_WALL]) {
      this.load.image(key, TREASURE_MAP_PATH + file);
    }

    for (const { keeper, keeperFile } of Object.values(CHARACTERS)) {
      this.load.image(keeper, keeperFile);
    }

    // Each sheet is a PNG plus Aseprite's JSON (frames and animation tags).
    for (const key of SPRITE_SHEETS) {
      this.load.aseprite(
        key,
        `${SPRITE_PATH}${key}.png`,
        `${SPRITE_PATH}${key}.json`,
      );
    }
  }

  create(): void {
    initAudio(this.game);
    fadeTo(this, SceneKey.Title);
  }
}
