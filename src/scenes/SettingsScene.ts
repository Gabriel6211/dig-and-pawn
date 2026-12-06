import Phaser from 'phaser';
import { drawDuskBeach } from '../art/duskBeach';
import {
  getLanguage,
  LANGUAGES,
  t,
  type Language,
  type PlainKey,
} from '../i18n';
import {
  stepVolume,
  volumeLabel,
  type AudioChannel,
} from '../systems/audioSettings';
import { gameStore } from '../systems/gameStore';
import { restartTutorial } from '../systems/onboarding';
import type { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import {
  createHeading,
  createMenuButton,
  drawBarcode,
  drawDashes,
  drawTicket,
  menuButtonLook,
  type MenuButtonLook,
  PAPER,
} from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import { usingTouch } from '../ui/touch';
import { askOverMenu } from './ConfirmScene';
import { px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type SettingsData } from './sceneKeys';

// Sizes in pixels of the 960x540 design, scaled by the UI scale k (layout.ts).
const PANEL_WIDTH = 840;
const PANEL_HEIGHT = 486;
/** The volume bar: one square per 10%. */
const PIP = 12;
const PIP_GAP = 4;
const PIPS = 10;
const SMALL_BUTTON = 40;
const BUTTON_HEIGHT = 44;
const WIDE_BUTTON = 256;
/** Centre of the left half's buttons. */
const LEFT_CENTRE = 220;
/** The controls list on the right: names, then keys on the right. */
const CONTROLS_X = 472;
/** Centre of the buttons under the controls list. */
const RIGHT_CENTRE = (CONTROLS_X + PANEL_WIDTH - 24) / 2;

/**
 * The controls, for reading only (changing them would be its own task): the
 * name, the keys, and what to do by touch (M3).
 */
const CONTROLS: readonly (readonly [PlainKey, PlainKey, PlainKey])[] = [
  ['controls.move', 'controls.move.keys', 'controls.move.touch'],
  ['controls.dig', 'controls.dig.keys', 'controls.dig.touch'],
  ['controls.bag', 'controls.bag.keys', 'controls.bag.touch'],
  ['controls.endRun', 'controls.endRun.keys', 'controls.endRun.touch'],
  ['controls.mute', 'controls.mute.keys', 'controls.mute.touch'],
  ['controls.pause', 'controls.pause.keys', 'controls.pause.touch'],
  ['controls.menus', 'controls.menus.keys', 'controls.menus.touch'],
];

/**
 * The settings screen (R1), opened from the title or the pause menu: volumes,
 * mute, reduce motion (A10), asking before buying, fullscreen and the controls,
 * replaying the tutorial (R2) and bringing back the game New game replaced
 * (R1, only shown while a copy is kept). Everything but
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
  private purchaseButton!: Button;
  private fullscreenButton!: Button;
  private tutorialButton!: Button;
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
    // Over the title's beach, or the paused game when Pause opened it. The dim
    // layer catches clicks so they don't reach the HUD below.
    const fromTitle = this.from.returnTo === SceneKey.Title;
    const beach = fromTitle ? this.add.graphics() : null;
    const back = this.add
      .rectangle(0, 0, 1, 1, COLORS.shade, fromTitle ? 0.5 : 0.78)
      .setOrigin(0);
    back.setInteractive();
    const panel = this.add.container();
    const g = this.add.graphics();
    panel.add(g);
    drawTicket(g, 0, 0, panelWidth, panelHeight, k);
    drawDashes(g, s(24), s(58), panelWidth - s(48), s(8), s(4));
    const font = bodyFontFor(10 * k);
    const text = (
      x: number,
      y: number,
      value: string,
      tint: number = PAPER.value,
    ) => {
      const label = this.add
        .bitmapText(s(x), s(y), font.font, value, font.size)
        .setTint(tint);
      panel.add(label);
      return label;
    };
    panel.add(
      createHeading(
        this,
        s(PANEL_WIDTH / 2),
        s(34),
        t('settings.title'),
        18,
        k,
        PAPER.red,
      ),
    );

    const button = (
      x: number,
      y: number,
      label: string,
      width: number,
      onClick: () => void,
      look: MenuButtonLook = 'paper',
    ) => {
      const small = width === SMALL_BUTTON;
      const b = createMenuButton(this, s(x), s(y), k, {
        label,
        look,
        width,
        height: small ? SMALL_BUTTON : BUTTON_HEIGHT,
        cap: small ? 14 : 12,
        edge: small ? 4 : 6,
        onClick,
      });
      panel.add(b);
      return b;
    };

    // One row per channel: name, −, a bar of squares, +, the percentage.
    const rows: [AudioChannel, string, number][] = [
      ['music', t('settings.music'), 88],
      ['sfx', t('settings.effects'), 134],
    ];
    const buttons: Button[] = [];
    const bars = {} as Record<AudioChannel, Phaser.GameObjects.Graphics>;
    const labels = {} as Record<AudioChannel, Phaser.GameObjects.BitmapText>;
    for (const [channel, name, y] of rows) {
      text(24, y - 5, name);
      buttons.push(
        button(128, y, '-', SMALL_BUTTON, () => this.change(channel, -1)),
      );
      bars[channel] = this.add.graphics({ x: s(156), y: s(y - PIP / 2) });
      panel.add(bars[channel]);
      buttons.push(
        button(336, y, '+', SMALL_BUTTON, () => this.change(channel, 1)),
      );
      labels[channel] = text(364, y - 5, '');
    }
    this.bars = bars;
    this.labels = labels;

    this.muteButton = button(LEFT_CENTRE, 186, '', WIDE_BUTTON, () =>
      this.toggleMute(),
    );
    this.motionButton = button(LEFT_CENTRE, 235, '', WIDE_BUTTON, () =>
      this.toggleMotion(),
    );
    this.purchaseButton = button(LEFT_CENTRE, 284, '', WIDE_BUTTON, () =>
      this.togglePurchases(),
    );
    this.fullscreenButton = button(LEFT_CENTRE, 333, '', WIDE_BUTTON, () =>
      this.toggleFullscreen(),
    );
    const language = button(
      LEFT_CENTRE,
      382,
      t('settings.language', { language: LANGUAGES[getLanguage()] }),
      WIDE_BUTTON,
      () => this.nextLanguage(),
    );
    this.tutorialButton = button(
      RIGHT_CENTRE,
      333,
      t('settings.replayTutorial'),
      WIDE_BUTTON,
      () => this.replayTutorial(),
    );
    const previous = gameStore.previousGame()
      ? button(RIGHT_CENTRE, 382, t('settings.previousGame'), WIDE_BUTTON, () =>
          this.askRestore(),
        )
      : null;
    const done = button(
      PANEL_WIDTH / 2,
      442,
      t('common.back'),
      WIDE_BUTTON,
      () => this.close(),
      'orange',
    );
    drawBarcode(g, s(24), s(438), s(24), Math.max(1, Math.round(2 * k)));
    buttons.push(
      this.muteButton,
      this.motionButton,
      this.purchaseButton,
      this.fullscreenButton,
      language,
      this.tutorialButton,
      ...(previous ? [previous] : []),
      done,
    );
    new Menu(this, buttons);

    text(CONTROLS_X, 86, t('settings.controls'), PAPER.red);
    const touch = usingTouch();
    CONTROLS.forEach(([name, keys, byTouch], i) => {
      const y = 120 + i * 26; // leaves room for the two buttons below
      const label = text(CONTROLS_X, y, t(name), PAPER.label);
      const value = text(0, y, t(touch ? byTouch : keys));
      value.x = panelWidth - s(24) - Math.ceil(value.width);
      const start = Math.ceil(label.x + label.width) + s(8);
      drawDashes(g, start, s(y + 8), value.x - s(8) - start, s(2), s(2));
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
      if (beach) drawDuskBeach(beach, width, height, this.k);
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

  /** Every hint can show again; the label says it worked. */
  private replayTutorial(): void {
    gameStore.update(restartTutorial);
    this.tutorialButton.setLabel(t('settings.tutorialRestarted'));
  }

  private askRestore(): void {
    askOverMenu(
      this,
      {
        title: t('restore.title'),
        message: t('restore.message'),
        yesLabel: t('restore.yes'),
        noLabel: t('restore.no'),
      },
      () => this.restore(),
    );
  }

  /**
   * Swaps in the previous game and goes to the title, where Continue plays
   * it. Scenes paused under Pause belong to the other game, so they stop, as
   * when quitting to the title.
   */
  private restore(): void {
    if (!gameStore.restorePrevious()) {
      console.warn('[settings] the previous game could not be restored');
      return;
    }
    for (const key of this.from.pausedKeys ?? []) this.scene.stop(key);
    this.scene.stop(SceneKey.UI);
    this.scene.start(SceneKey.Title);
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

  /** Undoes the purchase question's "Don't ask again". */
  private togglePurchases(): void {
    gameStore.update((state) => {
      state.settings.confirmPurchases = !state.settings.confirmPurchases;
    });
    this.show();
  }

  /** Text is set when a scene is built, so switching rebuilds this one. */
  private nextLanguage(): void {
    const all = Object.keys(LANGUAGES) as Language[];
    const next = all[(all.indexOf(getLanguage()) + 1) % all.length];
    gameStore.update((state) => {
      state.settings.language = next;
    });
    this.scene.restart(this.from);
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
          i >= filled ? PAPER.dashes : settings.muted ? PAPER.label : PAPER.red;
        g.fillStyle(colour).fillRect(i * step, 0, pip, pip);
      }
      this.labels[channel]
        .setText(volumeLabel(volumes[channel]))
        .setTint(settings.muted ? PAPER.label : PAPER.value);
    }
    const look = menuButtonLook(settings.muted ? 'danger' : 'paper', this.k);
    this.muteButton
      .setLabel(t(settings.muted ? 'settings.soundMuted' : 'settings.soundOn'))
      .setChunky(look.chunky, look.fill, look.text);
    this.motionButton.setLabel(
      t(
        settings.reduceMotion
          ? 'settings.motionReduced'
          : 'settings.motionFull',
      ),
    );
    this.purchaseButton.setLabel(
      t(
        settings.confirmPurchases
          ? 'settings.purchasesAsk'
          : 'settings.purchasesDontAsk',
      ),
    );
    this.fullscreenButton
      .setLabel(
        t(
          document.fullscreenElement
            ? 'settings.fullscreenOn'
            : 'settings.fullscreenOff',
        ),
      )
      .setEnabled(document.fullscreenEnabled);
  }
}
