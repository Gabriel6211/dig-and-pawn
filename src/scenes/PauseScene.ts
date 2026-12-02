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
import { fontSize, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';

// Sizes in pixels of the 960x540 design, scaled by the UI scale k (layout.ts).
const PANEL_WIDTH = 440;
const PANEL_HEIGHT = 320;
/** The volume bar: one square per 10%. */
const PIP = 12;
const PIP_GAP = 4;
const PIPS = 10;
const SMALL_BUTTON = 36;
/** The Mute, Motion and Resume buttons. */
const WIDE_BUTTON = 256;

/**
 * The Pause overlay (A8): P or the HUD's pause button opens it on any screen.
 * Everything underneath stops (the run clock, the dig cursor, the shop day)
 * and the music keeps playing, so volume changes can be heard at once.
 *
 * How pausing works: a paused Phaser scene skips its update(), its timers,
 * tweens and physics, and gets no input, but is still drawn. So pausing every
 * running scene freezes the game exactly where it was. The HUD (UIScene)
 * keeps running so its pause button can close this again.
 *
 * Holds the Music / Effects volumes, Mute and Motion (A10's "reduce motion":
 * no screen shake or flashes) until R1 builds the settings screen. Changes are saved in GameState.settings at once.
 */
export class PauseScene extends Phaser.Scene {
  /** The scenes this pause stopped, resumed when it closes. */
  private paused: Phaser.Scene[] = [];
  private closing = false;
  private bars!: Record<AudioChannel, Phaser.GameObjects.Graphics>;
  private labels!: Record<AudioChannel, Phaser.GameObjects.BitmapText>;
  private muteButton!: Button;
  private motionButton!: Button;
  /** UI scale (see uiScale in layout.ts); the panel is rebuilt when it changes. */
  private k = 1;

  constructor() {
    super(SceneKey.Pause);
  }

  /**
   * `pausedKeys` is only passed when the overlay rebuilds itself for a new
   * UI scale: the scenes it paused are still paused, so it takes them over
   * instead of pausing again (a paused scene no longer counts as running).
   */
  init(data?: { pausedKeys?: string[] }): void {
    this.closing = false;
    if (data?.pausedKeys) {
      this.paused = data.pausedKeys.map((key) => this.scene.get(key));
      return;
    }
    this.paused = this.scene.manager
      .getScenes(true)
      .filter((s) => s !== this && s.scene.key !== SceneKey.UI);
    for (const scene of this.paused) scene.scene.pause();
  }

  create(): void {
    const k = uiScale(this.scale.width, this.scale.height);
    this.k = k;
    /** A design length at this UI scale. */
    const s = (n: number) => px(n, k);
    const panelWidth = s(PANEL_WIDTH);
    const panelHeight = s(PANEL_HEIGHT);
    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.6).setOrigin(0);
    // Catch clicks on the backdrop so they don't reach the HUD below.
    dim.setInteractive();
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
    const title = text(0, 20, 'PAUSED', COLORS.gold);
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
        k: k,
        onClick,
      });
      panel.add(b);
      return b;
    };

    // One row per channel: name, −, a bar of squares, +, the percentage.
    const rows: [AudioChannel, string, number][] = [
      ['music', 'Music', 72],
      ['sfx', 'Effects', 124],
    ];
    const buttons: Button[] = [];
    const bars = {} as Record<AudioChannel, Phaser.GameObjects.Graphics>;
    const labels = {} as Record<AudioChannel, Phaser.GameObjects.BitmapText>;
    for (const [channel, name, y] of rows) {
      text(24, y - 8, name);
      // x positions: name 24–106, − 110–146, bar 156–312, + 318–354, % 364–410.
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

    this.muteButton = button(PANEL_WIDTH / 2, 176, '', WIDE_BUTTON, () =>
      this.toggleMute(),
    );
    this.motionButton = button(PANEL_WIDTH / 2, 224, '', WIDE_BUTTON, () =>
      this.toggleMotion(),
    );
    const resume = button(PANEL_WIDTH / 2, 272, 'Resume', WIDE_BUTTON, () =>
      this.close(),
    );
    buttons.push(this.muteButton, this.motionButton, resume);
    new Menu(this, buttons);

    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-ESC', () => this.close());
    keyboard?.on('keydown-M', () => this.toggleMute());

    onLayout(this, (width, height) => {
      // A different UI scale needs every size redone: rebuild the panel,
      // handing over the scenes it paused so closing still resumes them.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        const pausedKeys = this.paused.map((scene) => scene.scene.key);
        this.scene.restart({ pausedKeys });
        return;
      }
      dim.setSize(width, height);
      const safe = safeArea(width, height, this.k);
      panel.setPosition(
        safe.x + Math.floor((safe.width - panelWidth) / 2),
        safe.y + Math.floor((safe.height - panelHeight) / 2),
      );
    });
    this.show();
  }

  /**
   * Closes the overlay. The paused scenes resume at the start of the NEXT
   * frame: by then Phaser has thrown away this frame's key presses, so the
   * Esc or Space that closed the pause can't also end the run or press a
   * button underneath.
   */
  close(): void {
    if (this.closing) return;
    this.closing = true;
    const paused = this.paused;
    this.paused = [];
    this.game.events.once(Phaser.Core.Events.PRE_STEP, () => {
      for (const scene of paused) {
        if (scene.scene.isPaused()) scene.scene.resume();
      }
    });
    this.scene.stop();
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

  /** Redraws the bars, percentages and the mute button from the settings. */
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
  }
}

/**
 * Opens the Pause overlay, or closes it if it's open (P and the pause button
 * in the HUD). Scene launch/stop take effect next frame, so a second call in
 * the same frame is harmless.
 */
export function togglePause(from: Phaser.Scene): void {
  if (from.scene.isActive(SceneKey.Pause)) {
    (from.scene.get(SceneKey.Pause) as PauseScene).close();
  } else {
    from.scene.launch(SceneKey.Pause);
  }
}
