import Phaser from 'phaser';
import { beepOutput, playSfx } from '../audio/audio';
import { Beeper } from '../audio/beeper';
import { DETECTORS } from '../data/detectors';
import { detectorVoice } from '../data/sounds';
import { channelVolume } from '../systems/audioSettings';
import {
  buyDetector,
  detectorBuyProblem,
  equipDetector,
} from '../systems/detectors';
import { gameStore } from '../systems/gameStore';
import type { DetectorDef } from '../types/detectors';
import { Button } from '../ui/Button';
import { makeClickable } from '../ui/clickable';
import { COLORS, paletteColor } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { fontSize, MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type MapData } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

const BACKGROUND = paletteColor('1');
// Layout in the 960x540 design (F8); px() scales it by the UI scale k.
const ROW_TOP = 60;
const ROW_HEIGHT = 100;
/** Space between the lines of text inside a row. */
const LINE = 20;
/** The line under the title starts here or further right. */
const LEGEND_LEFT = 184;
const ROW_LEFT = 24;
const ROW_WIDTH = MIN_WIDTH - 2 * ROW_LEFT;
const BUTTON_X = MIN_WIDTH - ROW_LEFT - 112;
const BUTTON_Y = 504;
/** Ranges are shown in metres: one 32 px tile (F8) counts as 1 m. */
const PX_PER_METRE = 32;

/** The parts of one detector's row that change when money or gear changes. */
interface Row {
  detector: DetectorDef;
  name: Phaser.GameObjects.BitmapText;
  button: Button;
}

/**
 * Detectors (P2): every detector model with its stats. Buy one (it's
 * equipped at once) or equip one you own. Opened from the Shop or the location
 * map (P5), returns to where it came from.
 * Buying or equipping plays one beep in that detector's voice, so you can
 * hear the difference before a run.
 */
export class DetectorsScene extends Phaser.Scene {
  private rows: Row[] = [];
  /** UI scale (F8): how many times the 960x540 design fits the window. */
  private k = 1;
  /** Set when the location map opened this screen: go back there. */
  private mapLocationId?: string;

  constructor() {
    super(SceneKey.Detectors);
  }

  /** Phaser reuses this object every time the screen opens, so reset here. */
  init(data?: MapData): void {
    this.mapLocationId = data?.mapLocationId;
  }

  create(): void {
    this.rows = [];
    this.k = uiScale(this.scale.width, this.scale.height);
    const p = (length: number) => px(length, this.k);
    this.cameras.main.setBackgroundColor(BACKGROUND);
    const content = this.add.container();

    const title = this.text(0, 12, 'DETECTORS', COLORS.gold);
    title.x = Math.floor((p(MIN_WIDTH) - title.width) / 2);
    const legend = this.text(
      0,
      38,
      'Deeper targets hold rarer finds. More range finds them sooner.',
      COLORS.textDim,
    );
    // Centred, but clear of the money in the top left corner.
    legend.x = Math.max(
      p(LEGEND_LEFT),
      Math.floor((p(MIN_WIDTH) - legend.width) / 2),
    );
    content.add([title, legend]);

    DETECTORS.forEach((detector, i) => {
      const y = ROW_TOP + i * ROW_HEIGHT;
      const well = new Panel(
        this,
        p(ROW_LEFT),
        p(y),
        p(ROW_WIDTH),
        p(ROW_HEIGHT - 8),
        'inset',
        this.k,
      );
      const x = ROW_LEFT + 12;
      const name = this.text(x, y + 8, detector.name, COLORS.text);
      const lines = [
        this.text(x, y + 8 + LINE, detector.description, COLORS.textDim),
        this.text(x, y + 8 + 2 * LINE, statsLine(detector), COLORS.text),
        this.text(x, y + 8 + 3 * LINE, featureLine(detector), COLORS.textDim),
      ];
      const button = new Button(
        this,
        p(BUTTON_X),
        p(y + (ROW_HEIGHT - 8) / 2),
        {
          label: '',
          width: p(192),
          height: p(32),
          fontSize: fontSize(8, this.k),
          onClick: () => this.choose(detector),
        },
      );
      // The button is never greyed out, but a click can still do nothing.
      makeClickable(button, { when: () => this.canChoose(detector) });
      content.add([well, name, ...lines, button]);
      this.rows.push({ detector, name, button });
    });

    const back = new Button(this, p(128), p(BUTTON_Y), {
      label: this.mapLocationId ? 'Back to map' : 'Back to shop',
      width: p(224),
      height: p(32),
      fontSize: fontSize(8, this.k),
      onClick: () => this.leave(),
    });
    const note = this.text(
      264,
      BUTTON_Y - 8,
      'Deeper Coil and Batteries add to any detector.',
      COLORS.textDim,
    );
    content.add([back, note]);
    new Menu(this, [...this.rows.map((r) => r.button), back]);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') this.leave();
      };
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }

    // Money can change while this is open (F9 debug panel): keep buttons right.
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
    this.redraw();
    onLayout(this, (width, height) => {
      // A different UI scale means different sizes: rebuild the screen.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        this.scene.restart(this.mapData);
        return;
      }
      const safe = safeArea(width, height, this.k);
      content.setPosition(safe.x, safe.y);
    });
    fadeIn(this);
  }

  private get mapData(): MapData {
    return { mapLocationId: this.mapLocationId };
  }

  /** Whether a click buys or equips it: not equipped yet, and owned or affordable. */
  private canChoose({ id }: DetectorDef): boolean {
    const state = gameStore.get();
    if (state.equippedDetectorId === id) return false;
    return (
      state.ownedDetectorIds.includes(id) ||
      detectorBuyProblem(state, id) === null
    );
  }

  private leave(): void {
    if (this.mapLocationId) {
      fadeTo(this, SceneKey.LocationSelect, this.mapData);
    } else fadeTo(this, SceneKey.Shop);
  }

  /** Buy it, or equip it if it's already owned. */
  private choose(detector: DetectorDef): void {
    const state = gameStore.get();
    if (state.equippedDetectorId === detector.id) return;
    if (state.ownedDetectorIds.includes(detector.id)) {
      gameStore.update((s) => {
        equipDetector(s, detector.id);
      });
    } else {
      let bought = false;
      gameStore.update((s) => {
        bought = buyDetector(s, detector.id) === null;
      });
      if (!bought) return; // the red price already says why
      playSfx('upgradeBought');
    }
    this.previewBeep(detector.id);
  }

  /** One beep in the detector's voice, at a medium signal. */
  private previewBeep(detectorId: string): void {
    const output = beepOutput();
    if (!output) return;
    const beeper = new Beeper(output, detectorVoice(detectorId), () =>
      channelVolume(gameStore.get().settings, 'sfx'),
    );
    beeper.update(0.6, performance.now());
  }

  /** Each row's button and highlight from the current money and gear. */
  private redraw(): void {
    const state = gameStore.get();
    for (const { detector, name, button } of this.rows) {
      const equipped = state.equippedDetectorId === detector.id;
      const owned = state.ownedDetectorIds.includes(detector.id);
      name.setTint(equipped ? COLORS.gold : COLORS.text);
      if (equipped) {
        button.setLabel('Equipped').setLabelTint(COLORS.gold);
      } else if (owned) {
        button.setLabel('Equip').setLabelTint(COLORS.text);
      } else {
        button
          .setLabel(`Buy $${detector.cost}`)
          .setLabelTint(
            state.money >= detector.cost ? COLORS.barFull : COLORS.danger,
          );
      }
    }
  }

  /** Text at design coordinates (960x540) scaled by k; size 8 = body, 16 = heading. */
  private text(
    x: number,
    y: number,
    text: string,
    tint: number,
    size = 8,
  ): Phaser.GameObjects.BitmapText {
    return this.add
      .bitmapText(
        px(x, this.k),
        px(y, this.k),
        PIXEL_FONT,
        text,
        fontSize(size, this.k),
      )
      .setTint(tint);
  }
}

/** Range, depth and battery in plain words, e.g. "Hears 6 m around you". */
function statsLine(detector: DetectorDef): string {
  return [
    `Hears ${detector.radiusPx / PX_PER_METRE} m around you`,
    `Reaches ${detector.maxDepthCm} cm deep`,
    `${detector.runSeconds} s per run`,
  ].join('  ');
}

/** The detector's features, or that it has none. */
function featureLine(detector: DetectorDef): string {
  const features = [
    detector.discrimination ? 'Discrimination (no junk beeps)' : '',
    detector.targetId ? 'Target ID (names the metal)' : '',
  ].filter(Boolean);
  return features.length > 0 ? features.join(' + ') : 'No extra features';
}
