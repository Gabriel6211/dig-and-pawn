import { PixelCanvas } from './canvas';
import type { PaletteKey, PixelMap } from './palette';

/*
 * The pawn shop interior (A6), drawn in code like the item icons (A5): each
 * piece is a pixel map that BootScene turns into a texture (`shop-<name>`).
 * Sizes are in game pixels at 1x (960x540, docs/ART.md); the shop draws
 * them at a whole-number scale.
 *
 * Colours: green-striped wallpaper over a wood wainscot ('d' panels), a plank
 * floor ('d'), and darker furniture ('e' faces, 'd' lit edges, 'o' shadows)
 * so the counter stands out against the wall. The display cases are drawn
 * by scenes/DisplayCase.ts (shop redesign). Light from the
 * top-left: lit edges up and left, shadows down and right.
 */

/** Wallpaper, repeated over the upper wall up to the top of the screen. */
function wallpaper(): PixelMap {
  const c = new PixelCanvas(32, 32).rect(0, 0, 32, 32, 'h');
  // Thin stripes, and a small diamond between them.
  c.rect(0, 0, 1, 32, 'f').rect(16, 0, 1, 32, 'f');
  for (const [cx, cy] of [
    [8, 8],
    [24, 24],
  ]) {
    c.set(cx, cy - 2, 'f')
      .set(cx - 1, cy - 1, 'f')
      .set(cx + 1, cy - 1, 'f');
    c.set(cx - 2, cy, 'f')
      .set(cx + 2, cy, 'f')
      .set(cx, cy, 'F');
    c.set(cx - 1, cy + 1, 'f')
      .set(cx + 1, cy + 1, 'f')
      .set(cx, cy + 2, 'f');
  }
  return c.toMap();
}

/** The wood panelling along the bottom of the wall, repeated sideways. */
function wainscot(): PixelMap {
  const c = new PixelCanvas(32, 48);
  // Chair rail on top.
  c.rect(0, 0, 32, 1, 'b').rect(0, 1, 32, 1, 'd').rect(0, 2, 32, 1, 'e');
  // Dark stiles with one raised panel each.
  c.rect(0, 3, 32, 39, 'e');
  c.bevel(3, 6, 26, 33, 'd', 'b', 'e');
  c.rect(6, 9, 20, 1, 'e').rect(6, 9, 1, 27, 'e'); // inner groove, in shadow
  // Skirting board at the bottom.
  c.rect(0, 42, 32, 1, 'b').rect(0, 43, 32, 4, 'd').rect(0, 47, 32, 1, 'e');
  return c.toMap();
}

/** Floor planks, repeated over the floor. */
function floor(): PixelMap {
  const c = new PixelCanvas(64, 16).rect(0, 0, 64, 16, 'd');
  // Two rows of planks with staggered joints, and a little grain.
  c.rect(0, 7, 64, 1, 'e').rect(0, 15, 64, 1, 'e');
  c.rect(40, 0, 1, 7, 'e').rect(8, 8, 1, 7, 'e');
  c.rect(16, 3, 3, 1, 'e').rect(52, 12, 2, 1, 'e');
  return c.toMap();
}

/**
 * The counter with a green banker's lamp, 104x80. The cash register is its
 * own sprite (seen from the back, `shop-register-back`), placed by ShopRoom.
 */
function counter(): PixelMap {
  const c = new PixelCanvas(104, 80);
  // Banker's lamp: green shade, brass stem and base.
  for (let j = 0; j < 7; j++) {
    const width = 8 + j;
    c.rect(18 - Math.floor(width / 2), 14 + j, width, 1, j === 0 ? 'G' : 'F');
  }
  c.rect(11, 21, 14, 1, 'f').rect(13, 22, 10, 1, 'y');
  c.rect(17, 22, 2, 7, 'Y').rect(18, 22, 1, 7, 'O');
  c.bevel(12, 29, 12, 3, 'O', 'Y', 'r');
  // The counter: lit wooden top, dark panelled front.
  c.rect(0, 32, 104, 1, 'b').rect(0, 33, 104, 2, 'd').rect(0, 35, 104, 1, 'o');
  c.bevel(2, 36, 100, 40, 'e', 'd', 'o');
  c.bevel(8, 41, 40, 30, 'e', 'd', 'o').bevel(56, 41, 40, 30, 'e', 'd', 'o');
  c.rect(2, 76, 100, 2, 'o').rect(6, 78, 98, 2, 'e');
  return c.toMap();
}

/** The front door on the back wall, 48x96. */
function door(): PixelMap {
  const c = new PixelCanvas(48, 96).rect(0, 0, 48, 96, 'e');
  c.rect(0, 0, 48, 1, 'd').rect(0, 0, 1, 96, 'd');
  c.bevel(4, 4, 40, 92, 'd', 'b', 'e');
  // A sunken window with glass and glints.
  c.bevel(10, 10, 28, 32, 'B', 'e', 'b');
  for (let i = 0; i < 9; i++) c.set(13 + i, 22 - i, 'L');
  for (let i = 0; i < 5; i++) c.set(26 + i, 38 - i, 'L');
  c.rect(23, 11, 2, 30, 'e').rect(11, 25, 26, 2, 'e');
  // Two raised panels and a brass knob.
  c.bevel(10, 48, 12, 40, 'd', 'b', 'e').bevel(26, 48, 12, 40, 'd', 'b', 'e');
  c.rect(38, 54, 3, 3, 'Y').set(38, 54, 'y').set(40, 56, 'O');
  return c.toMap();
}

/** A round wall clock, 24x24. */
function clock(): PixelMap {
  const c = new PixelCanvas(24, 24);
  c.disc(12, 12, 11, 'e').disc(11, 11, 10, 'd').disc(12, 12, 10, 'e');
  c.disc(12, 12, 8, 's').disc(13, 13, 7, 't').disc(12, 12, 7, 's');
  for (const [x, y] of [
    [12, 5],
    [19, 12],
    [12, 19],
    [5, 12],
  ]) {
    c.set(x, y, 'd');
  }
  c.rect(12, 7, 1, 6, 'o').rect(12, 12, 4, 1, 'o').set(12, 12, 'R');
  return c.toMap();
}

/** A framed treasure map on the wall (shop level 1+), 32x24. */
function treasureMap(): PixelMap {
  const c = new PixelCanvas(32, 24);
  c.bevel(0, 0, 32, 24, 'd', 'b', 'e');
  c.bevel(2, 2, 28, 20, 's', 'W', 't');
  // A coastline, a dotted trail, and the X.
  for (const [x, y, w] of [
    [3, 5, 6],
    [3, 6, 8],
    [3, 7, 7],
    [3, 8, 9],
    [3, 9, 8],
    [3, 10, 6],
    [3, 11, 5],
    [3, 12, 3],
  ]) {
    c.rect(x, y, w, 1, 'L');
  }
  for (const [x, y] of [
    [11, 15],
    [13, 16],
    [15, 16],
    [17, 15],
    [19, 13],
    [21, 12],
  ]) {
    c.set(x, y, 'b');
  }
  c.set(23, 9, 'R').set(25, 9, 'R').set(24, 10, 'R').set(23, 11, 'R');
  c.set(25, 11, 'R');
  return c.toMap();
}

/** 3x5 letters (4x5 for N) for the door sign. */
const SIGN_LETTERS: Record<string, string[]> = {
  C: ['###', '#..', '#..', '#..', '###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  L: ['#..', '#..', '#..', '#..', '###'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['###', '#.#', '#.#', '#.#', '###'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  S: ['###', '#..', '###', '..#', '###'],
};

/**
 * The sign hanging in the door's window, 32x20: OPEN (green) during the shop
 * day, CLOSED (red) otherwise. It replaces the old status text on the floor.
 */
function doorSign(word: string, ink: PaletteKey): PixelMap {
  const c = new PixelCanvas(32, 20);
  // The string up to a nail.
  for (let i = 0; i < 7; i++) c.set(9 + i, 6 - i, 'e').set(22 - i, 6 - i, 'e');
  c.set(15, 0, '3').set(16, 0, '3');
  c.bevel(0, 7, 32, 13, 's', 'W', 'b');
  c.rect(0, 19, 32, 1, 'd');
  const width = [...word].reduce(
    (sum, ch) => sum + SIGN_LETTERS[ch][0].length + 1,
    -1,
  );
  let x = Math.floor((32 - width) / 2);
  for (const ch of word) {
    const rows = SIGN_LETTERS[ch];
    rows.forEach((row, y) => {
      [...row].forEach((on, i) => {
        if (on === '#') c.set(x + i, 11 + y, ink);
      });
    });
    x += rows[0].length + 1;
  }
  return c.toMap();
}

/** A brass wall lamp for the gaps between cases (shop level 2+), 12x24. */
function sconce(): PixelMap {
  const c = new PixelCanvas(12, 24);
  // Cream shade, wider at the bottom, glowing underneath.
  for (let j = 0; j < 8; j++) {
    const width = 6 + Math.floor(j / 2) * 2;
    c.rect(6 - width / 2, j, width, 1, j < 2 ? 's' : 't');
    c.set(6 + width / 2 - 1, j, 'b');
  }
  c.rect(3, 8, 6, 1, 'y');
  c.rect(5, 9, 2, 10, 'O').rect(5, 9, 1, 10, 'Y');
  c.bevel(3, 19, 6, 5, 'O', 'Y', 'r');
  return c.toMap();
}

/** A potted plant by the door (shop level 3), 20x36. */
function plant(): PixelMap {
  const c = new PixelCanvas(20, 36);
  c.disc(10, 15, 6, 'f').disc(5, 11, 4, 'F').disc(15, 9, 4, 'f');
  c.disc(10, 5, 4, 'F').disc(4, 19, 3, 'F').disc(16, 17, 3, 'f');
  for (const [x, y] of [
    [9, 3],
    [4, 9],
    [14, 7],
    [3, 17],
  ]) {
    c.set(x, y, 'G');
  }
  c.bevel(3, 24, 14, 3, 'c', 't', 'r');
  c.bevel(4, 27, 12, 9, 'r', 'c', 'd');
  return c.toMap();
}

/** Every interior piece, by texture key. */
export const SHOP_INTERIOR: Readonly<Record<string, PixelMap>> = {
  'shop-wallpaper': wallpaper(),
  'shop-wainscot': wainscot(),
  'shop-floor': floor(),
  'shop-counter': counter(),
  'shop-door': door(),
  'shop-clock': clock(),
  'shop-map': treasureMap(),
  'shop-sign-open': doorSign('OPEN', 'F'),
  'shop-sign-closed': doorSign('CLOSED', 'R'),
  'shop-sconce': sconce(),
  'shop-plant': plant(),
};

/** Which extras the shop has, by how many display shelves it has. */
export interface ShopDecor {
  map: boolean;
  sconces: boolean;
  plant: boolean;
}

/**
 * The shop grows with its upgrades (A6): each Extra Shelf level adds a case,
 * and the shop gets cosier too. 3 shelves (new game): counter, clock, door.
 * 4: a framed treasure map. 5: wall lamps between the cases. 6: a plant by the door.
 */
export function shopDecor(shelves: number): ShopDecor {
  return { map: shelves >= 4, sconces: shelves >= 5, plant: shelves >= 6 };
}
