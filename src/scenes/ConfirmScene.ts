import Phaser from 'phaser';
import { Checkbox } from '../ui/Checkbox';
import { COLORS } from '../ui/colors';
import { claimKey, Menu } from '../ui/Menu';
import {
  createHeading,
  createMenuButton,
  drawDashes,
  drawTicket,
  type MenuButtonLook,
  PAPER,
} from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import { px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type ConfirmData } from './sceneKeys';

/** Layout in 960x540 design pixels, multiplied by the UI scale when it opens. */
const PANEL_WIDTH = 480;
const PANEL_HEIGHT = 196;
/** Room for the checkbox under the buttons. */
const CHECKBOX_HEIGHT = 40;
const PAD = 24;
const BUTTON_WIDTH = 208;
const BUTTON_HEIGHT = 52;
const BUTTON_GAP = 16;
/**
 * Presses this soon after it opens are ignored, so mashing Space at the end
 * of a dig can't answer the "Bag full" question by accident (as in the bag).
 */
const GRACE_MS = 300;

/**
 * A yes/no question on a ticket (A15), over the run (C10), launched by RunScene on top of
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
  private checkbox: Checkbox | null = null;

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
    const { title, message, yesLabel, noLabel, destructive, checkboxLabel } =
      this.confirmData;
    const panelHeight = s(PANEL_HEIGHT + (checkboxLabel ? CHECKBOX_HEIGHT : 0));

    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.55).setOrigin(0);
    dim.setInteractive(); // clicks outside the panel don't reach the HUD
    const ticket = this.add.graphics();
    const panel = this.add.container(0, 0, [ticket]);
    const titleText = createHeading(this, 0, s(38), title, 14, k);
    const font = bodyFontFor(10 * k);
    const messageText = message
      ? this.add
          .bitmapText(0, s(76), font.font, message, font.size)
          .setTint(PAPER.label)
      : null;
    panel.add(titleText);
    if (messageText) panel.add(messageText);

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

    const button = (label: string, yes: boolean, look: MenuButtonLook) => {
      const b = createMenuButton(this, 0, 0, k, {
        label,
        look,
        width: BUTTON_WIDTH,
        height: BUTTON_HEIGHT,
        cap: 14,
        onClick: () => {
          if (this.isFresh()) this.close(yes);
        },
      });
      panel.add(b);
      return b;
    };
    const yes = button(yesLabel, true, destructive ? 'danger' : 'orange');
    const no = button(noLabel, false, destructive ? 'orange' : 'paper');
    // Yes is always on the right (owner's choice).
    const buttons = [no, yes];
    const checkbox = checkboxLabel
      ? new Checkbox(this, checkboxLabel, k)
      : null;
    this.checkbox = checkbox;
    if (checkbox) panel.add(checkbox);
    new Menu(this, checkbox ? [...buttons, checkbox] : buttons);

    // A resize only re-centres the panel; it keeps the UI scale it opened with.
    onLayout(this, (width, height) => {
      dim.setSize(width, height);
      const safe = safeArea(width, height, k);
      const panelWidth = Math.max(
        s(PANEL_WIDTH),
        Math.ceil(Math.max(titleText.width, messageText?.width ?? 0)) +
          2 * s(PAD),
      );
      ticket.clear();
      drawTicket(ticket, 0, 0, panelWidth, panelHeight, k);
      drawDashes(ticket, s(PAD), s(58), panelWidth - 2 * s(PAD), s(8), s(4));
      const centreX = Math.floor(panelWidth / 2);
      panel.setPosition(
        safe.x + Math.floor((safe.width - panelWidth) / 2),
        safe.y + Math.floor((safe.height - panelHeight) / 2),
      );
      titleText.x = centreX - Math.floor(titleText.width / 2);
      if (messageText)
        messageText.x = centreX - Math.floor(messageText.width / 2);
      const buttonY = s(PANEL_HEIGHT - PAD - BUTTON_HEIGHT / 2);
      const offset = s(BUTTON_WIDTH / 2 + BUTTON_GAP / 2);
      buttons[0].setPosition(centreX - offset, buttonY);
      buttons[1].setPosition(centreX + offset, buttonY);
      checkbox?.setPosition(
        centreX,
        s(PANEL_HEIGHT - 2 + CHECKBOX_HEIGHT / 2 - PAD / 2),
      );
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
    this.confirmData.onDone(yes, this.checkbox?.isTicked ?? false);
  }
}

/**
 * Asks a question over a menu (R1). The menu is paused while it's open, so it
 * gets no keys, and resumes at the start of the next frame, when the key press
 * that answered is gone; then `onYes` runs if the answer was yes, with whether
 * the question's box was ticked.
 */
export function askOverMenu(
  menu: Phaser.Scene,
  question: Omit<ConfirmData, 'onDone'>,
  onYes: (ticked: boolean) => void,
): void {
  if (menu.scene.isActive(SceneKey.MenuConfirm)) return;
  const data: ConfirmData = {
    ...question,
    onDone: (yes, ticked) => {
      if (yes) {
        menu.events.once(Phaser.Scenes.Events.RESUME, () => onYes(ticked));
      }
      menu.game.events.once(Phaser.Core.Events.PRE_STEP, () =>
        menu.scene.resume(),
      );
    },
  };
  menu.scene.pause();
  menu.scene.launch(SceneKey.MenuConfirm, data);
}
