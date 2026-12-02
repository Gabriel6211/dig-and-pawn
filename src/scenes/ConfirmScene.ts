import Phaser from 'phaser';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { claimKey, Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { fontSize, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type ConfirmData } from './sceneKeys';

/** Layout in 960x540 design pixels, multiplied by the UI scale when it opens. */
const PANEL_WIDTH = 480;
const PANEL_HEIGHT = 168;
const PAD = 24;
const BUTTON_WIDTH = 192;
const BUTTON_HEIGHT = 40;
const BUTTON_GAP = 16;
/**
 * Presses this soon after it opens are ignored, so mashing Space at the end
 * of a dig can't answer the "Bag full" question by accident (as in the bag).
 */
const GRACE_MS = 300;

/**
 * A yes/no question over the run (C10), launched by RunScene on top of
 * itself: "End the run now?" and "Bag full - head back?". Mouse, touch and
 * keyboard all work: arrows or Tab pick a button, Enter or Space press it,
 * Esc answers no. Like the dig and the bag, the run clock keeps ticking
 * while it's open; P still pauses everything.
 */
export class ConfirmScene extends Phaser.Scene {
  private confirmData!: ConfirmData;
  /** performance.now() when it opened; older key presses and clicks are ignored. */
  private openedAt = 0;
  private closed = false;

  constructor(key: SceneKey = SceneKey.Confirm) {
    super(key);
  }

  /** Phaser reuses this object every time it opens, so reset here. */
  init(data: ConfirmData): void {
    this.confirmData = data;
    this.openedAt = performance.now();
    this.closed = false;
  }

  create(): void {
    const k = uiScale(this.scale.width, this.scale.height);
    const s = (n: number) => px(n, k);
    const { title, message, yesLabel, noLabel, destructive } = this.confirmData;

    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.55).setOrigin(0);
    dim.setInteractive(); // clicks outside the panel don't reach the HUD
    const panel = new Panel(
      this,
      0,
      0,
      s(PANEL_WIDTH),
      s(PANEL_HEIGHT),
      'panel',
      k,
    );
    const text = (value: string, tint: number) =>
      this.add
        .bitmapText(0, 0, PIXEL_FONT, value, fontSize(8, k))
        .setTint(tint);
    const titleText = text(title, COLORS.gold);
    const messageText = message ? text(message, COLORS.textDim) : null;

    // The key that opened this (e.g. Esc) and presses in the first moments
    // are ignored. Registered before the Menu so it can claim those keys
    // first (see claimKey in ui/Menu.ts).
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('ConfirmScene needs a keyboard');
    const onKey = (event: KeyboardEvent) => {
      if (!this.isFresh(event.timeStamp)) {
        claimKey(event);
        return;
      }
      if (event.key === 'Escape' && !event.repeat) this.close(false);
    };
    keyboard.on('keydown', onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      keyboard.off('keydown', onKey),
    );

    const button = (label: string, yes: boolean) =>
      new Button(this, 0, 0, {
        label,
        width: s(BUTTON_WIDTH),
        height: s(BUTTON_HEIGHT),
        fontSize: fontSize(8, k),
        k,
        onClick: () => {
          if (this.isFresh()) this.close(yes);
        },
      });
    const yes = button(yesLabel, true);
    const no = button(noLabel, false);
    const buttons = destructive ? [no, yes] : [yes, no];
    new Menu(this, buttons);

    // A resize only re-centres the panel; it keeps the UI scale it opened with.
    onLayout(this, (width, height) => {
      dim.setSize(width, height);
      const safe = safeArea(width, height, k);
      const panelWidth = Math.max(
        s(PANEL_WIDTH),
        Math.ceil(Math.max(titleText.width, messageText?.width ?? 0)) +
          2 * s(PAD),
      );
      panel.resize(panelWidth, s(PANEL_HEIGHT));
      const x = safe.x + Math.floor((safe.width - panelWidth) / 2);
      const y = safe.y + Math.floor((safe.height - s(PANEL_HEIGHT)) / 2);
      const centreX = x + Math.floor(panelWidth / 2);
      panel.setPosition(x, y);
      titleText.setPosition(
        centreX - Math.floor(titleText.width / 2),
        y + s(PAD),
      );
      messageText?.setPosition(
        centreX - Math.floor(messageText.width / 2),
        y + s(PAD + 28),
      );
      const buttonY = y + s(PANEL_HEIGHT - PAD - BUTTON_HEIGHT / 2);
      const offset = s(BUTTON_WIDTH / 2 + BUTTON_GAP / 2);
      buttons[0].setPosition(centreX - offset, buttonY);
      buttons[1].setPosition(centreX + offset, buttonY);
    });
  }

  /** True for an input after it opened plus the grace time. */
  private isFresh(at: number = performance.now()): boolean {
    return !this.closed && at >= this.openedAt + GRACE_MS;
  }

  private close(yes: boolean): void {
    if (this.closed) return;
    this.closed = true;
    this.scene.stop();
    this.confirmData.onDone(yes);
  }
}

/**
 * Asks a question over a menu (R1). The menu is paused while it's open, so it
 * gets no keys, and resumes at the start of the next frame, when the key press
 * that answered is gone; then `onYes` runs if the answer was yes.
 */
export function askOverMenu(
  menu: Phaser.Scene,
  question: Omit<ConfirmData, 'onDone'>,
  onYes: () => void,
): void {
  if (menu.scene.isActive(SceneKey.MenuConfirm)) return;
  const data: ConfirmData = {
    ...question,
    onDone: (yes) => {
      if (yes) {
        menu.events.once(Phaser.Scenes.Events.RESUME, onYes);
      }
      menu.game.events.once(Phaser.Core.Events.PRE_STEP, () =>
        menu.scene.resume(),
      );
    },
  };
  menu.scene.pause();
  menu.scene.launch(SceneKey.MenuConfirm, data);
}
