import Phaser from 'phaser';
import { SHOP_INTERIOR } from '../art/shopInterior';
import { drawPixelIcon } from '../ui/Button';
import { generatePixelTexture } from '../ui/itemArt';
import { PIXEL_FONT_BOLD, PIXEL_FONT_SIZE, TEXT_HEIGHT } from '../ui/pixelFont';
import type { PixelIcon } from '../ui/shopTheme';
import { px, shopSpriteScale } from './layout';

/*
 * The shop room, as in the owner's redesign mockup
 * (docs/design/shop-redesign/pawnshop-ui-mockup.html). Its 1600x900 numbers
 * are used at 0.6 (our 960x540 design pixels), then scaled by the UI scale k
 * like the rest of the shop, so the room fills the screen at every size.
 * The wall and floor are flat colours with soft stripes, not pixel tiles.
 */

/** Where the wallpaper ends, the floor starts and the scene ends. */
const WALL_BOTTOM = 178;
const FLOOR_TOP = 218.4;
const FLOOR_BOTTOM = 282;
/** The counter (left), from the mockup. */
const COUNTER = { x: 57.6, y: 186, width: 148.8, height: 58.8 };
/** The shopkeeper's centre and head top, from the mockup's keeper picture. */
const KEEPER = { x: 101, headTop: 146 };
/** The player sprite's figure, head to feet, in its 72x72 frame. */
const KEEPER_FIGURE_HEIGHT = 62;
/** The register (16x15 art), on the counter right of the keeper. */
const REGISTER = { x: 149, width: 38 };
const CLOCK = { x: 141.6, y: 84, size: 29 };
/** The door (right): its frame's box. */
const DOOR = { x: 798, y: 100.8, width: 62.4, height: 117.6 };
/** The OPEN / CLOSED card on the door. */
const CARD = {
  x: DOOR.x + 2.4,
  y: DOOR.y + 25.2,
  width: 57.6,
  height: 17,
};
/** Two lamps hanging from the ceiling, either side of the PAWN SHOP sign. */
const LAMP_XS = [362, 598];
const LAMP = { cordBottom: 62, shadeWidth: 22, shadeHeight: 10 };
const WARM = 0xffd27a;

/**
 * Registers the interior textures (the clock) and the register seen from the
 * back. BootScene calls it once.
 */
export function registerShopArt(scene: Phaser.Scene): void {
  for (const [key, map] of Object.entries(SHOP_INTERIOR)) {
    generatePixelTexture(scene, key, map);
  }
  // The owner's register_back_16x15.png (redesign), pixel for pixel. Its
  // colours aren't Endesga, so it's drawn from rectangles, not a pixel map.
  if (!scene.textures.exists('shop-register-back')) {
    const g = scene.make.graphics({}, false);
    drawPixelIcon(g, REGISTER_BACK, 0, 0, 1);
    g.generateTexture('shop-register-back', 16, 15);
    g.destroy();
  }
}

/** The register from behind, from the redesign mockup's SVG (16x15). */
const REGISTER_BACK: PixelIcon = {
  size: 16,
  rects: [
    [3, 0, 10, 4, 0x1a0f0a],
    [4, 1, 8, 2, 0x1f3a22],
    [5, 1, 1, 1, 0x7cf07a],
    [7, 1, 1, 1, 0x7cf07a],
    [8, 2, 1, 1, 0x7cf07a],
    [10, 1, 1, 1, 0x7cf07a],
    [7, 4, 2, 2, 0x5a3418],
    [1, 5, 14, 6, 0x1a0f0a],
    [2, 6, 12, 4, 0xe89a30],
    [2, 6, 12, 1, 0xf7bd57],
    [4, 8, 8, 1, 0xb8681f],
    [0, 10, 16, 5, 0x1a0f0a],
    [1, 11, 14, 3, 0xd98a2b],
    [1, 11, 14, 1, 0xf0a63a],
  ],
};

/**
 * The shop room: wall, wainscot and floor across the whole window (layout),
 * two hanging lamps, the clock, the counter with you and the register, and
 * the door with its OPEN / CLOSED card. Everything is added to `content`
 * (the shop's safe-area container); create it before the cases.
 */
export class ShopRoom {
  /** Things standing against the wall that the counter overlaps. */
  readonly behindCounter: Phaser.GameObjects.Container;
  private readonly k: number;
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly signText: Phaser.GameObjects.BitmapText;

  constructor(
    scene: Phaser.Scene,
    content: Phaser.GameObjects.Container,
    k: number,
    smallFont: number,
  ) {
    this.k = k;
    const p = (n: number) => this.p(n);
    this.back = scene.add.graphics();
    content.add(this.back);

    // The clock, at a whole-number scale near the mockup's size.
    const clockScale = Math.max(1, Math.round(p(CLOCK.size) / 24));
    content.add(
      scene.add
        .image(p(CLOCK.x), p(CLOCK.y), 'shop-clock')
        .setOrigin(0)
        .setScale(clockScale),
    );

    // The door: a dark frame, the door, a window, two panels, a brass knob,
    // the threshold; then the cream OPEN / CLOSED card on a string.
    const g = scene.add.graphics();
    content.add(g);
    const box = (x: number, y: number, w: number, h: number, c: number) =>
      g.fillStyle(c).fillRect(p(x), p(y), p(w), p(h));
    const ring = (x: number, y: number, w: number, h: number, c: number) => {
      const t = Math.max(1, p(2.4));
      g.fillStyle(c)
        .fillRect(p(x), p(y), p(w), t)
        .fillRect(p(x), p(y + h) - t, p(w), t)
        .fillRect(p(x), p(y), t, p(h))
        .fillRect(p(x + w) - t, p(y), t, p(h));
    };
    const d = DOOR;
    box(d.x, d.y, d.width, d.height, 0x2d1712);
    box(d.x + 4.8, d.y + 4.8, d.width - 9.6, d.height - 4.8, 0x6b3a2c);
    box(d.x + 12, d.y + 12, 38.4, 36, 0x2b4f78);
    ring(d.x + 12, d.y + 12, 38.4, 36, 0x4a2a20);
    ring(d.x + 12, d.y + 56.4, 38.4, 24, 0x4a2a20);
    ring(d.x + 12, d.y + 86.4, 38.4, 24, 0x4a2a20);
    box(d.x + 49.2, d.y + 67.2, 4.8, 4.8, 0xf5c542);
    box(d.x - 3, FLOOR_TOP - 1.2, d.width + 6, 4.8, 0x2a130e);
    box(d.x + 30, d.y + 10.8, 1.2, 14.4, 0xc9a24a);
    const line = Math.max(1, p(1.8));
    g.fillStyle(0x0a0d18).fillRect(
      p(CARD.x) - line,
      p(CARD.y) - line,
      p(CARD.width) + 2 * line,
      p(CARD.height) + 2 * line,
    );
    box(CARD.x, CARD.y, CARD.width, CARD.height, 0xf1e4c8);
    this.signText = scene.add.bitmapText(0, 0, PIXEL_FONT_BOLD, '', smallFont);
    const textH = (TEXT_HEIGHT * smallFont) / PIXEL_FONT_SIZE;
    this.signText.y = Math.round(p(CARD.y + CARD.height / 2) - textH / 2);
    content.add(this.signText);
    this.setOpen(false);

    this.behindCounter = scene.add.container();
    content.add(this.behindCounter);

    // You, behind the counter: the player's idle frame, big like the
    // customers, legs hidden by the counter.
    const scale = shopSpriteScale(k);
    content.add(
      scene.add
        .image(
          p(KEEPER.x),
          p(KEEPER.headTop) + KEEPER_FIGURE_HEIGHT * scale,
          'char-player',
          0,
        )
        .setOrigin(0.5, 1)
        .setScale(scale),
    );

    // The counter: dark front with two panels and a lip on top; a green
    // banker's lamp on it, left of you, and the register right of you.
    const c = COUNTER;
    const counter = scene.add.graphics();
    content.add(counter);
    const cbox = (x: number, y: number, w: number, h: number, col: number) =>
      counter.fillStyle(col).fillRect(p(x), p(y), p(w), p(h));
    const outline = Math.max(1, p(1.8));
    counter
      .fillStyle(0x0a0d18)
      .fillRect(
        p(c.x) - outline,
        p(c.y) - outline,
        p(c.width) + 2 * outline,
        p(c.height) + 2 * outline,
      );
    cbox(c.x, c.y, c.width, c.height, 0x3c2230);
    cbox(c.x + 4.8, c.y + 4, 64.8, c.height - 8, 0x4a2a3a);
    cbox(c.x + 79.2, c.y + 4, 64.8, c.height - 8, 0x4a2a3a);
    counter
      .fillStyle(0x000000, 0.3)
      .fillRect(p(c.x), p(c.y + c.height) - p(2), p(c.width), p(2));
    cbox(c.x - 4.8, c.y - 3.6, c.width + 9.6, 6, 0x2a1520);
    cbox(70, c.y - 6, 12, 3, 0xb8681f);
    cbox(75, c.y - 20, 2.4, 14, 0xd9a441);
    cbox(66, c.y - 26, 20, 7, 0x3e8948);
    cbox(66, c.y - 26, 20, 2, 0x63c74d);
    cbox(68, c.y - 19.5, 16, 1.5, 0xfee761);
    const regScale = Math.max(1, Math.round(p(REGISTER.width) / 16));
    content.add(
      scene.add
        .image(p(REGISTER.x), p(c.y - 3.6), 'shop-register-back')
        .setOrigin(0, 1)
        .setScale(regScale),
    );
  }

  /** The door card: OPEN (green) during the shop day, CLOSED (red) otherwise. */
  setOpen(open: boolean): void {
    this.signText
      .setText(open ? 'OPEN' : 'CLOSED')
      .setTint(open ? 0x2e8a3a : 0xb3261e);
    this.signText.x = Math.round(
      this.p(CARD.x + CARD.width / 2) - this.signText.width / 2,
    );
  }

  /** The middle of the door: where customers come in and leave. */
  get doorX(): number {
    return this.p(DOOR.x + DOOR.width / 2);
  }

  /** The door's threshold. */
  get doorY(): number {
    return this.p(FLOOR_TOP);
  }

  private p(length: number): number {
    return px(length, this.k);
  }

  /**
   * Draws the wall, wainscot and floor across the screen (brief §3), and the
   * hanging lamps. `safeX`/`safeY` turn screen edges into the container's
   * coordinates; the wallpaper and the lamp cords reach up to the top edge.
   */
  layout(screenWidth: number, safeX: number, safeY: number): void {
    const p = (n: number) => this.p(n);
    const k = this.k;
    const g = this.back.clear();
    const left = -safeX;
    const top = -safeY;
    const band = (y0: number, y1: number, color: number, alpha = 1) =>
      g.fillStyle(color, alpha).fillRect(left, y0, screenWidth, y1 - y0);
    const stripes = (
      y0: number,
      y1: number,
      every: number,
      thick: number,
      offset: number,
      color: number,
    ) => {
      g.fillStyle(color);
      // Counted from the safe area's x 0, so they don't shift with the window.
      const start = Math.floor(left / every) * every;
      for (let x = start + offset; x < left + screenWidth; x += every) {
        g.fillRect(Math.round(x), y0, Math.max(1, Math.round(thick)), y1 - y0);
      }
    };
    // Wallpaper: dark green with thin lighter stripes, a darker band on top.
    band(top, p(WALL_BOTTOM), 0x1c3832);
    stripes(top, p(WALL_BOTTOM), 8.4 * k, 1.8 * k, 0, 0x234339);
    band(top, p(6), 0x13251f);
    // Wainscot: a rail, wood panels, a dark line at the bottom.
    band(p(WALL_BOTTOM - 0.4), p(WALL_BOTTOM + 4.4), 0x8a4a36);
    band(p(WALL_BOTTOM + 4.4), p(FLOOR_TOP), 0x57291f);
    stripes(
      p(WALL_BOTTOM + 4.4),
      p(FLOOR_TOP - 3.6),
      31.2 * k,
      24 * k,
      3.6 * k,
      0x6a3528,
    );
    band(p(FLOOR_TOP - 3.6), p(FLOOR_TOP), 0x3a1912);
    // Floor: boards with thin lines, darker towards the top and the bottom.
    band(p(FLOOR_TOP), p(FLOOR_BOTTOM), 0x6b3527);
    for (let y = FLOOR_TOP + 11.4; y < FLOOR_BOTTOM; y += 13.2) {
      band(p(y), p(y) + Math.max(1, p(1.8)), 0x5a2a1f);
    }
    stripes(p(FLOOR_TOP), p(FLOOR_BOTTOM), 48 * k, 1.8 * k, 0, 0x5a2a1f);
    const depth = FLOOR_BOTTOM - FLOOR_TOP;
    for (let i = 0; i < 8; i++) {
      const t = i / 8;
      const y0 = FLOOR_TOP + t * depth;
      const alpha = t < 0.4 ? 0.28 * (1 - t / 0.4) : 0.32 * ((t - 0.4) / 0.6);
      band(p(y0), p(y0 + depth / 8), 0x000000, alpha);
    }

    // The hanging lamps: a cord from the top of the screen, a brass shade,
    // and soft warm light falling down the wall.
    for (const x of LAMP_XS) {
      const cx = p(x);
      const shadeTop = p(LAMP.cordBottom);
      const shadeW = p(LAMP.shadeWidth);
      const shadeH = p(LAMP.shadeHeight);
      const bulbY = shadeTop + shadeH;
      for (let i = 0; i < 5; i++) {
        const spread = shadeW * (0.7 + i * 0.45);
        const reach = p(96) - i * p(10);
        g.fillStyle(WARM, 0.04).fillPoints(
          [
            { x: cx - shadeW / 2 + p(2), y: bulbY },
            { x: cx + shadeW / 2 - p(2), y: bulbY },
            { x: cx + spread, y: bulbY + reach },
            { x: cx - spread, y: bulbY + reach },
          ],
          true,
        );
      }
      for (const [r, a] of [
        [24, 0.05],
        [15, 0.08],
        [8, 0.12],
      ]) {
        g.fillStyle(WARM, a).fillCircle(cx, bulbY, p(r));
      }
      const cord = Math.max(2, p(2));
      g.fillStyle(0x0a0d18).fillRect(cx - cord / 2, top, cord, shadeTop - top);
      const sx = cx - Math.round(shadeW / 2);
      const o = Math.max(1, p(1.8));
      g.fillStyle(0x0a0d18).fillRect(
        sx - o,
        shadeTop - o,
        shadeW + 2 * o,
        shadeH + 2 * o,
      );
      g.fillStyle(0xb8681f).fillRect(sx, shadeTop, shadeW, shadeH);
      g.fillStyle(0xd9a441).fillRect(sx, shadeTop, shadeW, Math.max(1, p(3)));
      g.fillStyle(0xfff1a8).fillRect(cx - p(4), bulbY, p(8), Math.max(2, p(3)));
    }
  }
}
