import Phaser from 'phaser';
import { PIXEL_FONT, registerPixelFont } from '../ui/pixelFont';
import { MIN_WIDTH, safeArea, type Rect } from './layout';

const TILE = 16;

// A tiny 16x16 coin drawn as text: each character is one pixel.
// '.' is transparent; the other letters map to colours in COIN_PALETTE.
const COIN_PIXELS = [
  '................',
  '.....oooooo.....',
  '...ooyyyyyyoo...',
  '..oyyyyyyyyyyo..',
  '..oyywwyyyyyyo..',
  '.oyywwyyyyyyyyo.',
  '.oyywyyddddyyyo.',
  '.oyyyyydyyyyyyo.',
  '.oyyyyyddddyyyo.',
  '.oyyyyyyyydyyyo.',
  '.oyyyyyddddyyyo.',
  '..oyyyyyyyyyyo..',
  '..oyyyyyyyyyyo..',
  '...ooyyyyyyoo...',
  '.....oooooo.....',
  '................',
];
const COIN_PALETTE: Record<string, number> = {
  o: 0x8a5a19, // outline
  y: 0xe8b23a, // gold
  w: 0xfff1b0, // shine
  d: 0xb07d1e, // engraving
};

/**
 * Placeholder test scene (F1). Shows a 16x16 grid, a pixel sprite at several
 * scales and some text, so you can check that scaling stays crisp.
 * Later tasks replace this with real Boot/Preload scenes.
 */
export class BootScene extends Phaser.Scene {
  private grid!: Phaser.GameObjects.Graphics;
  private content!: Phaser.GameObjects.Container;
  private scaleInfo!: Phaser.GameObjects.BitmapText;
  private cornerLabel!: Phaser.GameObjects.BitmapText;

  constructor() {
    super('Boot');
  }

  /** Build everything once. Positions are set in layout(). */
  create(): void {
    this.makeCoinTexture();
    registerPixelFont(this);

    // Background: redrawn to the full screen size on every layout().
    this.grid = this.add.graphics();

    // Safe-area content lives in a container, so children use simple 0..480 /
    // 0..270 coordinates and layout() only has to move the container.
    this.content = this.add.container();

    // The same 16x16 sprite at 1x, 2x and 3x. Every pixel should stay square.
    const coins = [
      this.add.image(TILE * 2 + 8, TILE * 5 + 8, 'coin'),
      this.add.image(TILE * 4, TILE * 6, 'coin').setScale(2),
      this.add.image(TILE * 7 + 8, TILE * 6 + 8, 'coin').setScale(3),
    ];

    // A slowly moving coin: roundPixels makes it step one whole pixel at a time.
    const mover = this.add.image(TILE * 2, TILE * 11, 'coin');
    this.tweens.add({
      targets: mover,
      x: MIN_WIDTH - TILE * 2,
      duration: 6000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Bitmap text: size 8 is the font's native size; 16 is an exact 2x.
    const title = this.add
      .bitmapText(TILE, TILE, PIXEL_FONT, 'DIG & PAWN', 16)
      .setTint(0xe8b23a);
    const subtitle = this.add
      .bitmapText(
        TILE,
        TILE * 2 + 4,
        PIXEL_FONT,
        'Dashed box = 480x270 safe area. Resize the window!',
      )
      .setTint(0xc9d1c6);
    this.content.add([...coins, mover, title, subtitle]);

    // HUD-style text anchored to screen corners, outside the container.
    this.scaleInfo = this.add
      .bitmapText(0, 0, PIXEL_FONT, '')
      .setTint(0x7fa08f);
    this.cornerLabel = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'top-right corner')
      .setOrigin(1, 0) // measure from the text's right edge
      .setTint(0x7fa08f);

    this.layout(this.scale.width, this.scale.height);
    this.scale.on('resize', this.onResize, this);
    // Stop listening when the scene shuts down, or old scenes keep reacting.
    this.events.once('shutdown', () =>
      this.scale.off('resize', this.onResize, this),
    );
  }

  update(): void {
    // zoom = CSS pixels per game pixel; x devicePixelRatio = physical pixels.
    const physical = this.scale.zoom * window.devicePixelRatio;
    this.scaleInfo.setText(
      `game area: ${this.scale.width}x${this.scale.height} game px  ` +
        `each game pixel = ${+physical.toFixed(2)}x${+physical.toFixed(2)} screen px`,
    );
  }

  private onResize(gameSize: Phaser.Structs.Size): void {
    this.layout(gameSize.width, gameSize.height);
  }

  /** Position everything for the current screen size. */
  private layout(width: number, height: number): void {
    const safe = safeArea(width, height);
    this.content.setPosition(safe.x, safe.y);
    this.scaleInfo.setPosition(TILE, height - TILE);
    this.cornerLabel.setPosition(width - TILE, TILE);
    this.drawGrid(width, height, safe);
  }

  /**
   * Fills the whole screen with a 16x16 grid lined up with the safe area, then
   * outlines the safe area with a dashed line. Lines are 1-pixel rectangles so
   * each covers exactly one pixel.
   */
  private drawGrid(width: number, height: number, safe: Rect): void {
    const g = this.grid.clear();
    g.fillStyle(0x222a30);
    for (let x = safe.x % TILE; x < width; x += TILE)
      g.fillRect(x, 0, 1, height);
    for (let y = safe.y % TILE; y < height; y += TILE)
      g.fillRect(0, y, width, 1);

    g.fillStyle(0x3f7f6f);
    const right = safe.x + safe.width - 1;
    const bottom = safe.y + safe.height - 1;
    for (let x = safe.x; x <= right; x += 4) {
      g.fillRect(x, safe.y, 2, 1);
      g.fillRect(x, bottom, 2, 1);
    }
    for (let y = safe.y; y <= bottom; y += 4) {
      g.fillRect(safe.x, y, 1, 2);
      g.fillRect(right, y, 1, 2);
    }
  }

  /** Paint COIN_PIXELS into a reusable texture called 'coin'. */
  private makeCoinTexture(): void {
    const g = this.make.graphics({}, false);
    COIN_PIXELS.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const colour = COIN_PALETTE[ch];
        if (colour === undefined) return;
        g.fillStyle(colour);
        g.fillRect(x, y, 1, 1);
      });
    });
    g.generateTexture('coin', TILE, TILE);
    g.destroy();
  }
}
