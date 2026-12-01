/**
 * 9-slice maths, with no Phaser code so it can be unit-tested.
 *
 * A 9-slice cuts a small picture into a 3x3 grid. To draw a box of any size:
 * the 4 corners are drawn as they are, the 4 edges stretch along one
 * direction, and the middle stretches both ways. So one 7x7 image makes a
 * window of any size, and its corners never get blurry or squashed.
 *
 *   +----+--------+----+
 *   | TL |  top   | TR |   corners: fixed size
 *   +----+--------+----+
 *   |left| middle |rght|   edges: stretch one way
 *   +----+--------+----+
 *   | BL | bottom | BR |
 *   +----+--------+----+
 */
export interface Slice {
  /** Where to copy from, inside the source image. */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Where to draw it, relative to the box's top-left corner. */
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * The 9 pieces (row by row, top-left first) to draw a `width` x `height` box
 * from a source frame at (`frameX`, `frameY`) of `frameWidth` x `frameHeight`,
 * whose corners are `corner` pixels square, with every art pixel drawn
 * `scale` game pixels big (frames grow with the UI scale, see uiKit.ts).
 *
 * Boxes smaller than two corners get their middle squeezed to 0 and their
 * corners trimmed on the inner side, so nothing ever spills outside the box.
 */
export function sliceRects(
  frameX: number,
  frameY: number,
  frameWidth: number,
  frameHeight: number,
  corner: number,
  width: number,
  height: number,
  scale = 1,
): Slice[] {
  // Destination: corners keep their size (trimmed if the box is tiny), the
  // middle takes what's left.
  const cornerW = Math.min(corner * scale, Math.floor(width / 2));
  const cornerH = Math.min(corner * scale, Math.floor(height / 2));
  const midW = width - 2 * cornerW;
  const midH = height - 2 * cornerH;
  const dstCols = [0, cornerW, cornerW + midW];
  const dstWidths = [cornerW, midW, cornerW];
  const dstRows = [0, cornerH, cornerH + midH];
  const dstHeights = [cornerH, midH, cornerH];
  // Source: the corners' outer parts (all of them unless trimmed), and the
  // middle of the frame for the edges.
  const srcCW = Math.ceil(cornerW / scale);
  const srcCH = Math.ceil(cornerH / scale);
  const srcCols = [0, corner, frameWidth - srcCW];
  const srcWidths = [srcCW, frameWidth - 2 * corner, srcCW];
  const srcRows = [0, corner, frameHeight - srcCH];
  const srcHeights = [srcCH, frameHeight - 2 * corner, srcCH];

  const slices: Slice[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      slices.push({
        sx: frameX + srcCols[col],
        sy: frameY + srcRows[row],
        sw: srcWidths[col],
        sh: srcHeights[row],
        dx: dstCols[col],
        dy: dstRows[row],
        dw: dstWidths[col],
        dh: dstHeights[row],
      });
    }
  }
  return slices;
}
