import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { px } from '../scenes/layout';
import { makeClickable } from './clickable';
import { paletteColor } from './colors';
import type { MenuItem } from './Menu';
import { PAPER } from './menuStyle';
import { bodyFontFor } from './pixelFont';

/** Design pixels, scaled by k. */
const BOX = 18;
const GAP = 10;
const PAD_Y = 6;
/** The tick: columns and rows of an 8x8 grid. */
const TICK = [
  [1, 4],
  [2, 5],
  [3, 6],
  [4, 5],
  [5, 4],
  [6, 3],
] as const;

/**
 * A box to tick with a label after it, on a paper ticket. Click anywhere on
 * it, or focus it with a Menu and press Enter or Space. (x, y) is its centre.
 */
export class Checkbox extends Phaser.GameObjects.Container implements MenuItem {
  private ticked = false;
  private hovered = false;
  private focused = false;
  private readonly art: Phaser.GameObjects.Graphics;
  private readonly k: number;

  constructor(scene: Phaser.Scene, label: string, k: number) {
    super(scene, 0, 0);
    this.k = k;
    const font = bodyFontFor(10 * k);
    const text = new Phaser.GameObjects.BitmapText(
      scene,
      0,
      0,
      font.font,
      label,
      font.size,
    ).setTint(PAPER.value);
    const box = px(BOX, k);
    const textLeft = box + px(GAP, k);
    const width = textLeft + Math.ceil(text.width);
    const height = box + 2 * px(PAD_Y, k);
    const left = -Math.floor(width / 2);
    this.art = new Phaser.GameObjects.Graphics(scene);
    this.art.setPosition(left, -Math.floor(box / 2));
    text.setPosition(left + textLeft, -Math.floor(font.height / 2));
    this.add([this.art, text]);

    this.setSize(width, height);
    makeClickable(this);
    this.on('pointerover', (pointer: Phaser.Input.Pointer) => {
      // Touch has no hover (M3): a finger landing would light it, and an
      // overlay opened by the tap can catch the lift, so it stayed lit.
      if (pointer.wasTouch) return;
      this.hovered = true;
      this.emit('hover');
      this.draw();
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.emit('unhover');
      this.draw();
    });
    this.on('pointerdown', () => this.press());
    this.draw();
    scene.add.existing(this);
  }

  get isTicked(): boolean {
    return this.ticked;
  }

  setFocused(focused: boolean): this {
    this.focused = focused;
    this.draw();
    return this;
  }

  press(): void {
    this.ticked = !this.ticked;
    playSfx('uiClick');
    this.draw();
  }

  private draw(): void {
    const box = px(BOX, this.k);
    const line = Math.max(2, px(2, this.k));
    const lit = this.hovered || this.focused;
    const g = this.art.clear();
    g.fillStyle(lit ? paletteColor('O') : PAPER.border);
    g.fillRect(0, 0, box, box);
    g.fillStyle(PAPER.face);
    g.fillRect(line, line, box - 2 * line, box - 2 * line);
    if (!this.ticked) return;
    const unit = Math.max(1, Math.floor(box / 8));
    const inset = Math.floor((box - 8 * unit) / 2);
    g.fillStyle(PAPER.red);
    for (const [x, y] of TICK) {
      g.fillRect(inset + x * unit, inset + (y - 1) * unit, unit, 2 * unit);
    }
  }
}
