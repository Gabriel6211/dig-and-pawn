import Phaser from 'phaser';
import { sliceRects } from './nineSlice';
import { FRAMES, frameKey, type PanelStyle, uiArtScale } from './uiKit';

/**
 * Draws a hollow rectangle `thickness` px thick, inside x, y, width, height:
 * selection outlines and rarity borders around slots. Uses fillRect only, so
 * every edge is exactly one game pixel (stroked lines can blur across two).
 */
export function fillRing(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  thickness = 1,
): Phaser.GameObjects.Graphics {
  const t = thickness;
  return g
    .fillRect(x, y, width, t)
    .fillRect(x, y + height - t, width, t)
    .fillRect(x, y + t, t, height - 2 * t)
    .fillRect(x + width - t, y + t, t, height - 2 * t);
}

/**
 * A box of any size drawn from the UI kit's frame art (see nineSlice.ts):
 * windows ('panel'), sunken slots and bars ('inset'), and button
 * backgrounds ('button-normal' and friends, used by Button.ts).
 *
 * `k` is the UI scale (uiScale in scenes/layout.ts): the frame's pixels are
 * drawn uiArtScale(k) game pixels big, so frames grow with the menus.
 *
 * Why not Phaser's own NineSlice? It only works with WebGL, and the game falls
 * back to Canvas on some computers. This one is 9 plain images, so it works
 * everywhere. Stretching stays sharp because the edges of our art are the same
 * colour all along, so stretching them only makes the line longer.
 *
 * It's a Container: x/y is the top-left corner. Use whole-pixel sizes.
 */
export class Panel extends Phaser.GameObjects.Container {
  private readonly parts: Phaser.GameObjects.Image[];
  private readonly artScale: number;
  private style: PanelStyle;
  private boxWidth: number;
  private boxHeight: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    height: number,
    style: PanelStyle = 'panel',
    k = 1,
  ) {
    super(scene, x, y);
    this.style = style;
    this.artScale = uiArtScale(k);
    this.boxWidth = width;
    this.boxHeight = height;
    this.parts = Array.from({ length: 9 }, () =>
      new Phaser.GameObjects.Image(scene, 0, 0, frameKey(style)).setOrigin(0),
    );
    this.add(this.parts);
    this.layout();
    scene.add.existing(this);
  }

  get panelWidth(): number {
    return this.boxWidth;
  }

  get panelHeight(): number {
    return this.boxHeight;
  }

  /** Changes the size, keeping the top-left corner where it is. */
  resize(width: number, height: number): this {
    if (width === this.boxWidth && height === this.boxHeight) return this;
    this.boxWidth = width;
    this.boxHeight = height;
    this.layout();
    return this;
  }

  /** Swaps the art, e.g. a button's hover or pressed look. */
  setStyle(style: PanelStyle): this {
    if (style !== this.style) {
      this.style = style;
      this.layout();
    }
    return this;
  }

  private layout(): void {
    const art = FRAMES[this.style];
    const key = frameKey(this.style);
    const texture = this.scene.textures.get(key);
    const slices = sliceRects(
      0,
      0,
      art.size,
      art.size,
      art.corner,
      this.boxWidth,
      this.boxHeight,
      this.artScale,
    );
    slices.forEach((s, i) => {
      if (s.sw <= 0 || s.sh <= 0 || s.dw <= 0 || s.dh <= 0) {
        this.parts[i].setVisible(false);
        return;
      }
      // Each piece is a named "frame" (a rectangle) of the texture, added
      // the first time any panel needs it and shared after that.
      const frame = `${s.sx},${s.sy},${s.sw},${s.sh}`;
      if (!texture.has(frame)) texture.add(frame, 0, s.sx, s.sy, s.sw, s.sh);
      this.parts[i]
        .setTexture(key, frame)
        .setPosition(s.dx, s.dy)
        .setDisplaySize(s.dw, s.dh)
        .setVisible(true);
    });
  }
}
