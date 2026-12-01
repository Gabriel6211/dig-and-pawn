import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { fontSize, px } from '../scenes/layout';
import { COLORS } from './colors';
import { Panel } from './Panel';
import { PIXEL_FONT, PIXEL_FONT_SIZE, TEXT_HEIGHT } from './pixelFont';
import { iconScale, type PanelStyle, uiArtScale } from './uiKit';

export interface ButtonOptions {
  label: string;
  onClick: () => void;
  /** Use even numbers so the button's centre is a whole pixel. */
  width?: number;
  height?: number;
  /** Text size: fontSize(8, k) by default (see layout.ts). */
  fontSize?: number;
  /** UI scale (uiScale in scenes/layout.ts); the frame art grows with it. */
  k?: number;
  /** A UI kit icon (uiKit.ts) shown instead of the label, at the font's pixel size. */
  icon?: string;
  /** How big the icon's pixels are drawn: iconScale(k) by default. */
  iconScale?: number;
}

/**
 * A button from the UI kit (A7): a wooden plaque with a brass rim (Panel's
 * 'button-*' art) and a pixel-font label.
 *
 * - Mouse: hovering lights it up, holding the mouse button down pushes it in,
 *   and releasing over it clicks. Dragging off before releasing cancels.
 * - Keyboard: a Menu (ui/Menu.ts) focuses it with setFocused(), which shows
 *   the hover look, and calls press() on Enter/Space.
 * - Either way a click plays the UI click sound (A8).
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
  private readonly icon: Phaser.GameObjects.Image | null = null;
  private readonly label: Phaser.GameObjects.BitmapText;
  private readonly onClick: () => void;
  private readonly boxWidth: number;
  private readonly boxHeight: number;
  private readonly labelY: number;
  /** One frame pixel, in game pixels: how far it drops when pressed. */
  private readonly unit: number;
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
    const k = options.k ?? 1;
    this.boxWidth = options.width ?? px(256, k);
    this.boxHeight = options.height ?? px(40, k);
    this.onClick = options.onClick;
    this.unit = uiArtScale(k);

    const left = -Math.floor(this.boxWidth / 2);
    const top = -Math.floor(this.boxHeight / 2);
    this.box = new Panel(
      scene,
      left,
      top,
      this.boxWidth,
      this.boxHeight,
      'button-normal',
      k,
    );
    scene.children.remove(this.box); // it lives in this container instead
    const size = options.fontSize ?? fontSize(PIXEL_FONT_SIZE, k);
    this.label = new Phaser.GameObjects.BitmapText(
      scene,
      0,
      0,
      PIXEL_FONT,
      options.label,
      size,
    );
    // Centre the label on whole pixels (origin 0.5 could land on half pixels).
    this.labelY = -Math.floor((TEXT_HEIGHT * size) / PIXEL_FONT_SIZE / 2);
    this.label.setPosition(-Math.floor(this.label.width / 2), this.labelY);
    this.add([this.box, this.label]);
    if (options.icon) {
      const scale = options.iconScale ?? iconScale(k);
      const half = (8 * scale) / 2; // small icons are 8x8 (uiIcons.ts)
      this.icon = new Phaser.GameObjects.Image(
        scene,
        -half,
        -half,
        options.icon,
      )
        .setOrigin(0)
        .setScale(scale);
      this.add(this.icon);
    }

    // The clickable area is the box. For a Container, setSize + setInteractive
    // makes a hit area centred on x/y. No hand cursor: the pixel cursor
    // (cursor.ts) stays, and the button's hover look shows it's clickable.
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

  /** Greys the button out and ignores clicks and Enter while disabled. */
  setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    if (!enabled) this.pressed = false;
    this.draw();
    return this;
  }

  get isEnabled(): boolean {
    return this.enabled;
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

  /** Click from the keyboard: flash the pressed look briefly, then act. */
  press(): void {
    if (!this.enabled) return;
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
   * Picks the frame art and label colour for the current state. Keyboard
   * focus looks the same as mouse hover, so only one button ever looks lit.
   */
  private draw(): void {
    const look: PanelStyle = !this.enabled
      ? 'button-disabled'
      : this.pressed
        ? 'button-pressed'
        : this.hovered || this.focused
          ? 'button-hover'
          : 'button-normal';
    this.box.setStyle(look);
    this.label.setTint(this.enabled ? this.labelTint : COLORS.textDim);
    // Pushed in: the label (or icon) drops by one frame pixel while pressed.
    const drop = this.pressed ? this.unit : 0;
    this.label.y = this.labelY + drop;
    if (this.icon) {
      this.icon.y = -Math.floor(this.icon.displayHeight / 2) + drop;
      this.icon.setAlpha(this.enabled ? 1 : 0.5);
    }
  }
}
