import Phaser from 'phaser';
import { MONEY_COUNT_MS } from '../data/juice';
import { gameStore } from '../systems/gameStore';
import { countedMoney, moneyChangeText } from '../systems/juice';
import type { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { fillBandHeight, HUD_MARGIN, sceneBand } from '../ui/hud';
import { HudPlaque } from '../ui/hudPlaque';
import { PIXEL_FONT, pixelFontSize } from '../ui/pixelFont';
import { createPauseButton } from '../ui/pauseButton';
import { ICON_MONEY } from '../ui/uiKit';
import { bump, floatAway } from './effects';
import { sceneFit } from './layout';
import { togglePause } from './PauseScene';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { SHOP_USES_BAND } from './shopTabs';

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
    const money = new HudPlaque(this, ICON_MONEY, COLORS.gold).setX(HUD_MARGIN);
    // The money on screen counts to the new amount instead of jumping, and a
    // "+$X" / "-$X" floats under it so you see where the money went (A10).
    let target = gameStore.get().money;
    let shown = target;
    const counter = { t: 0 };
    let counting: Phaser.Tweens.Tween | null = null;
    money.setText(`$${shown}`);
    const showMoney = () => {
      const next = gameStore.get().money;
      if (next === target) return;
      const change = next - target;
      const from = shown;
      target = next;
      counting?.stop();
      counter.t = 0;
      counting = this.tweens.add({
        targets: counter,
        t: 1,
        duration: MONEY_COUNT_MS,
        ease: 'Quad.Out',
        onUpdate: () => {
          shown = countedMoney(from, next, counter.t);
          money.setText(`$${shown}`);
        },
        onComplete: () => {
          shown = next;
          money.setText(`$${shown}`);
        },
      });
      // The shop has its own money plaque (and pop-up) and hides this one.
      if (!money.visible) return;
      bump(this, money.label);
      const pop = this.add
        .bitmapText(
          money.x,
          sceneBand(this).height,
          PIXEL_FONT,
          '',
          pixelFontSize(sceneBand(this).labelScale),
        )
        .setText(moneyChangeText(change))
        .setTint(change > 0 ? COLORS.gold : COLORS.danger);
      floatAway(this, pop, 24, 1_200, 200);
    };
    // Redraw whenever the state changes; stop listening if the HUD closes.
    const unsubscribe = gameStore.subscribe(showMoney);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    // Pause (A8): the pause button or P, on every screen from here on. The
    // button is the shop's (A15), rebuilt in onLayout for a new UI scale.
    let pause: Button | null = null;
    let pauseK = 0;
    // The shop and its book show money and pause in their own top band.
    // Paused counts too: the pause menu pauses the shop, which then isn't
    // "active", and our own pause button would appear on top of the shop's.
    const showInShop = () => {
      // A phone's shop tabs (M4) other than the floor use this band.
      const inShop =
        [SceneKey.Shop, SceneKey.Book].some(
          (key) => this.scene.isActive(key) || this.scene.isPaused(key),
        ) && !this.registry.get(SHOP_USES_BAND);
      money.setVisible(!inShop);
      pause?.setVisible(!inShop);
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, showInShop);
    // Quitting to the title stops the HUD, and the next game starts it again.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.UPDATE, showInShop),
    );
    this.input.keyboard?.on('keydown-P', (event: KeyboardEvent) => {
      if (!event.repeat) togglePause(this);
    });

    // Anchored to the screen corners, not the safe area (see layout.ts).
    onLayout(this, (width) => {
      const band = sceneBand(this);
      const size = band.box;
      const k = sceneFit(this).k;
      money.setX(band.margin).resize();
      if (!pause || k !== pauseK) {
        pause?.destroy();
        pause = createPauseButton(this, size, k, () => togglePause(this));
        pauseK = k;
        showInShop();
      }
      pause.setPosition(
        width - band.margin - band.line - Math.ceil(size / 2),
        band.centreY,
      );
      // Easy to tap on a phone (M2): the band's height, out to the edge.
      fillBandHeight(
        pause,
        pause.x - size / 2 - band.line - band.gap / 2,
        width,
        band.height,
      );
    });
  }
}
