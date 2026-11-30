import Phaser from 'phaser';
import { PIXEL_FONT, registerPixelFont } from '../ui/pixelFont';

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
  private scaleInfo!: Phaser.GameObjects.BitmapText;

  constructor() {
    super('Boot');
  }

  create(): void {
    const { width, height } = this.scale;

    this.drawGrid(width, height);
    this.makeCoinTexture();

    // The same 16x16 sprite at 1x, 2x and 3x. Every pixel should stay square.
    this.add.image(TILE * 2 + 8, TILE * 5 + 8, 'coin');
    this.add.image(TILE * 4, TILE * 6, 'coin').setScale(2);
    this.add.image(TILE * 7 + 8, TILE * 6 + 8, 'coin').setScale(3);

    // A slowly moving coin: roundPixels makes it step one whole pixel at a time.
    const mover = this.add.image(TILE * 2, TILE * 11, 'coin');
    this.tweens.add({
      targets: mover,
      x: width - TILE * 2,
      duration: 6000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Bitmap text: size 8 is the font's native size; 16 is an exact 2x.
    registerPixelFont(this);
    this.add
      .bitmapText(TILE, TILE, PIXEL_FONT, 'DIG & PAWN', 16)
      .setTint(0xe8b23a);
    this.add
      .bitmapText(
        TILE,
        TILE * 2 + 4,
        PIXEL_FONT,
        '480x270 test scene - resize the window. Quick brown fox jumps!',
      )
      .setTint(0xc9d1c6);
    this.scaleInfo = this.add
      .bitmapText(TILE, height - TILE * 2, PIXEL_FONT, '')
      .setTint(0x7fa08f);
  }

  update(): void {
    // zoom = CSS pixels per game pixel; x devicePixelRatio = physical pixels.
    const shown = this.scale.displaySize;
    const physical = this.scale.zoom * window.devicePixelRatio;
    this.scaleInfo.setText(
      `canvas: ${Math.round(shown.width)}x${Math.round(shown.height)}  ` +
        `each game pixel = ${+physical.toFixed(2)}x${+physical.toFixed(2)} screen pixels`,
    );
  }

  /** Grid lines as 1-pixel rectangles so each line covers exactly one pixel. */
  private drawGrid(width: number, height: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x222a30);
    for (let x = 0; x < width; x += TILE) g.fillRect(x, 0, 1, height);
    for (let y = 0; y < height; y += TILE) g.fillRect(0, y, width, 1);
    // Outline the full 480x270 area so you can see the edges of the game.
    g.fillStyle(0x3f7f6f);
    g.fillRect(0, 0, width, 1);
    g.fillRect(0, height - 1, width, 1);
    g.fillRect(0, 0, 1, height);
    g.fillRect(width - 1, 0, 1, height);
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
