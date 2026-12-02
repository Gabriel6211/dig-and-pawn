import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { askOverMenu } from './ConfirmScene';
import { fontSize, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import type { RunScene } from './RunScene';
import { SceneKey, type PauseData, type SettingsData } from './sceneKeys';
import type { ShopScene } from './ShopScene';

// Sizes in pixels of the 960x540 design, scaled by the UI scale k (layout.ts).
const PANEL_WIDTH = 360;
const PANEL_HEIGHT = 272;
const BUTTON_WIDTH = 256;
const BUTTON_HEIGHT = 40;

/**
 * The Pause overlay (A8): P or the HUD's pause button opens it on any screen.
 * Everything underneath stops (the run clock, the dig cursor, the shop day)
 * and the music keeps playing.
 *
 * How pausing works: a paused Phaser scene skips its update(), its timers,
 * tweens and physics, and gets no input, but is still drawn. So pausing every
 * running scene freezes the game exactly where it was. The HUD (UIScene)
 * keeps running so its pause button can close this again.
 *
 * Resume, Settings, or Quit to title (R1). Quitting saves; it asks first when
 * something would be lost: a run's finds, or the rest of the shop's customers.
 */
export class PauseScene extends Phaser.Scene {
  /** The scenes this pause stopped, resumed when it closes. */
  private paused: Phaser.Scene[] = [];
  private closing = false;
  private muteText!: Phaser.GameObjects.BitmapText;
  /** UI scale (see uiScale in layout.ts); the panel is rebuilt when it changes. */
  private k = 1;

  constructor() {
    super(SceneKey.Pause);
  }

  /**
   * `pausedKeys` is passed when the overlay rebuilds itself for a new UI scale
   * or comes back from Settings: its scenes are still paused, so it takes them
   * over instead of pausing again (a paused scene no longer counts as running).
   */
  init(data?: PauseData): void {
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

    const button = (y: number, label: string, onClick: () => void) => {
      const b = new Button(this, s(PANEL_WIDTH / 2), s(y), {
        label,
        width: s(BUTTON_WIDTH),
        height: s(BUTTON_HEIGHT),
        fontSize: fontSize(8, k),
        k,
        onClick,
      });
      panel.add(b);
      return b;
    };

    const buttons = [
      button(80, 'Resume', () => this.close()),
      button(132, 'Settings', () => this.openSettings()),
      button(184, 'Quit to title', () => this.askQuit()),
    ];
    new Menu(this, buttons);
    this.muteText = text(0, 228, 'Sound muted', COLORS.textDim);
    this.muteText.x = Math.floor((panelWidth - this.muteText.width) / 2);
    this.showMute();

    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-ESC', (event: KeyboardEvent) => {
      if (!event.repeat) this.close();
    });
    keyboard?.on('keydown-M', (event: KeyboardEvent) => {
      if (event.repeat) return;
      gameStore.update((state) => {
        state.settings.muted = !state.settings.muted;
      });
      this.showMute();
    });

    onLayout(this, (width, height) => {
      // A different UI scale needs every size redone: rebuild the panel,
      // handing over the scenes it paused so closing still resumes them.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        this.scene.restart({ pausedKeys: this.pausedKeys() });
        return;
      }
      dim.setSize(width, height);
      const safe = safeArea(width, height, this.k);
      panel.setPosition(
        safe.x + Math.floor((safe.width - panelWidth) / 2),
        safe.y + Math.floor((safe.height - panelHeight) / 2),
      );
    });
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

  private pausedKeys(): string[] {
    return this.paused.map((scene) => scene.scene.key);
  }

  private openSettings(): void {
    if (this.closing) return;
    this.closing = true;
    const data: SettingsData = {
      returnTo: SceneKey.Pause,
      pausedKeys: this.pausedKeys(),
    };
    this.scene.start(SceneKey.Settings, data);
  }

  /** Quits at once when everything is saved, else asks first. */
  private askQuit(): void {
    if (this.closing) return;
    const message = this.quitWarning();
    if (!message) {
      this.quit();
      return;
    }
    askOverMenu(
      this,
      {
        title: 'Quit to title?',
        message,
        yesLabel: 'Quit',
        noLabel: 'Keep playing',
        destructive: true,
      },
      () => this.quit(),
    );
  }

  /** What quitting now would lose, or null if nothing. */
  private quitWarning(): string | null {
    for (const scene of this.paused) {
      if (scene.scene.key === SceneKey.Run && (scene as RunScene).inProgress) {
        return "This run's finds will be lost.";
      }
      if (scene.scene.key === SceneKey.Shop && (scene as ShopScene).isOpen) {
        return "The rest of today's customers will be lost.";
      }
    }
    return null;
  }

  private quit(): void {
    this.closing = true;
    gameStore.save();
    for (const scene of this.paused) scene.scene.stop();
    this.paused = [];
    this.scene.stop(SceneKey.UI);
    this.scene.start(SceneKey.Title);
  }

  private showMute(): void {
    this.muteText.setVisible(gameStore.get().settings.muted);
  }
}

/**
 * Opens the Pause overlay, or closes it if it's open (P and the pause button
 * in the HUD). Scene launch/stop take effect next frame, so a second call in
 * the same frame is harmless. Ignored while Settings or a "Quit?" question is
 * open on top of it (R1).
 */
export function togglePause(from: Phaser.Scene): void {
  if (
    from.scene.isActive(SceneKey.Settings) ||
    from.scene.isActive(SceneKey.MenuConfirm)
  ) {
    return;
  }
  if (from.scene.isActive(SceneKey.Pause)) {
    (from.scene.get(SceneKey.Pause) as PauseScene).close();
  } else {
    // Fresh data every time: launched without any, Phaser reuses the last
    // data, so it would think an earlier screen's scenes were still paused.
    const data: PauseData = {};
    from.scene.launch(SceneKey.Pause, data);
  }
}
