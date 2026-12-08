import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { makeClickable } from '../ui/clickable';
import { drawPixelIcon } from '../ui/Button';
import { drawTicket, PAPER, TIP_WEIGHT } from '../ui/menuStyle';
import { type PixelIcon, SHOP_THEME } from '../ui/shopTheme';
import { px } from './layout';

export type Rect = PixelIcon['rects'][number];

const OUTLINE = SHOP_THEME.outline;
/** The line around a lit prop. */
const GLOW = 0xf7d27a;

/** A prop's art, in art pixels, back to front. */
export interface PropArt {
  width: number;
  height: number;
  rects: Rect[];
  /**
   * A texture key: drawn instead of rects, for art made as a picture (P9's
   * map). Lit, it gets the same gold line, traced around its shape.
   */
  image?: string;
  /** Game pixels per art pixel. */
  scale: number;
  /** A shadow on the floor, as wide as this. */
  shadow?: number;
}

/**
 * The whole prop lit up (hover, focus): every colour lighter, and a gold
 * line around it, made of its outline drawn one art pixel bigger underneath.
 */
function litRects(rects: Rect[]): Rect[] {
  const isOutline = ([, , , , color]: Rect) => color === OUTLINE;
  const glow = rects
    .filter(isOutline)
    .map(([x, y, w, h]): Rect => [x - 1, y - 1, w + 2, h + 2, GLOW]);
  const lit = rects.map((rect): Rect => {
    if (isOutline(rect)) return rect;
    const [x, y, w, h, color] = rect;
    return [x, y, w, h, lighter(color)];
  });
  return [...glow, ...lit];
}

/** The colour mixed with a quarter of warm white. */
function lighter(color: number): number {
  const mix = (shift: number, to: number) => {
    const from = (color >> shift) & 0xff;
    return Math.round(from + (to - from) * 0.25) << shift;
  };
  return mix(16, 0xff) | mix(8, 0xf1) | mix(0, 0xc8);
}

export interface ShopPropOptions {
  /** The tooltip. */
  name: string;
  /** The UI scale the shop was built at. */
  k: number;
  /** The shop's body text, for the tooltip. */
  body: { font: string; size: number; height: number };
  /** The tooltip goes here, above the customers. */
  overlay: Phaser.GameObjects.Container;
  /** The tooltip goes below it instead of above. */
  tipBelow?: boolean;
  onOpen: () => void;
}

/**
 * A thing in the shop to click, or Tab to and press Enter. All of it lights
 * up and a tooltip shows while it's pointed at.
 *
 * x/y is the middle of its base. The shop's Menu treats it like a Button.
 */
export class ShopProp extends Phaser.GameObjects.Container {
  private readonly normal:
    Phaser.GameObjects.Graphics | Phaser.GameObjects.Container;
  private readonly lit:
    Phaser.GameObjects.Graphics | Phaser.GameObjects.Container;
  private readonly tip: Phaser.GameObjects.Container;
  private readonly k: number;
  private readonly onOpen: () => void;
  private hovered = false;
  private focused = false;
  private pressed = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    art: PropArt,
    options: ShopPropOptions,
  ) {
    super(scene, x, y);
    this.k = options.k;
    this.onOpen = options.onOpen;
    const { width, height, scale: s, shadow = 0 } = art;
    const left = -(width / 2) * s;
    const top = -height * s;
    const draw = (rects: Rect[]) => {
      const g = scene.make.graphics({}, false);
      g.fillStyle(0x000000, 0.35).fillRect(
        (-shadow / 2) * s,
        -s,
        shadow * s,
        2 * s,
      );
      return drawPixelIcon(g, { size: height, rects }, left, top, s);
    };
    if (art.image) {
      this.normal = this.picture(art.image, left, top, s, false);
      this.lit = this.picture(art.image, left, top, s, true);
    } else {
      this.normal = draw(art.rects);
      this.lit = draw(litRects(art.rects));
    }

    this.add([this.normal, this.lit]);

    const { body, overlay } = options;
    const padX = px(8, this.k);
    const label = scene.add
      .bitmapText(padX, px(6, this.k), body.font, options.name, body.size)
      .setTint(PAPER.value);
    const tipW = Math.ceil(label.width) + 2 * padX;
    const tipH = body.height + px(12, this.k);
    const tipX = Math.max(x - Math.floor(tipW / 2), px(8, this.k));
    const tipGap = px(6, this.k);
    const tipY = options.tipBelow ? y + tipGap : y + top - tipH - tipGap;
    const paper = scene.make.graphics({}, false);
    drawTicket(paper, 0, 0, tipW, tipH, this.k, TIP_WEIGHT);
    this.tip = scene.add.container(tipX, tipY, [paper, label]);
    overlay.add(this.tip);

    // A Container's hit area is centred on it, so it's shifted up here.
    this.setSize(width * s, height * s);
    this.setInteractive(
      new Phaser.Geom.Rectangle(0, -(height / 2) * s, width * s, height * s),
      Phaser.Geom.Rectangle.Contains,
    );
    makeClickable(this);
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
    // Only a press that began here counts: not an item dropped on it.
    this.on('pointerdown', () => (this.pressed = true));
    this.on('pointerup', () => {
      if (this.pressed) this.press();
      this.pressed = false;
    });
    this.draw();
    scene.add.existing(this);
  }

  setFocused(focused: boolean): this {
    this.focused = focused;
    this.draw();
    return this;
  }

  press(): void {
    playSfx('uiClick');
    this.onOpen();
  }

  /**
   * A picture prop, lit or not. The gold line is its shape filled gold and
   * drawn one art pixel off in each direction, underneath.
   */
  private picture(
    key: string,
    left: number,
    top: number,
    s: number,
    lit: boolean,
  ): Phaser.GameObjects.Container {
    const image = (dx: number, dy: number) =>
      this.scene.make
        .image({ key, x: left + dx, y: top + dy }, false)
        .setOrigin(0)
        .setScale(s);
    const glow = lit
      ? [
          [-s, 0],
          [s, 0],
          [0, -s],
          [0, s],
        ].map(([dx, dy]) => image(dx, dy).setTintFill(GLOW))
      : [];
    return this.scene.make.container({}, false).add([...glow, image(0, 0)]);
  }

  private draw(): void {
    const on = this.hovered || this.focused;
    this.normal.setVisible(!on);
    this.lit.setVisible(on);
    this.tip.setVisible(on);
  }
}
