import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import {
  HUD_BUTTON_SIZE,
  HUD_CENTRE_Y,
  HUD_ICON_GAP,
  HUD_ICON_SCALE,
  HUD_ICON_Y,
  HUD_MARGIN,
  HUD_TEXT_SIZE,
  HUD_TEXT_Y,
} from '../ui/hud';
import { PIXEL_FONT } from '../ui/pixelFont';
import { ICON_MONEY, ICON_PAUSE } from '../ui/uiKit';
import { togglePause } from './PauseScene';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';

/**
 * The HUD: an overlay scene that runs at the same time as the screen below it
 * and is drawn on top (it's last in the scene list in main.ts). Keeping the
 * HUD in its own scene means it doesn't fade or rebuild when the screen under
 * it changes. Its camera has no background, so the scene below shows through.
 *
 * Money (top left) and pause (top right) use the top band's shared size and
 * centre line (ui/hud.ts), so they line up with the run's timer and bag.
 */
export class UIScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.UI);
  }

  create(): void {
    // The coin icon says "money", so the number goes without a $.
    const coin = this.add
      .image(HUD_MARGIN, HUD_ICON_Y, ICON_MONEY)
      .setOrigin(0)
      .setScale(HUD_ICON_SCALE);
    const money = this.add
      .bitmapText(
        HUD_MARGIN + 8 * HUD_ICON_SCALE + HUD_ICON_GAP,
        HUD_TEXT_Y,
        PIXEL_FONT,
        '',
        HUD_TEXT_SIZE,
      )
      .setTint(COLORS.gold);
    const showMoney = () => money.setText(`${gameStore.get().money}`);
    showMoney();
    // Redraw whenever the state changes; stop listening if the HUD closes.
    const unsubscribe = gameStore.subscribe(showMoney);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    // Pause (A8): the pause button or P, on every screen from here on.
    const pause = new Button(this, 0, 0, {
      label: '',
      icon: ICON_PAUSE,
      iconScale: HUD_ICON_SCALE,
      width: HUD_BUTTON_SIZE,
      height: HUD_BUTTON_SIZE,
      onClick: () => togglePause(this),
    });
    // The shop shows money, day and pause in its own top band (shop redesign).
    // Paused counts too: the pause menu pauses the shop, which then isn't
    // "active", and our own pause button would appear on top of the shop's.
    this.events.on(Phaser.Scenes.Events.UPDATE, () => {
      const inShop =
        this.scene.isActive(SceneKey.Shop) ||
        this.scene.isPaused(SceneKey.Shop);
      coin.setVisible(!inShop);
      money.setVisible(!inShop);
      pause.setVisible(!inShop);
    });
    this.input.keyboard?.on('keydown-P', (event: KeyboardEvent) => {
      if (!event.repeat) togglePause(this);
    });

    // Anchored to the screen corners, not the safe area (see layout.ts).
    onLayout(this, (width) => {
      pause.setPosition(width - HUD_MARGIN - HUD_BUTTON_SIZE / 2, HUD_CENTRE_Y);
    });
  }
}
