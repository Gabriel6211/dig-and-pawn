import Phaser from 'phaser';
import { COLORS } from './colors';
import { Panel } from './Panel';
import { FONT_CAP_HEIGHT, PIXEL_FONT } from './pixelFont';
import { ButtonFrame } from './uiKit';

export interface ButtonOptions {
  label: string;
  onClick: () => void;
  /** Use even numbers so the button's centre is a whole pixel. */
  width?: number;
  height?: number;
}

/**
 * A button from the UI kit: the ui-button image (9-sliced to any size, see
 * Panel.ts) with a pixel-font label.
 *
 * - Mouse: hovering lightens it, holding the mouse button down pushes it in,
 *   and releasing over it clicks. Dragging off before releasing cancels.
 * - Keyboard: a Menu (ui/Menu.ts) draws the focus outline with setFocused()
 *   and calls press() on Enter/Space.
 * - setEnabled(false) greys it out and ignores clicks.
 *
 * Emits 'hover' when the mouse enters it, so the Menu can move keyboard focus
 * there too and only one button ever looks selected.
 *
 * It's a Container (a group of game objects that move together), so x/y is
 * the button's centre and the parts inside use coordinates relative to it.
 */
export class Button extends Phaser.GameObjects.Container {
  private readonly box: Panel;
  private readonly focusRing: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.BitmapText;
  private readonly onClick: () => void;
  private readonly boxWidth: number;
  private readonly boxHeight: number;
  private readonly labelY: number;
  private labelTint: number = COLORS.text;
  private hovered = false;
  private pressed = false;
  private focused = false;
  private enabled = true;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    options: ButtonOptions,
  ) {
    super(scene, x, y);
    this.boxWidth = options.width ?? 128;
    this.boxHeight = options.height ?? 20;
    this.onClick = options.onClick;

    this.focusRing = new Phaser.GameObjects.Graphics(scene);
    // The box's top-left corner, so x/y stays the button's centre.
    this.box = new Panel(
      scene,
      -Math.floor(this.boxWidth / 2),
      -Math.floor(this.boxHeight / 2),
      this.boxWidth,
      this.boxHeight,
      'button',
    );
    this.label = new Phaser.GameObjects.BitmapText(
      scene,
      0,
      0,
      PIXEL_FONT,
      options.label,
    ).setTint(this.labelTint);
    // Centre the capitals on whole pixels (origin 0.5 could land on half
    // pixels). Descenders (g, y) may hang lower; that's how text looks.
    this.labelY = -Math.ceil(FONT_CAP_HEIGHT / 2);
    this.label.setPosition(-Math.floor(this.label.width / 2), this.labelY);
    this.add([this.focusRing, this.box, this.label]);

    // The clickable area is the box. For a Container, setSize + setInteractive
    // makes a hit area centred on x/y. No hand cursor: the pixel cursor
    // (cursor.ts) stays, and the hover look shows it's clickable.
    this.setSize(this.boxWidth, this.boxHeight);
    this.setInteractive();
    this.on('pointerover', () => {
      this.hovered = true;
      this.emit('hover');
      this.draw();
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.pressed = false;
      this.draw();
    });
    this.on('pointerdown', () => {
      if (!this.enabled) return;
      this.pressed = true;
      this.draw();
    });
    this.on('pointerup', () => {
      if (!this.pressed || !this.enabled) return;
      this.pressed = false;
      this.draw();
      this.onClick();
    });

    this.draw();
    scene.add.existing(this);
  }

  setFocused(focused: boolean): this {
    this.focused = focused;
    this.draw();
    return this;
  }

  /** Changes the text, re-centred on whole pixels (e.g. a price that changes). */
  setLabel(text: string): this {
    this.label.setText(text);
    this.label.x = -Math.floor(this.label.width / 2);
    return this;
  }

  /** Colours the label, e.g. red for a price you can't afford. */
  setLabelTint(color: number): this {
    this.labelTint = color;
    this.draw();
    return this;
  }

  /** A disabled button looks greyed out and ignores clicks and Enter. */
  setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    if (!enabled) this.pressed = false;
    this.draw();
    return this;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Click from the keyboard: flash the pressed look briefly, then act. */
  press(): void {
    if (!this.enabled) return;
    this.pressed = true;
    this.draw();
    this.scene.time.delayedCall(80, () => {
      this.pressed = false;
      this.draw();
    });
    this.onClick();
  }

  /** Shows the frame of ui-button.png that matches the current state. */
  private draw(): void {
    const frame = !this.enabled
      ? ButtonFrame.Disabled
      : this.pressed
        ? ButtonFrame.Pressed
        : this.hovered
          ? ButtonFrame.Hover
          : ButtonFrame.Normal;
    this.box.setFrameIndex(frame);
    this.label.setTint(this.enabled ? this.labelTint : COLORS.textDim);

    // Focus: a gold ring 1 px outside the box, with the corners left out so
    // it follows the button's rounded corners. fillRect only, so every edge
    // is exactly one game pixel (stroked lines can blur across two).
    const g = this.focusRing.clear();
    if (this.focused) {
      const x = this.box.x;
      const y = this.box.y;
      const w = this.boxWidth;
      const h = this.boxHeight;
      g.fillStyle(COLORS.focus);
      g.fillRect(x, y - 1, w, 1).fillRect(x, y + h, w, 1);
      g.fillRect(x - 1, y, 1, h).fillRect(x + w, y, 1, h);
    }

    // Pushed in: the label drops by one pixel while pressed.
    this.label.y = this.labelY + (this.pressed ? 1 : 0);
  }
}
