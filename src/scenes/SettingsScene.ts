import Phaser from 'phaser';
import {
  stepVolume,
  volumeLabel,
  type AudioChannel,
} from '../systems/audioSettings';
import { gameStore } from '../systems/gameStore';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { SHOP_THEME } from '../ui/shopTheme';
import { fontSize, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type SettingsData } from './sceneKeys';

// Sizes in pixels of the 960x540 design, scaled by the UI scale k (layout.ts).
const PANEL_WIDTH = 840;
const PANEL_HEIGHT = 408;
/** The volume bar: one square per 10%. */
const PIP = 12;
const PIP_GAP = 4;
const PIPS = 10;
const SMALL_BUTTON = 36;
const WIDE_BUTTON = 256;
/** Centre of the left half's buttons. */
const LEFT_CENTRE = 220;
/** The controls list on the right: names, then keys. */
const CONTROLS_X = 472;
const CONTROLS_KEYS_X = 580;

/** The controls, for reading only (changing them would be its own task). */
const CONTROLS: readonly (readonly [string, string])[] = [
  ['Move', 'WASD or arrows'],
  ['Dig', 'Space or click'],
  ['Bag', 'Tab or I'],
  ['End run', 'Esc'],
  ['Mute', 'M (on a run)'],
  ['Pause', 'P'],
  ['Menus', 'Arrows, Enter'],
];

/**
 * The settings screen (R1), opened from the title or the pause menu: volumes,
 * mute, reduce motion (A10), fullscreen and the controls. Everything but
 * fullscreen is kept in GameState.settings; browsers only allow fullscreen
 * right after a click or key press, so it can't be restored on load.
 *
 * Opening it from Pause replaces the Pause scene, so it holds on to the list
 * of scenes Pause stopped and hands it back.
 */
export class SettingsScene extends Phaser.Scene {
  private from!: SettingsData;
  private bars!: Record<AudioChannel, Phaser.GameObjects.Graphics>;
  private labels!: Record<AudioChannel, Phaser.GameObjects.BitmapText>;
  private muteButton!: Button;
  private motionButton!: Button;
  private fullscreenButton!: Button;
  /** UI scale (see uiScale in layout.ts); rebuilt when it changes. */
  private k = 1;

  constructor() {
    super(SceneKey.Settings);
  }

  init(data: SettingsData): void {
    this.from = data;
  }

  create(): void {
    const k = uiScale(this.scale.width, this.scale.height);
    this.k = k;
    /** A design length at this UI scale. */
    const s = (n: number) => px(n, k);
    const panelWidth = s(PANEL_WIDTH);
    const panelHeight = s(PANEL_HEIGHT);
    // Solid, and it catches clicks so they don't reach the HUD below.
    const back = this.add.rectangle(0, 0, 1, 1, SHOP_THEME.tray).setOrigin(0);
    back.setInteractive();
    const panel = this.add.container();
    panel.add(new Panel(this, 0, 0, panelWidth, panelHeight, 'panel', k));
    const text = (
      x: number,
      y: number,
      value: string,
      tint: number = COLORS.text,
    ) => {
      const label = this.add
        .bitmapText(s(x), s(y), PIXEL_FONT, value, fontSize(8, k))
        .setTint(tint);
      panel.add(label);
      return label;
    };
    const title = text(0, 20, 'SETTINGS', COLORS.gold);
    title.x = Math.floor((panelWidth - title.width) / 2);

    const button = (
      x: number,
      y: number,
      label: string,
      width: number,
      onClick: () => void,
    ) => {
      const b = new Button(this, s(x), s(y), {
        label,
        width: s(width),
        height: s(SMALL_BUTTON),
        fontSize: fontSize(8, k),
        k,
        onClick,
      });
      panel.add(b);
      return b;
    };

    // One row per channel: name, −, a bar of squares, +, the percentage.
    const rows: [AudioChannel, string, number][] = [
      ['music', 'Music', 80],
      ['sfx', 'Effects', 132],
    ];
    const buttons: Button[] = [];
    const bars = {} as Record<AudioChannel, Phaser.GameObjects.Graphics>;
    const labels = {} as Record<AudioChannel, Phaser.GameObjects.BitmapText>;
    for (const [channel, name, y] of rows) {
      text(24, y - 8, name);
      buttons.push(
        button(128, y, '-', SMALL_BUTTON, () => this.change(channel, -1)),
      );
      bars[channel] = this.add.graphics({ x: s(156), y: s(y - PIP / 2) });
      panel.add(bars[channel]);
      buttons.push(
        button(336, y, '+', SMALL_BUTTON, () => this.change(channel, 1)),
      );
      labels[channel] = text(364, y - 8, '');
    }
    this.bars = bars;
    this.labels = labels;

    this.muteButton = button(LEFT_CENTRE, 188, '', WIDE_BUTTON, () =>
      this.toggleMute(),
    );
    this.motionButton = button(LEFT_CENTRE, 236, '', WIDE_BUTTON, () =>
      this.toggleMotion(),
    );
    this.fullscreenButton = button(LEFT_CENTRE, 284, '', WIDE_BUTTON, () =>
      this.toggleFullscreen(),
    );
    const done = button(PANEL_WIDTH / 2, 360, 'Back', WIDE_BUTTON, () =>
      this.close(),
    );
    buttons.push(
      this.muteButton,
      this.motionButton,
      this.fullscreenButton,
      done,
    );
    new Menu(this, buttons);

    text(CONTROLS_X, 72, 'CONTROLS', COLORS.gold);
    CONTROLS.forEach(([name, keys], i) => {
      const y = 108 + i * 28;
      text(CONTROLS_X, y, name, COLORS.textDim);
      text(CONTROLS_KEYS_X, y, keys);
    });

    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-ESC', (event: KeyboardEvent) => {
      if (!event.repeat) this.close();
    });
    keyboard?.on('keydown-M', (event: KeyboardEvent) => {
      if (!event.repeat) this.toggleMute();
    });

    // Esc leaves fullscreen without asking us, so follow the browser.
    const onFullscreen = () => this.show();
    document.addEventListener('fullscreenchange', onFullscreen);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('fullscreenchange', onFullscreen);
      gameStore.save();
    });

    this.show();
    onLayout(this, (width, height) => {
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        this.scene.restart(this.from);
        return;
      }
      back.setSize(width, height);
      const safe = safeArea(width, height, this.k);
      panel.setPosition(
        safe.x + Math.floor((safe.width - panelWidth) / 2),
        safe.y + Math.floor((safe.height - panelHeight) / 2),
      );
    });
  }

  private close(): void {
    const { returnTo, pausedKeys } = this.from;
    this.scene.start(returnTo, { pausedKeys });
  }

  private change(channel: AudioChannel, direction: 1 | -1): void {
    gameStore.update((state) => {
      const key = channel === 'music' ? 'musicVolume' : 'sfxVolume';
      state.settings[key] = stepVolume(state.settings[key], direction);
      // Turning a volume up means you want to hear it.
      if (direction > 0) state.settings.muted = false;
    });
    this.show();
  }

  private toggleMute(): void {
    gameStore.update((state) => {
      state.settings.muted = !state.settings.muted;
    });
    this.show();
  }

  private toggleMotion(): void {
    gameStore.update((state) => {
      state.settings.reduceMotion = !state.settings.reduceMotion;
    });
    this.show();
  }

  private toggleFullscreen(): void {
    const result = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    result.catch((error: unknown) =>
      console.warn('[settings] fullscreen refused', error),
    );
  }

  /** Redraws the bars, percentages and labels from the settings. */
  private show(): void {
    const { settings } = gameStore.get();
    const volumes: Record<AudioChannel, number> = {
      music: settings.musicVolume,
      sfx: settings.sfxVolume,
    };
    const pip = px(PIP, this.k);
    const step = px(PIP + PIP_GAP, this.k);
    for (const channel of ['music', 'sfx'] as const) {
      const filled = Math.round(volumes[channel] * PIPS);
      const g = this.bars[channel].clear();
      for (let i = 0; i < PIPS; i++) {
        const colour =
          i >= filled
            ? COLORS.barEmpty
            : settings.muted
              ? COLORS.textDim
              : COLORS.barFull;
        g.fillStyle(colour).fillRect(i * step, 0, pip, pip);
      }
      this.labels[channel]
        .setText(volumeLabel(volumes[channel]))
        .setTint(settings.muted ? COLORS.textDim : COLORS.text);
    }
    this.muteButton
      .setLabel(settings.muted ? 'Sound: muted' : 'Sound: on')
      .setLabelTint(settings.muted ? COLORS.danger : COLORS.text);
    this.motionButton.setLabel(
      settings.reduceMotion ? 'Motion: reduced' : 'Motion: full',
    );
    this.fullscreenButton
      .setLabel(
        document.fullscreenElement ? 'Fullscreen: on' : 'Fullscreen: off',
      )
      .setEnabled(document.fullscreenEnabled);
  }
}
