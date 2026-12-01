import { CLEAR, type PaletteKey, type PixelMap } from './palette';

type Pixel = PaletteKey | typeof CLEAR;

/**
 * A small grid of palette keys to draw pixel art with code (A6): fill
 * rectangles, set single pixels, then turn it into a pixel map. Furniture is
 * mostly straight edges and panels, so this is easier to read and change than
 * a hand-typed map of a 96x104 cabinet. Anything outside the canvas is
 * ignored, so shapes can hang over the edges.
 */
export class PixelCanvas {
  readonly width: number;
  readonly height: number;
  private readonly cells: Pixel[][];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.cells = Array.from({ length: height }, () =>
      Array<Pixel>(width).fill(CLEAR),
    );
  }

  /** One pixel. */
  set(x: number, y: number, key: Pixel): this {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) {
      this.cells[y][x] = key;
    }
    return this;
  }

  /** A filled rectangle. */
  rect(x: number, y: number, width: number, height: number, key: Pixel): this {
    for (let j = y; j < y + height; j++) {
      for (let i = x; i < x + width; i++) this.set(i, j, key);
    }
    return this;
  }

  /**
   * A bevelled box lit from the top-left (docs/ART.md): `light` on the top
   * and left edges, `dark` on the bottom and right, `face` inside. Swap light
   * and dark for a sunken box.
   */
  bevel(
    x: number,
    y: number,
    width: number,
    height: number,
    face: PaletteKey,
    light: PaletteKey,
    dark: PaletteKey,
  ): this {
    this.rect(x, y, width, height, face);
    this.rect(x, y, width, 1, light).rect(x, y, 1, height, light);
    this.rect(x, y + height - 1, width, 1, dark);
    return this.rect(x + width - 1, y, 1, height, dark);
  }

  /** A filled disc centred on (cx, cy). */
  disc(cx: number, cy: number, radius: number, key: PaletteKey): this {
    const r = (radius + 0.5) ** 2;
    for (let y = -radius; y <= radius; y++) {
      for (let x = -radius; x <= radius; x++) {
        if (x * x + y * y <= r) this.set(cx + x, cy + y, key);
      }
    }
    return this;
  }

  toMap(): PixelMap {
    return this.cells.map((row) => row.join(''));
  }
}
