import { CLEAR, type PixelMap } from './palette';

/** A colour ramp for one material, palette letters from dark to light. */
export interface Material {
  ramp: string;
  /**
   * Surface texture on top of the shading: `weave` (linen: scattered dark
   * threads and catches of light), `twill` (denim: diagonal lines), `scuff`
   * (worn leather: light scuffs).
   */
  texture?: 'weave' | 'twill' | 'scuff';
}

/** A repeatable pseudo-random number in [0, 1) for a pixel. */
function hash(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

/** How a texture nudges a pixel's shade, at part-local (x, y). */
function textureShift(texture: Material['texture'], x: number, y: number) {
  const n = hash(x, y);
  switch (texture) {
    case 'weave':
      return n < 0.12 ? -1 : n > 0.94 ? 1 : 0;
    case 'twill':
      return (((x + y) % 3) + 3) % 3 === 0 ? -1 : 0;
    case 'scuff':
      return n < 0.1 ? 1 : n > 0.93 ? -1 : 0;
    default:
      return 0;
  }
}

/** Filled spans of a shape: [row, first column, last column], inclusive. */
export type Rows = readonly (readonly [number, number, number])[];

/** Rows y0..y1, each filled from column a to b. */
export function run(y0: number, y1: number, a: number, b: number): Rows {
  return Array.from({ length: y1 - y0 + 1 }, (_, i) => [y0 + i, a, b]);
}

/** How far into a part (in pixels) the bevel keeps rising. */
const BEVEL = 4;
/** Light from the top-left and a little in front (docs/ART.md). */
const LIGHT = [-0.55, -0.65, 0.53];

/**
 * Builds a sprite frame from hand-shaped parts. Each part (a sleeve, a
 * leg, the hair) is a list of filled rows, drawn back to front at an
 * offset, so a walk cycle is just the same parts at moved positions.
 *
 * `finish()` shades every part as a soft bevel lit from the top-left: the
 * further a pixel is from its part's edge, the "higher" it is, and the
 * slope there picks one of its ramp's colours. Pixels on a part's edge take
 * its darkest colour, so shapes are separated by a darker tone of their own
 * colour rather than a black outline. Details (eyes, stubble) are single
 * colours drawn on top, unshaded.
 */
export class PartCanvas {
  readonly width: number;
  readonly height: number;
  /**
   * How many frame pixels one drawing pixel covers, across and down. Parts
   * are drawn in drawing pixels and blown up before shading, so the shading
   * and edges are still worked out per frame pixel (no mixed pixel sizes).
   */
  private readonly sx: number;
  private readonly sy: number;
  /** Which part each pixel belongs to; 0 is empty. */
  private readonly part: number[][];
  private readonly materials: Material[] = [];
  /** Each part's offset in frame pixels, so textures move with the part. */
  private readonly offsets: [number, number][] = [];
  private readonly details: (string | null)[][];

  constructor(width: number, height: number, scale = { x: 1, y: 1 }) {
    this.width = width;
    this.height = height;
    this.sx = scale.x;
    this.sy = scale.y;
    this.part = Array.from({ length: height }, () =>
      Array<number>(width).fill(0),
    );
    this.details = Array.from({ length: height }, () =>
      Array<string | null>(width).fill(null),
    );
  }

  /** Draws one part, in front of everything drawn so far. */
  fill(material: Material, rows: Rows, dx = 0, dy = 0): this {
    const id = this.materials.push(material);
    this.offsets.push([Math.round(dx * this.sx), Math.round(dy * this.sy)]);
    for (const [y, a, b] of rows) {
      for (let x = a; x <= b; x++) this.setPart(x + dx, y + dy, id);
    }
    return this;
  }

  /** The frame pixels one drawing pixel covers. */
  private cover(x: number, y: number): [number, number, number, number] {
    return [
      Math.floor(x * this.sx),
      Math.floor((x + 1) * this.sx),
      Math.floor(y * this.sy),
      Math.floor((y + 1) * this.sy),
    ];
  }

  /**
   * A straight part `thickness` pixels wide from (x0, y0) to (x1, y1): a
   * shaft, a handle, a bent forearm.
   */
  bar(
    material: Material,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    thickness: number,
  ): this {
    const id = this.materials.push(material);
    this.offsets.push([Math.round(x0 * this.sx), Math.round(y0 * this.sy)]);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const from = -Math.floor((thickness - 1) / 2);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      for (let a = 0; a < thickness; a++) {
        for (let b = 0; b < thickness; b++) {
          this.setPart(x + from + a, y + from + b, id);
        }
      }
    }
    return this;
  }

  /** Single-colour details on top of parts (never on empty pixels). */
  detail(colour: string, rows: Rows, dx = 0, dy = 0): this {
    for (const [y, a, b] of rows) {
      for (let x = a; x <= b; x++) {
        const [x0, x1, y0, y1] = this.cover(x + dx, y + dy);
        for (let py = y0; py < y1; py++) {
          for (let px = x0; px < x1; px++) {
            if (this.inside(px, py) && this.part[py][px] > 0) {
              this.details[py][px] = colour;
            }
          }
        }
      }
    }
    return this;
  }

  finish(): PixelMap {
    const at = (x: number, y: number) =>
      this.inside(x, y) ? this.part[y][x] : 0;

    // How deep each pixel is inside its part, rounded off like a pillow.
    const height = this.part.map((row, y) =>
      row.map((id, x) => {
        if (id === 0) return 0;
        let d = BEVEL;
        for (let oy = -BEVEL; oy <= BEVEL; oy++) {
          for (let ox = -BEVEL; ox <= BEVEL; ox++) {
            if (at(x + ox, y + oy) !== id) {
              d = Math.min(d, Math.hypot(ox, oy) - 0.5);
            }
          }
        }
        return Math.sqrt(1 - (1 - d / BEVEL) ** 2) * BEVEL;
      }),
    );

    return this.part.map((row, y) =>
      row
        .map((id, x) => {
          if (id === 0) return CLEAR;
          const detail = this.details[y][x];
          if (detail) return detail;
          const { ramp, texture } = this.materials[id - 1];
          const edge =
            at(x - 1, y) !== id ||
            at(x + 1, y) !== id ||
            at(x, y - 1) !== id ||
            at(x, y + 1) !== id;
          if (edge) return ramp[0];
          const h = (hx: number, hy: number) =>
            at(hx, hy) === id ? height[hy][hx] : 0;
          const nx = -(h(x + 1, y) - h(x - 1, y)) / 2;
          const ny = -(h(x, y + 1) - h(x, y - 1)) / 2;
          const nz = 1.2;
          const lit =
            (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) /
            Math.hypot(nx, ny, nz);
          const [ox, oy] = this.offsets[id - 1];
          const level =
            Math.floor((lit + 0.05) * ramp.length) +
            textureShift(texture, x - ox, y - oy);
          return ramp[Math.max(0, Math.min(ramp.length - 1, level))];
        })
        .join(''),
    );
  }

  private inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** Marks the frame pixels under one drawing pixel as part `id`. */
  private setPart(x: number, y: number, id: number): void {
    const [x0, x1, y0, y1] = this.cover(x, y);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        if (this.inside(px, py)) {
          this.part[py][px] = id;
          this.details[py][px] = null;
        }
      }
    }
  }
}

/** The map flipped left-to-right (a character facing the other way). */
export function mirror(map: PixelMap): PixelMap {
  return map.map((row) => [...row].reverse().join(''));
}
