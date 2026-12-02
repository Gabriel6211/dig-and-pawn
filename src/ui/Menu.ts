import Phaser from 'phaser';
import { moveFocus } from './focusOrder';

const KeyCodes = Phaser.Input.Keyboard.KeyCodes;

/** What a Menu can focus and press: a Button, or the shop's lectern. */
export interface MenuItem {
  visible: boolean;
  setFocused(focused: boolean): unknown;
  press(): void;
  on(event: 'hover' | 'unhover', listener: () => void): unknown;
}

/** Key events already acted on. A WeakSet forgets them once they're unused. */
const handledEvents = new WeakSet<KeyboardEvent>();

/**
 * Tells every Menu to ignore this key event, because the scene already used
 * it (e.g. Enter confirming a typed price must not also press a button).
 * Register the scene's keydown listener before creating the Menu, so it runs
 * first.
 */
export function claimKey(event: KeyboardEvent): void {
  handledEvents.add(event);
}

/**
 * Keyboard control for a scene's buttons:
 * - Tab / arrow keys move the focus (Shift+Tab goes back); the focused
 *   button shows its hover look.
 * - Enter / Space press the focused button.
 * - Hovering a button with the mouse moves the focus to it too.
 *
 * Nothing is focused when a screen opens; the outline appears on the first
 * key press or when the mouse hovers a button.
 */
export class Menu {
  private readonly buttons: MenuItem[];
  private focusIndex = -1;
  private readonly arrowKeys: boolean;

  /**
   * `arrowKeys: false` leaves the arrow keys to the scene (e.g. a grid of
   * items); Tab still moves between the buttons.
   */
  constructor(
    scene: Phaser.Scene,
    buttons: MenuItem[],
    options: { arrowKeys?: boolean } = {},
  ) {
    this.buttons = buttons;
    this.arrowKeys = options.arrowKeys ?? true;
    buttons.forEach((button, i) => {
      button.on('hover', () => this.focus(i));
      // The mouse gave it the focus, so leaving takes it away again;
      // otherwise the button keeps its hover look after the mouse is gone.
      button.on('unhover', () => {
        if (this.focusIndex === i) this.focus(-1);
      });
    });

    const keyboard = scene.input.keyboard;
    if (!keyboard) return; // the game was configured without a keyboard

    // "Capture" stops the browser's own reaction to these keys: Tab would
    // move focus out of the game, Space and arrows would scroll the page.
    keyboard.addCapture([
      KeyCodes.TAB,
      KeyCodes.SPACE,
      KeyCodes.UP,
      KeyCodes.DOWN,
    ]);
    const onKey = (event: KeyboardEvent) => this.handleKey(event);
    keyboard.on('keydown', onKey);
    // Phaser reuses scene objects when a scene starts again, so remove the
    // listener on shutdown or the old menu would keep reacting to keys.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      keyboard.off('keydown', onKey),
    );
  }

  private handleKey(event: KeyboardEvent): void {
    // Phaser can hand us the same key event more than once when several keys
    // arrive within one frame (it re-reads its event queue on every new key).
    // Without this, a quick Down + Enter moved two buttons and pressed the
    // wrong one.
    if (handledEvents.has(event)) return;
    handledEvents.add(event);

    switch (event.key) {
      case 'Tab':
        this.step(event.shiftKey ? -1 : 1);
        break;
      case 'ArrowDown':
      case 'ArrowRight':
        if (this.arrowKeys) this.step(1);
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
        if (this.arrowKeys) this.step(-1);
        break;
      case 'Enter':
      case ' ':
        if (event.repeat) return; // holding the key down shouldn't spam clicks
        if (this.focusIndex < 0 || !this.buttons[this.focusIndex].visible) {
          this.step(1);
        } else this.buttons[this.focusIndex].press();
        break;
    }
  }

  /**
   * Removes the focus outline, e.g. when the scene's own keys (like arrows on
   * the upgrade tree) move the selection somewhere that isn't a button.
   */
  blur(): void {
    this.focus(-1);
  }

  /** Moves focus to the next (or previous) button that is visible. */
  private step(direction: 1 | -1): void {
    let index = this.focusIndex;
    for (let tries = 0; tries < this.buttons.length; tries++) {
      index = moveFocus(index, this.buttons.length, direction);
      if (this.buttons[index].visible) break;
    }
    this.focus(index);
  }

  private focus(index: number): void {
    this.focusIndex = index;
    this.buttons.forEach((button, i) => button.setFocused(i === index));
  }
}
