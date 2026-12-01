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
import { PIXEL_FONT } from '../ui/pixelFont';
import { safeArea } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';

const PANEL_WIDTH = 220;
const PANEL_HEIGHT = 136;
const PANEL = 0x1d2328;
const PANEL_BORDER = 0x3a4a52;
/** The volume bar: one square per 10%. */
const PIP = 6;
const PIP_GAP = 2;
const PIPS = 10;
const SMALL_BUTTON = 18;

/**
 * The Pause overlay (A8): P or the HUD's "II" button opens it on any screen.
 * Everything underneath stops (the run clock, the dig cursor, the shop day)
 * and the music keeps playing, so volume changes can be heard at once.
 *
 * How pausing works: a paused Phaser scene skips its update(), its timers,
 * tweens and physics, and gets no input, but is still drawn. So pausing every
 * running scene freezes the game exactly where it was. The HUD (UIScene)
 * keeps running so its "II" button can close this again.
 *
 * Holds the Music / Effects volumes and Mute until R1 builds the settings
 * screen. Changes are saved in GameState.settings at once.
 */
export class PauseScene extends Phaser.Scene {
  /** The scenes this pause stopped, resumed when it closes. */
  private paused: Phaser.Scene[] = [];
  private closing = false;
  private bars!: Record<AudioChannel, Phaser.GameObjects.Graphics>;
  private labels!: Record<AudioChannel, Phaser.GameObjects.BitmapText>;
  private muteButton!: Button;

  constructor() {
    super(SceneKey.Pause);
  }

  init(): void {
    this.closing = false;
    this.paused = this.scene.manager
      .getScenes(true)
      .filter((s) => s !== this && s.scene.key !== SceneKey.UI);
    for (const scene of this.paused) scene.scene.pause();
  }

  create(): void {
    const dim = this.add.rectangle(0, 0, 1, 1, 0x000000, 0.6).setOrigin(0);
    // Catch clicks on the backdrop so they don't reach the HUD below.
    dim.setInteractive();
    const panel = this.add.container();
    panel.add(
      this.add
        .rectangle(0, 0, PANEL_WIDTH, PANEL_HEIGHT, PANEL)
        .setOrigin(0)
        .setStrokeStyle(1, PANEL_BORDER),
    );
    const text = (
      x: number,
      y: number,
      value: string,
      tint: number = COLORS.text,
    ) => {
      const label = this.add.bitmapText(x, y, PIXEL_FONT, value).setTint(tint);
      panel.add(label);
      return label;
    };
    const title = text(0, 10, 'PAUSED', COLORS.gold);
    title.x = Math.floor((PANEL_WIDTH - title.width) / 2);

    const button = (
      x: number,
      y: number,
      label: string,
      width: number,
      onClick: () => void,
    ) => {
      const b = new Button(this, x, y, {
        label,
        width,
        height: SMALL_BUTTON,
        onClick,
      });
      panel.add(b);
      return b;
    };

    // One row per channel: name, −, a bar of squares, +, the percentage.
    const rows: [AudioChannel, string, number][] = [
      ['music', 'Music', 36],
      ['sfx', 'Effects', 62],
    ];
    const buttons: Button[] = [];
    const bars = {} as Record<AudioChannel, Phaser.GameObjects.Graphics>;
    const labels = {} as Record<AudioChannel, Phaser.GameObjects.BitmapText>;
    for (const [channel, name, y] of rows) {
      text(12, y - 4, name);
      // x positions: name 12–53, − 55–73, bar 78–155, + 159–177, % 182–205.
      buttons.push(
        button(64, y, '-', SMALL_BUTTON, () => this.change(channel, -1)),
      );
      bars[channel] = this.add.graphics({ x: 78, y: y - PIP / 2 });
      panel.add(bars[channel]);
      buttons.push(
        button(168, y, '+', SMALL_BUTTON, () => this.change(channel, 1)),
      );
      labels[channel] = text(182, y - 4, '');
    }
    this.bars = bars;
    this.labels = labels;

    this.muteButton = button(PANEL_WIDTH / 2, 88, '', 128, () =>
      this.toggleMute(),
    );
    const resume = button(PANEL_WIDTH / 2, 112, 'Resume (P / Esc)', 128, () =>
      this.close(),
    );
    buttons.push(this.muteButton, resume);
    new Menu(this, buttons);

    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-ESC', () => this.close());
    keyboard?.on('keydown-M', () => this.toggleMute());

    onLayout(this, (width, height) => {
      dim.setSize(width, height);
      const safe = safeArea(width, height);
      panel.setPosition(
        safe.x + Math.floor((safe.width - PANEL_WIDTH) / 2),
        safe.y + Math.floor((safe.height - PANEL_HEIGHT) / 2),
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

  /** Redraws the bars, percentages and the mute button from the settings. */
  private show(): void {
    const { settings } = gameStore.get();
    const volumes: Record<AudioChannel, number> = {
      music: settings.musicVolume,
      sfx: settings.sfxVolume,
    };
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
        g.fillStyle(colour).fillRect(i * (PIP + PIP_GAP), 0, PIP, PIP);
      }
      this.labels[channel]
        .setText(volumeLabel(volumes[channel]))
        .setTint(settings.muted ? COLORS.textDim : COLORS.text);
    }
    this.muteButton
      .setLabel(settings.muted ? 'Sound: muted (M)' : 'Sound: on (M)')
      .setLabelTint(settings.muted ? COLORS.danger : COLORS.text);
  }
}

/**
 * Opens the Pause overlay, or closes it if it's open (P and the "II" button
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
