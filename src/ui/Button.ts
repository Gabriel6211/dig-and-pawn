import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { fontSize, px } from '../scenes/layout';
import { COLORS } from './colors';
import { Panel } from './Panel';
import { PIXEL_FONT, PIXEL_FONT_SIZE, TEXT_HEIGHT } from './pixelFont';
import { type PixelIcon, pixelFrame, SHOP_THEME } from './shopTheme';
import { capCentredY, hex, shopText, type ShopTextStyle } from './shopText';
import { iconScale, type PanelStyle, uiArtScale } from './uiKit';

export interface ButtonOptions {
  label: string;
  onClick: () => void;
  /** Use even numbers so the button's centre is a whole pixel. */
  width?: number;
  height?: number;
  /** Text size: fontSize(8, k) by default (see layout.ts). */
  fontSize?: number;
  /** Bitmap font key: the pixel font by default (e.g. SHOP_FONT). */
  font?: string;
  /**
   * Draw the label in the shop redesign's font (shopText.ts) instead of a
   * bitmap font; its size and weight replace fontSize and font.
   */
  textStyle?: Omit<ShopTextStyle, 'color'>;
  /** UI scale (uiScale in scenes/layout.ts); the frame art grows with it. */
  k?: number;
  /** A UI kit icon (uiKit.ts) shown instead of the label, at the font's pixel size. */
  icon?: string;
  /** How big the icon's pixels are drawn: iconScale(k) by default. */
  iconScale?: number;
  /**
   * The shop redesign's flat look instead of the UI kit's wooden plaque: the
   * brief's pixel frame filled with `fill`, label in `text`. With a `pixelIcon`
   * the icon sits on the left and the label (and `subtitle`) left-aligned
   * after it, like the big Open shop / Go detecting buttons.
   */
  flat?: {
    fill: number;
    text: number;
    pixelIcon?: PixelIcon;
    /** Size of one icon pixel, in game pixels. */
    iconPixel?: number;
    subtitle?: string;
    subtitleColor?: number;
    subtitleSize?: number;
    /**
     * Space left and right of the icon and label. With it and no width the
     * button is as wide as its contents, like the mockup's padding: 0 16px.
     */
    padX?: number;
    /** Space between the icon and the label (with padX). */
    iconGap?: number;
  };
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
  private readonly box: Panel | null = null;
  private readonly flatBox: Phaser.GameObjects.Graphics | null = null;
  private readonly flat: ButtonOptions['flat'] | undefined;
  private readonly line: number;
  private subtitle: Phaser.GameObjects.BitmapText | null = null;
  /** Label x when it's left-aligned after a pixel icon, else null (centred). */
  private labelX: number | null = null;
  private readonly icon: Phaser.GameObjects.Image | null = null;
  private readonly label: Phaser.GameObjects.BitmapText | Phaser.GameObjects.Text;
  private readonly onClick: () => void;
  private readonly boxWidth: number;
  private readonly boxHeight: number;
  private labelY: number;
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
    this.flat = options.flat ? { ...options.flat } : undefined;
    const size = options.fontSize ?? fontSize(PIXEL_FONT_SIZE, k);
    this.label = options.textStyle
      ? shopText(scene, 0, 0, options.label, {
          ...options.textStyle,
          color: this.flat?.text ?? COLORS.text,
        })
      : new Phaser.GameObjects.BitmapText(
          scene,
          0,
          0,
          options.font ?? PIXEL_FONT,
          options.label,
          size,
        );
    const flatIcon = this.flat?.pixelIcon;
    const iconUnit = this.flat?.iconPixel ?? px(3, k);
    const iconSize = flatIcon ? flatIcon.size * iconUnit : 0;
    const padX = this.flat?.padX;
    const iconGap = flatIcon ? (this.flat?.iconGap ?? px(10, k)) : 0;
    this.boxWidth =
      options.width ??
      (padX === undefined
        ? px(256, k)
        : 2 * padX +
          iconSize +
          (options.label ? iconGap + Math.ceil(this.label.width) : 0));
    this.boxHeight = options.height ?? px(40, k);
    this.onClick = options.onClick;
    this.unit = uiArtScale(k);

    const left = -Math.floor(this.boxWidth / 2);
    const top = -Math.floor(this.boxHeight / 2);
    this.line = Math.max(2, px(2, k));
    let back: Phaser.GameObjects.GameObject;
    if (this.flat) {
      this.flatBox = new Phaser.GameObjects.Graphics(scene);
      back = this.flatBox;
    } else {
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
      back = this.box;
    }
    // Centre the label on whole pixels (origin 0.5 could land on half pixels).
    this.labelY =
      this.label instanceof Phaser.GameObjects.Text
        ? capCentredY(this.label, 0)
        : -Math.floor((TEXT_HEIGHT * size) / PIXEL_FONT_SIZE / 2);
    this.label.setPosition(-Math.floor(this.label.width / 2), this.labelY);
    this.add([back, this.label]);
    if (flatIcon) {
      // Icon on the left, label (and subtitle) left-aligned after it. A
      // button with no label (pause) gets its icon centred.
      const iconX =
        padX !== undefined
          ? options.label
            ? left + padX
            : -Math.floor(iconSize / 2)
          : left +
            Math.min(
              Math.max(
                this.line * 3,
                Math.round((this.boxHeight - iconSize) / 2),
              ),
              px(14, k),
            );
      const icon = new Phaser.GameObjects.Graphics(scene);
      drawPixelIcon(icon, flatIcon, iconX, -Math.floor(iconSize / 2), iconUnit);
      this.add(icon);
      this.labelX = iconX + iconSize + iconGap;
      this.label.x = this.labelX;
    }
    if (this.flat?.subtitle) {
      const subSize = this.flat.subtitleSize ?? size;
      this.subtitle = new Phaser.GameObjects.BitmapText(
        scene,
        this.labelX ?? 0,
        0,
        options.font ?? PIXEL_FONT,
        this.flat.subtitle,
        subSize,
      ).setTint(this.flat.subtitleColor ?? this.flat.text);
      if (this.labelX === null)
        this.subtitle.x = -Math.floor(this.subtitle.width / 2);
      const labelH = (TEXT_HEIGHT * size) / PIXEL_FONT_SIZE;
      const subH = (TEXT_HEIGHT * subSize) / PIXEL_FONT_SIZE;
      const gap = px(6, k);
      this.labelY = -Math.floor((labelH + gap + subH) / 2);
      this.label.y = this.labelY;
      this.subtitle.y = this.labelY + labelH + gap;
      this.add(this.subtitle);
    }
    if (this.flat) this.labelTint = this.flat.text;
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
    this.label.x = this.labelX ?? -Math.floor(this.label.width / 2);
    return this;
  }

  /** Recolours a flat button, e.g. the chosen filter chip. */
  setFill(fill: number, text: number): this {
    if (!this.flat) return this;
    this.flat.fill = fill;
    this.labelTint = text;
    this.draw();
    return this;
  }

  /** Changes the subtitle of a flat button (e.g. "Let customers in"). */
  setSubtitle(text: string): this {
    this.subtitle?.setText(text);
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
    if (this.flatBox && this.flat) {
      this.drawFlat(this.flatBox, this.flat.fill);
      return;
    }
    const look: PanelStyle = !this.enabled
      ? 'button-disabled'
      : this.pressed
        ? 'button-pressed'
        : this.hovered || this.focused
          ? 'button-hover'
          : 'button-normal';
    this.box?.setStyle(look);
    this.colourLabel(this.enabled ? this.labelTint : COLORS.textDim);
    // Pushed in: the label (or icon) drops by one frame pixel while pressed.
    const drop = this.pressed ? this.unit : 0;
    this.label.y = this.labelY + drop;
    if (this.icon) {
      this.icon.y = -Math.floor(this.icon.displayHeight / 2) + drop;
      this.icon.setAlpha(this.enabled ? 1 : 0.5);
    }
  }

  /** Colours the label: a tint for bitmap text, the fill colour for Text. */
  private colourLabel(color: number): void {
    if (this.label instanceof Phaser.GameObjects.Text) {
      this.label.setColor(hex(color));
    } else {
      this.label.setTint(color);
    }
  }

  /** The flat look: the pixel frame, lighter on hover/focus, pushed in when pressed. */
  private drawFlat(g: Phaser.GameObjects.Graphics, fill: number): void {
    const drop = this.pressed ? this.line : 0;
    const left = -Math.floor(this.boxWidth / 2);
    const top = -Math.floor(this.boxHeight / 2);
    g.clear();
    pixelFrame(
      g,
      left,
      top + drop,
      this.boxWidth,
      this.boxHeight - drop,
      fill,
      this.line,
    );
    if (this.enabled && (this.hovered || this.focused)) {
      g.fillStyle(0xffffff, 0.12).fillRect(
        left,
        top + drop,
        this.boxWidth,
        this.boxHeight - drop,
      );
    }
    if (this.focused) {
      g.fillStyle(SHOP_THEME.gold);
      g.fillRect(
        left - this.line,
        top - this.line,
        this.boxWidth + 2 * this.line,
        this.line,
      );
      g.fillRect(
        left - this.line,
        top + this.boxHeight,
        this.boxWidth + 2 * this.line,
        this.line,
      );
      g.fillRect(left - this.line, top, this.line, this.boxHeight);
      g.fillRect(left + this.boxWidth, top, this.line, this.boxHeight);
    }
    this.setAlpha(this.enabled ? 1 : 0.45);
    this.colourLabel(this.labelTint);
    this.label.y = this.labelY + drop;
  }
}

/** Draws a small pixel icon (shopTheme.ts) with its top-left at (x, y). */
export function drawPixelIcon(
  g: Phaser.GameObjects.Graphics,
  icon: PixelIcon,
  x: number,
  y: number,
  unit: number,
): Phaser.GameObjects.Graphics {
  for (const [rx, ry, w, h, color] of icon.rects) {
    g.fillStyle(color).fillRect(
      x + rx * unit,
      y + ry * unit,
      w * unit,
      h * unit,
    );
  }
  return g;
}
