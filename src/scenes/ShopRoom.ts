import Phaser from 'phaser';
import { SHOP_INTERIOR, shopDecor } from '../art/shopInterior';
import { drawPixelIcon } from '../ui/Button';
import { generatePixelTexture } from '../ui/itemArt';
import type { PixelIcon } from '../ui/shopTheme';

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
import { artScale, floorX, px } from './layout';

export { floorX };

// Design pixels of the 960x540 safe area, scaled by k like the rest of the
// shop. The room fills y 0-282 (the shop redesign); the tray is below it. The art itself is drawn at a whole-number scale (artScale).

/** The front door on the back wall; customers come and go through it. */
export const DOOR = { x: 896, width: 48, height: 96 };
/** Where the back wall meets the floor, and where the floor ends. */
const FLOOR_TOP = 194;
const FLOOR_BOTTOM = 282;
/** Where things standing in front of the back wall (the plant) touch the floor. */
const WALL_FOOT = 210;
const WAINSCOT_HEIGHT = 48;
const COUNTER = { x: 16, bottom: 250, height: 80, top: 33 };
/** The register (16x15 art) on the counter, right of the shopkeeper. */
const REGISTER = { x: 68 };
const CLOCK = { x: 56, y: 110 };
/** The framed treasure map, on the wall next to the clock. */
const MAP = { x: 88, y: 106 };
/** The OPEN / CLOSED sign hangs in the door's window, from a nail. */
const SIGN = { x: 8, y: 8 };
/** You, behind the counter, between the lamp and the till (feet hidden). */
const SHOPKEEPER = { x: 50, feet: 236 };
const SCONCE = { y: 126, width: 12 };
const PLANT = { x: 870, height: 36 };

/**
 * Registers the interior (`shop-*`) textures, the register included.
 * BootScene calls it once.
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

/**
 * The shop room (A6): wallpaper, wainscot and floor across the whole screen,
 * the counter, the door, a glass display case per shelf, and the extras that
 * come with more shelves (see shopDecor). Everything is added to `content`
 * (the shop's safe-area container), so create it before the shop's own UI.
 */
export class ShopRoom {
  private readonly k: number;
  private readonly s: number;
  private readonly wallpaper: Phaser.GameObjects.TileSprite;
  private readonly wainscot: Phaser.GameObjects.TileSprite;
  private readonly floor: Phaser.GameObjects.TileSprite;
  private readonly sign: Phaser.GameObjects.Image;

  /** `shelfXs`: the centre of each shelf in game pixels, one case each. */
  constructor(
    scene: Phaser.Scene,
    content: Phaser.GameObjects.Container,
    k: number,
    shelfXs: number[],
  ) {
    this.k = k;
    this.s = artScale(k);
    const s = this.s;
    const tiles = (key: string) =>
      scene.add.tileSprite(0, 0, 1, 1, key).setOrigin(0).setTileScale(s);
    this.wallpaper = tiles('shop-wallpaper');
    this.wainscot = tiles('shop-wainscot');
    this.floor = tiles('shop-floor');
    content.add([this.wallpaper, this.wainscot, this.floor]);

    const image = (key: string, x: number, y: number) => {
      const img = scene.add
        .image(Math.round(x), y, key)
        .setOrigin(0)
        .setScale(s);
      content.add(img);
      return img;
    };
    const decor = shopDecor(shelfXs.length);
    image('shop-clock', this.x(CLOCK.x), this.p(CLOCK.y));
    if (decor.map) image('shop-map', this.x(MAP.x), this.p(MAP.y));
    // The door is set into the wall: its bottom is where the wall ends.
    const doorX = this.x(DOOR.x);
    const doorTop = this.doorY - DOOR.height * s;
    image('shop-door', doorX, doorTop);
    this.sign = image(
      'shop-sign-closed',
      doorX + SIGN.x * s,
      doorTop + SIGN.y * s,
    );
    if (decor.plant) {
      image(
        'shop-plant',
        this.x(PLANT.x),
        this.p(WALL_FOOT) - PLANT.height * s,
      );
    }
    if (decor.sconces) {
      for (let i = 0; i + 1 < shelfXs.length; i++) {
        const x = (shelfXs[i] + shelfXs[i + 1]) / 2;
        image('shop-sconce', x - (SCONCE.width * s) / 2, this.p(SCONCE.y));
      }
    }
    // The shopkeeper (the player's sheet, idle frame), behind the counter.
    content.add(
      scene.add
        .image(this.x(SHOPKEEPER.x), this.p(SHOPKEEPER.feet), 'char-player', 0)
        .setOrigin(0.5, 1)
        .setScale(s),
    );
    image(
      'shop-counter',
      this.x(COUNTER.x),
      this.p(COUNTER.bottom) - COUNTER.height * s,
    );
    // The cash register on the counter, right of the shopkeeper, seen from
    // the back (keys towards him, the green display towards the customers).
    image(
      'shop-register-back',
      this.x(REGISTER.x),
      this.p(COUNTER.bottom) - (COUNTER.height - COUNTER.top) * s - 15 * s,
    );
  }

  /** The door sign: OPEN during the shop day, CLOSED otherwise. */
  setOpen(open: boolean): void {
    this.sign.setTexture(open ? 'shop-sign-open' : 'shop-sign-closed');
  }

  /** The door's threshold, where customers come in and leave. */
  get doorY(): number {
    return this.p(FLOOR_TOP);
  }

  private p(length: number): number {
    return px(length, this.k);
  }

  /** A design x on the floor (see floorX). */
  private x(x: number): number {
    return floorX(x, this.k);
  }

  /**
   * Stretches the wall and floor across the screen. `safeX`/`safeY` turn
   * screen edges into the container's coordinates; the wallpaper reaches up
   * to the top edge, so a big window shows more shop, not empty bands.
   */
  layout(screenWidth: number, safeX: number, safeY: number): void {
    const left = -safeX;
    const floorTop = this.p(FLOOR_TOP);
    const wainscotTop = floorTop - WAINSCOT_HEIGHT * this.s;
    this.wallpaper
      .setPosition(left, -safeY)
      .setSize(screenWidth, wainscotTop + safeY);
    this.wainscot
      .setPosition(left, wainscotTop)
      .setSize(screenWidth, WAINSCOT_HEIGHT * this.s);
    this.floor
      .setPosition(left, floorTop)
      .setSize(screenWidth, this.p(FLOOR_BOTTOM) - floorTop);
  }
}
