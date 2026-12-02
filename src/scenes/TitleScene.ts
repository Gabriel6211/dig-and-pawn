import Phaser from 'phaser';
import { playMusic } from '../audio/audio';
import { SHOP_MUSIC } from '../data/sounds';
import { gameStore } from '../systems/gameStore';
import { hasProgress } from '../systems/state';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { Menu } from '../ui/Menu';
import { PIXEL_FONT, PIXEL_FONT_BOLD } from '../ui/pixelFont';
import { SHOP_THEME } from '../ui/shopTheme';
import { askOverMenu } from './ConfirmScene';
import { fontSize, MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type SettingsData } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// Sizes in pixels of the 960x540 design, scaled by the UI scale k (layout.ts).
const BUTTON_WIDTH = 256;
const BUTTON_HEIGHT = 40;
const BUTTON_TOP = 276;
const BUTTON_STEP = 52;

/**
 * The title screen (R1): Continue, New game, Settings, Credits. The logo is a
 * placeholder made of text until it gets real art.
 *
 * New game never wipes progress by accident: it asks first (No comes first),
 * and gameStore.newGame() copies the old game before replacing it.
 */
export class TitleScene extends Phaser.Scene {
  private leaving = false;

  constructor() {
    super(SceneKey.Title);
  }

  create(): void {
    this.leaving = false;
    const k = uiScale(this.scale.width, this.scale.height);
    const s = (n: number) => px(n, k);
    this.cameras.main.setBackgroundColor(SHOP_THEME.tray);
    playMusic(SHOP_MUSIC);
    const content = this.add.container();
    const centred = (
      y: number,
      value: string,
      tint: number,
      size = fontSize(8, k),
      font: string = PIXEL_FONT,
    ) => {
      const label = this.add
        .bitmapText(0, s(y), font, value, size)
        .setTint(tint);
      label.x = Math.floor((s(MIN_WIDTH) - label.width) / 2);
      content.add(label);
      return label;
    };

    // The placeholder logo: big letters with a hard shadow.
    const logoSize = 5 * fontSize(8, k);
    const shadow = centred(
      96,
      'DIG & PAWN',
      SHOP_THEME.woodDark,
      logoSize,
      PIXEL_FONT_BOLD,
    );
    const drop = logoSize / 8;
    shadow.x += drop;
    shadow.y += drop;
    centred(96, 'DIG & PAWN', COLORS.gold, logoSize, PIXEL_FONT_BOLD);

    const { money, day } = gameStore.get();
    const progress = hasProgress(gameStore.get());
    const recovered = gameStore.loadStatus === 'recovered' && !progress;
    const status = centred(
      232,
      progress
        ? `Day ${day}   $${money}`
        : recovered
          ? "Your save couldn't be read. A copy of it was kept."
          : '',
      recovered ? COLORS.danger : COLORS.text,
    );

    const entries: [string, () => void][] = [
      ['New game', () => this.askNewGame(status)],
      ['Settings', () => this.openSettings()],
      ['Credits', () => this.leave(SceneKey.Credits)],
    ];
    if (progress) {
      entries.unshift(['Continue', () => this.leave(SceneKey.Shop, {})]);
    }
    const buttons = entries.map(([label, onClick], i) => {
      const button = new Button(
        this,
        s(MIN_WIDTH / 2),
        s(BUTTON_TOP + BUTTON_HEIGHT / 2 + i * BUTTON_STEP),
        {
          label,
          width: s(BUTTON_WIDTH),
          height: s(BUTTON_HEIGHT),
          fontSize: fontSize(8, k),
          k,
          onClick,
        },
      );
      content.add(button);
      return button;
    });
    new Menu(this, buttons);

    // The F9 debug panel can import or reset a save while this is open.
    const unsubscribe = gameStore.subscribe(() => {
      if (!this.leaving) this.scene.restart();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    onLayout(this, (width, height) => {
      if (Math.abs(uiScale(width, height) - k) > 0.001) {
        // Not while fading out: a restart would cancel the fade.
        if (!this.leaving) this.scene.restart();
        return;
      }
      const safe = safeArea(width, height, k);
      content.setPosition(safe.x, safe.y);
    });
    fadeIn(this);
  }

  private askNewGame(status: Phaser.GameObjects.BitmapText): void {
    if (this.leaving) return;
    const state = gameStore.get();
    if (!hasProgress(state)) {
      this.newGame(status);
      return;
    }
    askOverMenu(
      this,
      {
        title: 'Start a new game?',
        message: `You will lose day ${state.day} and $${state.money}.`,
        yesLabel: 'Start over',
        noLabel: 'Keep my game',
        destructive: true,
      },
      () => this.newGame(status),
    );
  }

  private newGame(status: Phaser.GameObjects.BitmapText): void {
    if (this.leaving) return;
    this.leaving = true; // so the store's change doesn't restart this screen
    if (gameStore.newGame()) {
      // Empty data, or Phaser reuses the last (the old game's selection).
      fadeTo(this, SceneKey.Shop, {});
      return;
    }
    this.leaving = false;
    if (!status.active) return;
    status
      .setText("Couldn't back up your game, so nothing was changed.")
      .setTint(COLORS.danger);
    status.x = Math.floor((this.scaledWidth() - status.width) / 2);
  }

  private scaledWidth(): number {
    return px(MIN_WIDTH, uiScale(this.scale.width, this.scale.height));
  }

  private openSettings(): void {
    const data: SettingsData = { returnTo: SceneKey.Title };
    this.leave(SceneKey.Settings, data);
  }

  private leave(key: SceneKey, data?: object): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeTo(this, key, data);
  }
}
