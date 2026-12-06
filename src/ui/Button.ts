import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { fontSize, px } from '../scenes/layout';
import { makeClickable } from './clickable';
import { COLORS } from './colors';
import { Panel } from './Panel';
import { PIXEL_FONT, PIXEL_FONT_SIZE, TEXT_HEIGHT } from './pixelFont';
import { type PixelIcon, pixelFrame, SHOP_THEME } from './shopTheme';
import { iconScale, type PanelStyle, uiArtScale } from './uiKit';

export interface ButtonOptions {
  label: string;
  onClick: () => void;
  /** Use even numbers so the button's centre is a whole pixel. */
  width?: number;
  height?: number;
  /** Text size: fontSize(8, k) by default (see layout.ts). */
  fontSize?: number;
  /** Bitmap font key: the pixel font by default (e.g. PIXEL_FONT_BOLD). */
  font?: string;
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
    subtitleFont?: string;
    /**
     * Space left and right of the icon and label. With it and no width the
     * button is as wide as its contents, like the mockup's padding: 0 16px.
     */
    padX?: number;
    /** Space between the icon and the label (with padX). */
    iconGap?: number;
    /** Centres the icon and label together in the button's width (A15). */
    centred?: boolean;
    /** The thick-edged look of the title and pause menus instead of pixelFrame (A15). */
    chunky?: ChunkyStyle;
  };
}

/** Colours and thicknesses (game pixels) of a chunky menu button (A15). */
export interface ChunkyStyle {
  /** A state, not an action: it doesn't light up or sink. */
  inert?: boolean;
  outline: number;
  /** Outline while hovered or focused. */
  focusOutline: number;
  line: number;
  /** The light line along the inner top, if any. */
  highlight?: number;
  /** The thick shaded edge along the inner bottom. */
  edge: number;
  edgeSize: number;
  /** Hard shadow below the button, in the outline colour. */
  drop?: number;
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
  private subtitleY = 0;
  /** Label x when it's left-aligned after a pixel icon, else null (centred). */
  private labelX: number | null = null;
  /** The flat look's icon, its drawn place and the gap after it, when centred. */
  private flatIcon: Phaser.GameObjects.Graphics | null = null;
  private centredIcon: { left: number; width: number; gap: number } | null =
    null;
  private readonly icon: Phaser.GameObjects.Image | null = null;
  private readonly label: Phaser.GameObjects.BitmapText;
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
    this.label = new Phaser.GameObjects.BitmapText(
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
    this.labelY = -Math.floor((TEXT_HEIGHT * size) / PIXEL_FONT_SIZE / 2);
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
      if (this.flat?.centred) {
        this.centredIcon = { left: iconX, width: iconSize, gap: iconGap };
      }
      const icon = new Phaser.GameObjects.Graphics(scene);
      this.flatIcon = icon;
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
        this.flat.subtitleFont ?? options.font ?? PIXEL_FONT,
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
      this.subtitleY = this.labelY + labelH + gap;
      this.subtitle.y = this.subtitleY;
      this.add(this.subtitle);
    }
    if (this.flat) this.labelTint = this.flat.text;
    this.centreContents();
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
    // makes a hit area centred on x/y.
    this.setSize(this.boxWidth, this.boxHeight);
    makeClickable(this, { when: () => this.enabled });
    this.on('pointerover', (pointer: Phaser.Input.Pointer) => {
      // Touch has no hover (M3): a finger landing would light it, and an
      // overlay opened by the tap can catch the lift, so it stayed lit.
      if (pointer.wasTouch) return;
      this.hovered = true;
      this.emit('hover');
      this.draw();
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.pressed = false;
      this.draw();
      this.emit('unhover');
    });
    this.on('pointerdown', () => {
      if (!this.enabled || this.flat?.chunky?.inert) return;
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
    const changed = this.focused !== focused;
    this.focused = focused;
    this.draw();
    if (changed) this.emit('focuschange');
    return this;
  }

  /** Greys the button out and ignores clicks and Enter while disabled. */
  setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    if (!enabled) this.pressed = false;
    this.draw();
    return this;
  }

  get isFocused(): boolean {
    return this.focused;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Changes the text, re-centred on whole pixels (e.g. a price that changes). */
  setLabel(text: string): this {
    this.label.setText(text);
    this.label.x = this.labelX ?? -Math.floor(this.label.width / 2);
    this.centreContents();
    return this;
  }

  /** Centres a `centred` button's icon and text as one block. */
  private centreContents(): void {
    if (!this.centredIcon || !this.flatIcon) return;
    const { left, width, gap } = this.centredIcon;
    const textWidth = Math.max(this.label.width, this.subtitle?.width ?? 0);
    const start = -Math.floor((width + gap + textWidth) / 2);
    this.flatIcon.x = start - left;
    this.labelX = start + width + gap;
    this.label.x = this.labelX;
    if (this.subtitle) this.subtitle.x = this.labelX;
  }

  /** Swaps a chunky button's colours, e.g. when its price becomes affordable. */
  setChunky(chunky: ChunkyStyle, fill: number, text: number): this {
    if (!this.flat) return this;
    this.flat.chunky = chunky;
    return this.setFill(fill, text);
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
    if (this.flatBox && this.flat?.chunky) {
      this.drawChunky(this.flatBox, this.flat.fill, this.flat.chunky);
      return;
    }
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
    this.label.setTint(this.enabled ? this.labelTint : COLORS.textDim);
    // Pushed in: the label (or icon) drops by one frame pixel while pressed.
    const drop = this.pressed ? this.unit : 0;
    this.label.y = this.labelY + drop;
    if (this.icon) {
      this.icon.y = -Math.floor(this.icon.displayHeight / 2) + drop;
      this.icon.setAlpha(this.enabled ? 1 : 0.5);
    }
  }

  /** The title and pause menus' look: thick outline, lit top, heavy bottom edge. */
  private drawChunky(
    g: Phaser.GameObjects.Graphics,
    fill: number,
    style: ChunkyStyle,
  ): void {
    const { line, edgeSize, drop = 0 } = style;
    const lit = this.enabled && (this.hovered || this.focused);
    const sink = this.pressed ? line : 0;
    const x = -Math.floor(this.boxWidth / 2);
    const y = -Math.floor(this.boxHeight / 2) + sink;
    const w = this.boxWidth;
    const h = this.boxHeight;
    const innerW = w - 2 * line;
    g.clear();
    if (drop > sink) {
      g.fillStyle(style.outline).fillRect(x, y, w, h + drop - sink);
    }
    g.fillStyle(lit ? style.focusOutline : style.outline);
    g.fillRect(x, y, w, h);
    g.fillStyle(fill).fillRect(x + line, y + line, innerW, h - 2 * line);
    if (lit && !style.inert) {
      g.fillStyle(0xffffff, 0.14);
      g.fillRect(x + line, y + line, innerW, h - 2 * line);
    }
    if (style.highlight !== undefined) {
      g.fillStyle(style.highlight).fillRect(x + line, y + line, innerW, line);
    }
    g.fillStyle(style.edge);
    g.fillRect(x + line, y + h - line - edgeSize, innerW, edgeSize);
    // The face is the part above the edge, so the contents sit a bit higher.
    const lift = Math.round((edgeSize - (style.highlight ? line : 0)) / 2);
    this.setAlpha(this.enabled ? 1 : 0.45);
    this.label.setTint(this.labelTint);
    this.label.y = this.labelY + sink - lift;
    if (this.subtitle) this.subtitle.y = this.subtitleY + sink - lift;
    if (this.flatIcon) this.flatIcon.y = sink - lift;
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
      // Around the pressed frame, not the resting one, so it drops with it.
      g.fillStyle(SHOP_THEME.gold);
      g.fillRect(
        left - this.line,
        top + drop - this.line,
        this.boxWidth + 2 * this.line,
        this.line,
      );
      g.fillRect(
        left - this.line,
        top + this.boxHeight,
        this.boxWidth + 2 * this.line,
        this.line,
      );
      g.fillRect(
        left - this.line,
        top + drop,
        this.line,
        this.boxHeight - drop,
      );
      g.fillRect(
        left + this.boxWidth,
        top + drop,
        this.line,
        this.boxHeight - drop,
      );
    }
    this.setAlpha(this.enabled ? 1 : 0.45);
    this.label.setTint(this.labelTint);
    // Everything inside moves down with the pressed frame, not just the label.
    this.label.y = this.labelY + drop;
    if (this.subtitle) this.subtitle.y = this.subtitleY + drop;
    if (this.flatIcon) this.flatIcon.y = drop;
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
