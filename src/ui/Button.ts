import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { COLORS } from './colors';
import { PIXEL_FONT, PIXEL_FONT_SIZE, TEXT_HEIGHT } from './pixelFont';

export interface ButtonOptions {
  label: string;
  onClick: () => void;
  /** Use even numbers so the button's centre is a whole pixel. */
  width?: number;
  height?: number;
  /** Text size: 8 (default) or a whole-step size from fontSize() in layout.ts. */
  fontSize?: number;
}

/**
 * Placeholder button: a filled box with a pixel-font label.
 *
 * - Mouse: hovering lightens it, holding the mouse button down darkens it, and
 *   releasing over it clicks. Dragging off before releasing cancels the click.
 * - Keyboard: a Menu (ui/Menu.ts) draws the focus outline with setFocused()
 *   and calls press() on Enter/Space.
 * - Either way a click plays the UI click sound (A8).
 *
 * Emits 'hover' when the mouse enters it, so the Menu can move keyboard focus
 * there too and only one button ever looks selected.
 *
 * It's a Container (a group of game objects that move together), so x/y is
 * the button's centre and the parts inside use coordinates relative to it.
 */
export class Button extends Phaser.GameObjects.Container {
  private readonly box: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.BitmapText;
  private readonly onClick: () => void;
  private readonly boxWidth: number;
  private readonly boxHeight: number;
  private readonly labelY: number;
  private hovered = false;
  private pressed = false;
  private focused = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    options: ButtonOptions,
  ) {
    super(scene, x, y);
    this.boxWidth = options.width ?? 256;
    this.boxHeight = options.height ?? 40;
    this.onClick = options.onClick;

    this.box = new Phaser.GameObjects.Graphics(scene);
    const size = options.fontSize ?? PIXEL_FONT_SIZE;
    this.label = new Phaser.GameObjects.BitmapText(
      scene,
      0,
      0,
      PIXEL_FONT,
      options.label,
      size,
    ).setTint(COLORS.text);
    // Centre the label on whole pixels (origin 0.5 could land on half pixels).
    this.labelY = -Math.floor((TEXT_HEIGHT * size) / PIXEL_FONT_SIZE / 2);
    this.label.setPosition(-Math.floor(this.label.width / 2), this.labelY);
    this.add([this.box, this.label]);

    // The clickable area is the box. For a Container, setSize + setInteractive
    // makes a hit area centred on x/y.
    this.setSize(this.boxWidth, this.boxHeight);
    this.setInteractive({ useHandCursor: true });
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
      this.pressed = true;
      this.draw();
    });
    this.on('pointerup', () => {
      if (!this.pressed) return;
      this.pressed = false;
      this.draw();
      playSfx('uiClick');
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
    this.label.setTint(color);
    return this;
  }

  /** Click from the keyboard: flash the pressed look briefly, then act. */
  press(): void {
    this.pressed = true;
    this.draw();
    this.scene.time.delayedCall(80, () => {
      this.pressed = false;
      this.draw();
    });
    playSfx('uiClick');
    this.onClick();
  }

  /**
   * Redraws the box for the current state. Uses fillRect only, so every edge
   * is exactly one game pixel (stroked lines can blur across two pixels).
   */
  private draw(): void {
    const w = this.boxWidth;
    const h = this.boxHeight;
    const x = -w / 2;
    const y = -h / 2;
    const fill = this.pressed
      ? COLORS.buttonPressed
      : this.hovered
        ? COLORS.buttonHover
        : COLORS.button;

    const g = this.box.clear();
    if (this.focused) {
      // Focus outline: 1 px outside the box, plus a gold border.
      g.fillStyle(COLORS.focus).fillRect(x - 1, y - 1, w + 2, h + 2);
    } else {
      g.fillStyle(COLORS.buttonBorder).fillRect(x, y, w, h);
    }
    g.fillStyle(fill).fillRect(x + 1, y + 1, w - 2, h - 2);

    // Pushed in: the label drops by one pixel while pressed.
    this.label.y = this.labelY + (this.pressed ? 1 : 0);
  }
}
