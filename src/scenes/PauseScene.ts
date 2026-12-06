import Phaser from 'phaser';
import { drawStamp, stampSize } from '../art/stamp';
import { t } from '../i18n';
import { gameStore } from '../systems/gameStore';
import { tutorialRunning } from '../systems/onboarding';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import {
  createMenuButton,
  drawBarcode,
  drawDashes,
  drawTicket,
  type MenuButtonLook,
  type MenuIcon,
  PAPER,
} from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import { usingTouch } from '../ui/touch';
import { askOverMenu } from './ConfirmScene';
import { px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import type { RunScene } from './RunScene';
import { SceneKey, type PauseData, type SettingsData } from './sceneKeys';
import type { ShopScene } from './ShopScene';

// Sizes in pixels of the 960x540 design, scaled by the UI scale k (layout.ts).
const PANEL_WIDTH = 380;
const PANEL_HEIGHT = 438;
/** Room for one more button: Skip tutorial (R2). */
const SKIP_HEIGHT = 62;
const PAD = 30;
/** How dark the paused game gets behind the ticket. */
const DIM_ALPHA = 0.78;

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
 * It's a pawn ticket (A15, the owner's mockup) that says where you are.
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
    this.paused = this.scene.manager.getScenes(true).filter(
      (s) =>
        s !== this &&
        s.scene.key !== SceneKey.UI &&
        // The rotate screen (M1) opens in the same frame and must keep
        // listening for the phone being turned back.
        s.scene.key !== SceneKey.Rotate,
    );
    for (const scene of this.paused) scene.scene.pause();
  }

  create(): void {
    const k = uiScale(this.scale.width, this.scale.height);
    this.k = k;
    /** A design length at this UI scale. */
    const s = (n: number) => px(n, k);
    const panelWidth = s(PANEL_WIDTH);
    const skippable = tutorialRunning(gameStore.get());
    const height = PANEL_HEIGHT + (skippable ? SKIP_HEIGHT : 0);
    const panelHeight = s(height);
    // The paused screen stays visible behind the ticket.
    const dim = this.add
      .rectangle(0, 0, 1, 1, COLORS.shade, DIM_ALPHA)
      .setOrigin(0);
    // Catch clicks on the backdrop so they don't reach the HUD below.
    dim.setInteractive();
    const panel = this.add.container();
    const g = this.add.graphics();
    panel.add(g);
    drawTicket(g, 0, 0, panelWidth, panelHeight, k);
    const left = s(PAD);
    const right = panelWidth - s(PAD);
    const text = (
      cap: number,
      centreY: number,
      value: string,
      tint: number,
      align: 'left' | 'right' | 'centre',
    ) => {
      const font = bodyFontFor(cap * k);
      const label = this.add
        .bitmapText(0, 0, font.font, value, font.size)
        .setTint(tint);
      const width = Math.ceil(label.width);
      const x =
        align === 'left'
          ? left
          : align === 'right'
            ? right - width
            : Math.floor((panelWidth - width) / 2);
      label.setPosition(x, s(centreY) - Math.floor(font.height / 2));
      panel.add(label);
      return label;
    };

    const { lines, ticket } = this.ticketInfo();
    text(10, 29, t('pause.ticket'), PAPER.label, 'left');
    text(
      10,
      29,
      t('pause.ticketNumber', { number: ticket }),
      PAPER.label,
      'right',
    );
    drawDashes(g, left, s(46), right - left, s(8), s(4));
    const stampWord = t('pause.stamp');
    const stamp = stampSize(stampWord);
    const unit = Math.max(1, Math.round(4 * k));
    drawStamp(
      g,
      stampWord,
      Math.floor((panelWidth - stamp.width * unit) / 2),
      s(94) - Math.floor((stamp.height * unit) / 2),
      unit,
      PAPER.red,
    );
    lines.forEach(([label, value], i) => {
      const y = 150 + i * 28;
      const name = text(11, y, label, PAPER.label, 'left');
      const amount = text(11, y, value, PAPER.value, 'right');
      const start = Math.ceil(name.x + name.width) + s(8);
      drawDashes(g, start, s(y + 4), amount.x - s(8) - start, s(2), s(2));
    });

    const button = (
      y: number,
      height: number,
      label: string,
      look: MenuButtonLook,
      icon: MenuIcon | undefined,
      onClick: () => void,
    ) => {
      const b = createMenuButton(this, s(PANEL_WIDTH / 2), s(y), k, {
        label,
        look,
        icon,
        width: PANEL_WIDTH - 2 * PAD,
        height,
        cap: look === 'orange' ? 15 : 14,
        onClick,
      });
      panel.add(b);
      return b;
    };
    const buttons = [
      button(230, 56, t('pause.resume'), 'orange', 'play', () => this.close()),
      button(294, 52, t('pause.settings'), 'paper', 'gear', () =>
        this.openSettings(),
      ),
      ...(skippable
        ? [
            button(356, 52, t('pause.skipTutorial'), 'paper', undefined, () =>
              this.skipTutorial(),
            ),
          ]
        : []),
      button(height - 82, 52, t('pause.quit'), 'danger', 'door', () =>
        this.askQuit(),
      ),
    ];
    new Menu(this, buttons);

    const barcode = Math.max(1, Math.round(2 * k));
    drawBarcode(g, left, s(height - 42), s(24), barcode);
    // Touch has no Esc: Resume is the way back (M3).
    if (!usingTouch())
      text(10, height - 26, t('pause.hint'), PAPER.label, 'right');
    // Below the ticket, over the dimmed game.
    this.muteText = text(
      10,
      height + (skippable ? 12 : 26),
      t('pause.muted'),
      COLORS.text,
      'centre',
    );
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
      // Closing (Resume, Settings, Quit) already handed the paused scenes
      // back; rebuilding now would reopen the menu over a running game. Phones
      // resize often (rotation, the address bar), so this does happen (M1).
      if (this.closing) return;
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

  /** The ticket's number (the run) and its two lines, for the paused screen. */
  private ticketInfo(): { ticket: string; lines: [string, string][] } {
    const { money, stats } = gameStore.get();
    const run = this.paused.find((s) => s.scene.key === SceneKey.Run) as
      RunScene | undefined;
    // stats.runs counts finished runs, so the one being played is the next.
    const number = stats.runs + (run?.inProgress ? 1 : 0);
    const ticket = `${Math.max(1, number)}`.padStart(4, '0');
    if (run) {
      return {
        ticket,
        lines: [
          [t('pause.location'), run.placeName],
          [t('pause.finds'), `${run.findCount}`],
        ],
      };
    }
    const keys = this.pausedKeys();
    const place = keys.includes(SceneKey.LocationSelect)
      ? t('pause.map')
      : keys.includes(SceneKey.RunSummary)
        ? t('pause.runResults')
        : t('pause.shop');
    return {
      ticket,
      lines: [
        [t('pause.location'), place],
        [t('pause.cash'), `$${money}`],
      ],
    };
  }

  private pausedKeys(): string[] {
    return this.paused.map((scene) => scene.scene.key);
  }

  /** No more hints (R2); the menu is redrawn without the button. */
  private skipTutorial(): void {
    gameStore.update((state) => {
      state.onboarding.skipped = true;
    });
    this.scene.restart({ pausedKeys: this.pausedKeys() });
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
        title: t('quit.title'),
        message,
        yesLabel: t('quit.yes'),
        noLabel: t('quit.no'),
        destructive: true,
      },
      () => this.quit(),
    );
  }

  /** What quitting now would lose, or null if nothing. */
  private quitWarning(): string | null {
    for (const scene of this.paused) {
      if (scene.scene.key === SceneKey.Run && (scene as RunScene).inProgress) {
        return t('quit.losesFinds');
      }
      if (scene.scene.key === SceneKey.Shop && (scene as ShopScene).isOpen) {
        return t('quit.losesCustomers');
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
