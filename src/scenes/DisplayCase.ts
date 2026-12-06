import Phaser from 'phaser';
import { t } from '../i18n';
import { iconCentre } from '../art/iconBounds';
import type { ItemDef } from '../types/items';
import { drawPixelIcon } from '../ui/Button';
import { RARITY_COLORS } from '../ui/colors';
import { PIXEL_FONT_SIZE, PIXEL_FONT_BOLD, TEXT_HEIGHT } from '../ui/pixelFont';
import { SHOP_ICONS, SHOP_THEME } from '../ui/shopTheme';

/** What a case shows (redesign brief §3). */
export type CaseState =
  | { kind: 'empty' }
  | { kind: 'locked' }
  /** `dot`: the price verdict's colour (E3), on the tag next to the price. */
  | { kind: 'stocked'; def: ItemDef; price: number; dot: number };

/** The case's size in the brief's 1600x900 pixels. */
export const CASE_W = 150;
export const CASE_H = 232;

const OUTLINE = SHOP_THEME.outline;
const WOOD_CAP = 0x8a4a36;
const WOOD_CAP_LIGHT = 0xb0654a;
const FRAME = 0x6b3527;
const VELVET = 0x4a2a5e;
const VELVET_LOCKED = 0x2a2236;
const CUSHION = 0x8a4a9a;
const CABINET = 0x5a2c22;
const DRAWER_LINE = 0x43201a;
const BRASS = 0xd9a441;
const FEET = 0x3a1912;
const CREAM = 0xf1e4c8;

/**
 * A glass display case on a two-drawer cabinet, drawn from the brief's
 * mockup (pawnshop-ui-mockup.html): wood cap, velvet back with two glass
 * reflections, a cushion the item sits on, brass knobs. Stocked cases show
 * the item with a glow in its rarity colour and a paper price tag on a
 * string; empty ones a dashed "+" drop target and an EMPTY plate; locked ones
 * are dark with a lock and point to the skill tree.
 *
 * x/y is the case's top-left. Sizes come from the brief at 0.6 (1600 -> 960)
 * times the UI scale k, rounded to whole pixels.
 */
export class DisplayCase extends Phaser.GameObjects.Container {
  private readonly k: number;
  private readonly label: { font: string; size: number; height: number };
  private readonly tagFont: number;
  private readonly itemScale: number;
  /** The price tag ends before this x: the next case would cover it. */
  private readonly tagRight: number;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly itemImage: Phaser.GameObjects.Image;
  private readonly tag: Phaser.GameObjects.Container;
  private readonly tagBack: Phaser.GameObjects.Graphics;
  private readonly tagText: Phaser.GameObjects.BitmapText;
  private readonly plate: Phaser.GameObjects.BitmapText[];
  private caseState: CaseState = { kind: 'empty' };
  private isSelected = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    k: number,
    label: { font: string; size: number; height: number },
    tagFont: number,
    itemScale: number,
    tagRight: number,
  ) {
    super(scene, x, y);
    this.k = k;
    this.label = label;
    this.tagFont = tagFont;
    this.itemScale = itemScale;
    this.tagRight = tagRight;
    this.g = scene.make.graphics({}, false);
    this.itemImage = scene.make.image({}, false).setOrigin(0.5, 1);
    this.tagBack = scene.make.graphics({}, false);
    this.tagText = scene.make.bitmapText(
      { font: PIXEL_FONT_BOLD, size: tagFont },
      false,
    );
    this.tag = scene.make.container({}, false);
    this.tag.add([this.tagBack, this.tagText]);
    this.tag.setRotation(Phaser.Math.DegToRad(-6));
    this.plate = [0, 1].map(() =>
      scene.make.bitmapText({ font: label.font, size: label.size }, false),
    );
    this.add([this.g, this.itemImage, ...this.plate, this.tag]);
    scene.add.existing(this);
    this.redrawCase();
  }

  /** A length from the brief (1600 wide) in game pixels. */
  private d(n: number): number {
    return Math.round(n * 0.6 * this.k);
  }

  /** The case without its shadow: where an item can be dropped. */
  get caseSize(): { width: number; height: number } {
    return { width: this.d(CASE_W), height: this.d(CASE_H) };
  }

  setCase(state: CaseState): this {
    this.caseState = state;
    this.redrawCase();
    return this;
  }

  setSelected(selected: boolean): this {
    if (selected !== this.isSelected) {
      this.isSelected = selected;
      this.redrawCase();
    }
    return this;
  }

  /** A box with the brief's 3 px outline around it (scaled). */
  private fillBox(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: number,
    outline: number | null = OUTLINE,
    ring = 3,
  ): void {
    const d = (n: number) => this.d(n);
    const r = Math.max(1, d(ring));
    if (outline !== null) {
      this.g
        .fillStyle(outline)
        .fillRect(d(x) - r, d(y) - r, d(w) + 2 * r, d(h) + 2 * r);
    }
    this.g.fillStyle(fill).fillRect(d(x), d(y), d(w), d(h));
  }

  /** A hollow rectangle inside x, y, w, h (drawers, plate rims). */
  private drawRing(
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    t = 3,
  ): void {
    const d = (n: number) => this.d(n);
    const tt = Math.max(1, d(t));
    this.g
      .fillStyle(color)
      .fillRect(d(x), d(y), d(w), tt)
      .fillRect(d(x), d(y + h) - tt, d(w), tt)
      .fillRect(d(x), d(y), tt, d(h))
      .fillRect(d(x + w) - tt, d(y), tt, d(h));
  }

  private redrawCase(): void {
    const g = this.g.clear();
    const d = (n: number) => this.d(n);
    const state = this.caseState;
    const locked = state.kind === 'locked';

    // Shadow on the floor, feet, cabinet with two drawers and brass knobs.
    g.fillStyle(0x000000, 0.35).fillRect(d(6), d(222), d(138), d(10));
    this.fillBox(10, 210, 12, 14, FEET, null);
    this.fillBox(128, 210, 12, 14, FEET, null);
    this.fillBox(4, 132, 142, 78, CABINET);
    g.fillStyle(0x000000, 0.3).fillRect(d(4), d(205), d(142), d(5));
    this.drawRing(14, 142, 122, 26, DRAWER_LINE);
    this.drawRing(14, 174, 122, 26, DRAWER_LINE);
    this.fillBox(70, 152, 10, 6, BRASS, null);
    this.fillBox(70, 184, 10, 6, BRASS, null);
    this.fillBox(0, 124, 150, 8, WOOD_CAP);

    // The glass box: frame, velvet, darker at the bottom, two reflections.
    this.fillBox(6, 12, 138, 112, FRAME);
    this.fillBox(14, 18, 122, 100, locked ? VELVET_LOCKED : VELVET, null);
    g.fillStyle(0x000000, 0.25).fillRect(d(14), d(100), d(122), d(18));
    if (this.isSelected && !locked) {
      g.fillStyle(0xffffff, 0.1).fillRect(d(14), d(18), d(122), d(100));
    }
    this.reflections();

    // The cap on top: brass when this shelf is selected.
    this.fillBox(0, 0, 150, 12, this.isSelected ? BRASS : WOOD_CAP);
    g.fillStyle(this.isSelected ? 0xf7d27a : WOOD_CAP_LIGHT).fillRect(
      d(0),
      d(0),
      d(150),
      Math.max(1, d(3)),
    );

    this.itemImage.setVisible(false);
    this.tag.setVisible(false);
    for (const t of this.plate) t.setVisible(false);

    if (state.kind === 'stocked') {
      const glow = RARITY_COLORS[state.def.rarity];
      // Centred on the item's drawing, which rarely fills its icon evenly.
      const icon = iconCentre(state.def.sprite);
      // The drawing, not its 24x24 square, stands on the cushion (like
      // GlassCabinet.ts), so icons with empty rows below (House Key) don't float.
      const itemY = d(98) + icon.gap * this.itemScale;
      const glowX = d(75) + icon.x * this.itemScale;
      const glowY = itemY + icon.y * this.itemScale;
      for (const [r, a] of [
        [36, 0.1],
        [26, 0.12],
        [16, 0.14],
      ]) {
        g.fillStyle(glow, a).fillCircle(glowX, glowY, d(r));
      }
      this.cushion();
      this.itemImage
        .setTexture(state.def.sprite)
        .setScale(this.itemScale)
        .setPosition(d(75), itemY)
        .setVisible(true);
      this.drawTag(state.price, state.dot);
    } else if (state.kind === 'empty') {
      // A dashed "+" drop target, then the EMPTY plate on the cabinet.
      this.dashedBox(47, 38, 56, 52, 0x9b7bb6);
      this.fillBox(72, 54, 6, 20, 0xc7aee0, null);
      this.fillBox(65, 61, 20, 6, 0xc7aee0, null);
      this.cushion();
      this.plateBox(30, 145, 90, 28, [t('shop.caseEmpty')], [SHOP_THEME.text]);
    } else {
      drawPixelIcon(g, SHOP_ICONS.lock, d(57), d(42), d(4));
      // Darken the whole case.
      g.fillStyle(0x10142a, 0.5).fillRect(d(-4), 0, d(158), d(226));
      this.plateBox(
        5,
        141,
        140,
        56,
        [t('shop.caseLocked1'), t('shop.caseLocked2')],
        [0xc9bfa8, SHOP_THEME.gold],
      );
    }
  }

  private cushion(): void {
    this.fillBox(38, 96, 74, 14, CUSHION, 0x1c1024);
    this.g
      .fillStyle(0xa866b8)
      .fillRect(this.d(38), this.d(96), this.d(74), Math.max(1, this.d(3)));
  }

  /** Two faint diagonal stripes across the velvet, like light on glass. */
  private reflections(): void {
    const d = (n: number) => this.d(n);
    const left = d(14);
    const top = d(18);
    const w = d(122);
    const h = d(100);
    for (const [start, width, alpha] of [
      [0.4, 0.09, 0.13],
      [0.56, 0.05, 0.08],
    ]) {
      this.g.fillStyle(0xffffff, alpha);
      for (let y = 0; y < h; y++) {
        // Lower rows shift left: a stripe leaning like "/".
        const x0 = Math.round(start * w - y * 0.7);
        const x1 = Math.round(x0 + width * w);
        const a = Math.max(0, x0);
        const b = Math.min(w, x1);
        if (b > a) this.g.fillRect(left + a, top + y, b - a, 1);
      }
    }
  }

  private dashedBox(
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const d = (n: number) => this.d(n);
    const t = Math.max(1, d(3));
    const dash = Math.max(2, d(8));
    this.g.fillStyle(color);
    for (let i = 0; i < d(w); i += 2 * dash) {
      const len = Math.min(dash, d(w) - i);
      this.g
        .fillRect(d(x) + i, d(y), len, t)
        .fillRect(d(x) + i, d(y + h) - t, len, t);
    }
    for (let j = 0; j < d(h); j += 2 * dash) {
      const len = Math.min(dash, d(h) - j);
      this.g
        .fillRect(d(x), d(y) + j, t, len)
        .fillRect(d(x + w) - t, d(y) + j, t, len);
    }
  }

  /** A dark plate with a brass rim and centred lines of small text. */
  private plateBox(
    x: number,
    y: number,
    w: number,
    h: number,
    lines: string[],
    colors: number[],
  ): void {
    const d = (n: number) => this.d(n);
    this.fillBox(x, y, w, h, BRASS, OUTLINE, 3);
    this.fillBox(x + 3, y + 3, w - 6, h - 6, SHOP_THEME.ink, null);
    const gap = Math.max(2, d(4));
    const textH = this.label.height;
    const total = lines.length * textH + (lines.length - 1) * gap;
    lines.forEach((line, i) => {
      const t = this.plate[i];
      t.setText(line).setTint(colors[i]).setVisible(true);
      t.setPosition(
        Math.round(d(x + w / 2) - t.width / 2),
        Math.round(d(y + h / 2) - total / 2 + i * (textH + gap)),
      );
    });
  }

  /** The cream price tag on a string, hanging off the cabinet's right side. */
  private drawTag(price: number, dot: number): void {
    const d = (n: number) => this.d(n);
    this.g
      .fillStyle(0xe8dcc0)
      .fillRect(d(118), d(118), Math.max(1, d(2)), d(22));
    this.tagText.setText(price > 0 ? `$${price}` : '$?').setTint(0x3a1a10);
    const dotSize = Math.max(2, d(5));
    const padX = d(8);
    const w = padX * 2 + dotSize + d(4) + this.tagText.width;
    const textH = (TEXT_HEIGHT * this.tagFont) / PIXEL_FONT_SIZE;
    const h = Math.max(d(34), textH + d(12));
    const line = Math.max(1, d(3));
    this.tagBack
      .clear()
      .fillStyle(OUTLINE)
      .fillRect(-line, -line, w + 2 * line, h + 2 * line)
      .fillStyle(CREAM)
      .fillRect(0, 0, w, h)
      .fillStyle(0x000000, 0.3)
      .fillRect(0, h - line, w, line)
      .fillStyle(dot)
      .fillRect(padX, Math.round((h - dotSize) / 2), dotSize, dotSize);
    this.tagText.setPosition(
      padX + dotSize + d(4),
      Math.round((h - textH) / 2),
    );
    const x = Math.min(d(92), Math.floor(this.tagRight - w));
    this.tag.setPosition(x, d(136)).setVisible(true);
  }
}
