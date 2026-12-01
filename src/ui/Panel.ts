import Phaser from 'phaser';
import { sliceRects } from './nineSlice';
import { PANEL_ART, type PanelStyle } from './uiKit';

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
 * A box of any size drawn from a small 9-slice image (see nineSlice.ts):
 * windows ('panel'), sunken slots and bars ('inset'), and button backgrounds
 * ('button', used by Button.ts).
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
  private readonly style: PanelStyle;
  private boxWidth: number;
  private boxHeight: number;
  private frameIndex = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    height: number,
    style: PanelStyle = 'panel',
  ) {
    super(scene, x, y);
    this.style = style;
    this.boxWidth = width;
    this.boxHeight = height;
    const key = PANEL_ART[style].key;
    this.parts = Array.from({ length: 9 }, () =>
      new Phaser.GameObjects.Image(scene, 0, 0, key).setOrigin(0),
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
    this.boxWidth = width;
    this.boxHeight = height;
    this.layout();
    return this;
  }

  /** Picks a frame of the image, e.g. a button's hover or pressed look. */
  setFrameIndex(index: number): this {
    if (index !== this.frameIndex) {
      this.frameIndex = index;
      this.layout();
    }
    return this;
  }

  private layout(): void {
    const art = PANEL_ART[this.style];
    const texture = this.scene.textures.get(art.key);
    const slices = sliceRects(
      this.frameIndex * art.frameWidth,
      0,
      art.frameWidth,
      art.frameHeight,
      art.corner,
      this.boxWidth,
      this.boxHeight,
    );
    slices.forEach((s, i) => {
      // Each piece is a named "frame" (a rectangle) of the texture, added
      // the first time any panel needs it and shared after that.
      const frame = `${this.frameIndex}:${i}`;
      if (!texture.has(frame)) texture.add(frame, 0, s.sx, s.sy, s.sw, s.sh);
      this.parts[i]
        .setFrame(frame)
        .setPosition(s.dx, s.dy)
        .setDisplaySize(s.dw, s.dh)
        .setVisible(s.dw > 0 && s.dh > 0);
    });
  }
}
