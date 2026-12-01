import Phaser from 'phaser';
import { gameStore } from '../systems/gameStore';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { PIXEL_FONT } from '../ui/pixelFont';
import { ICON_MONEY, ICON_PAUSE, iconScale } from '../ui/uiKit';
import { togglePause } from './PauseScene';
import { fontSize, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';

const MARGIN = 16;
/**
 * The pause button, a square in the top-right corner, sized like the run's
 * timer: its icon is drawn 4x like the timer's hourglass (32 px), and the
 * button is centred on the timer's line (2x text, 28 px capitals, at MARGIN).
 */
const PAUSE_SIZE = 44;
const PAUSE_ICON_SCALE = 4;
const PAUSE_CENTRE_Y = MARGIN + 14;

/**
 * The HUD: an overlay scene that runs at the same time as the screen below it
 * and is drawn on top (it's last in the scene list in main.ts). Keeping the
 * HUD in its own scene means it doesn't fade or rebuild when the screen under
 * it changes. Its camera has no background, so the scene below shows through.
 */
export class UIScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.UI);
  }

  create(): void {
    // The coin icon says "money", so the number goes without a $.
    const coin = this.add.image(0, 0, ICON_MONEY).setOrigin(0);
    const money = this.add.bitmapText(0, 0, PIXEL_FONT).setTint(COLORS.gold);
    const showMoney = () => money.setText(`${gameStore.get().money}`);
    showMoney();
    // Redraw whenever the state changes; stop listening if the HUD closes.
    const unsubscribe = gameStore.subscribe(showMoney);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    // Pause (A8): the pause button or P, on every screen from here on.
    const pause = new Button(this, 0, 0, {
      label: '',
      icon: ICON_PAUSE,
      iconScale: PAUSE_ICON_SCALE,
      width: PAUSE_SIZE,
      height: PAUSE_SIZE,
      onClick: () => togglePause(this),
    });
    this.input.keyboard?.on('keydown-P', (event: KeyboardEvent) => {
      if (!event.repeat) togglePause(this);
    });

    // Anchored to the screen corners, not the safe area (see layout.ts).
    onLayout(this, (width, height) => {
      // Text grows in whole steps with the UI scale (see layout.ts).
      // The coin grows with the text: its pixels are the font's pixels.
      const k = uiScale(width, height);
      const size = fontSize(8, k);
      const icon = iconScale(k);
      money.setFontSize(size);
      // An 8 px coin next to 7 px capitals: half a pixel higher, centred.
      coin.setScale(icon).setPosition(MARGIN, MARGIN - Math.floor(icon / 2));
      money.setPosition(MARGIN + 10 * icon, MARGIN);
      pause.setPosition(width - MARGIN - PAUSE_SIZE / 2, PAUSE_CENTRE_Y);
    });
  }
}
