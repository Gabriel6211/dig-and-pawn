import type Phaser from 'phaser';
import { px } from '../scenes/layout';
import { Button, type ChunkyStyle } from './Button';
import { paletteColor } from './colors';
import { blockFontFor, bodyFontFor } from './pixelFont';
import type { PixelIcon } from './shopTheme';

/*
 * The menu redesign (A15, the owner's brief): the title's and pause menu's
 * buttons, icons and paper tickets. Numbers are the 960x540 mockup's.
 */

type Grid = readonly string[];
const GRIDS = {
  play: '.x|.xx|.xxx|.xxxx|.xxxx|.xxx|.xx|.x',
  gear: '...xx|.x.xx.x|..xxxx|xxx..xxx|xxx..xxx|..xxxx|.x.xx.x|...xx',
  star: '...xx|...xx|xxxxxxxx|.xxxxxx|..xxxx|.xx..xx|xx....xx|',
  door: 'xxxxx|x...x|x...x.x|x.x.xxxx|x...x.x|x...x|xxxxx|',
  shovel: '.....xxx|......xx|.....x.x|....x|.xxx|xxxx|xxx|xx',
} as const;
export type MenuIcon = keyof typeof GRIDS;

/** One of the brief's 8x8 icons in a colour. */
export function menuIcon(name: MenuIcon, color: number): PixelIcon {
  const rows: Grid = GRIDS[name].split('|');
  const rects: PixelIcon['rects'] = [];
  rows.forEach((row, y) =>
    [...row].forEach((cell, x) => {
      if (cell === 'x') rects.push([x, y, 1, 1, color]);
    }),
  );
  return { size: 8, rects };
}

const C = paletteColor;
export const PAPER = {
  face: C('s'),
  border: C('e'),
  shadow: C('o'),
  label: C('d'),
  value: C('e'),
  dashes: C('w'),
  red: C('R'),
} as const;

/**
 * orange = the main choice, wood = on the beach, paper/danger = on a ticket,
 * chosen = what's in use now (nothing to press).
 */
export type MenuButtonLook = 'orange' | 'wood' | 'paper' | 'danger' | 'chosen';

export function menuButtonLook(
  look: MenuButtonLook,
  k: number,
  edge = 6,
  drop = 0,
): { chunky: ChunkyStyle; fill: number; text: number; icon: number } {
  const line = px(4, k);
  const base = { line, edgeSize: px(edge, k), drop: px(drop, k) };
  const onPaper = look === 'paper' || look === 'danger';
  if (onPaper) {
    const ink = look === 'danger' ? C('R') : C('e');
    return {
      chunky: { ...base, outline: ink, focusOutline: C('O'), edge: C('t') },
      fill: C('s'),
      text: ink,
      icon: ink,
    };
  }
  if (look === 'chosen') {
    return {
      chunky: {
        ...base,
        outline: C('e'),
        // Still shows where the keyboard is.
        focusOutline: C('O'),
        highlight: C('G'),
        edge: C('f'),
        inert: true,
      },
      fill: C('F'),
      text: C('s'),
      icon: C('s'),
    };
  }
  if (look === 'orange') {
    return {
      chunky: {
        ...base,
        // Brown like the ticket's border; dark on the beach, with a drop.
        outline: drop > 0 ? C('o') : C('e'),
        focusOutline: C('y'),
        highlight: C('Y'),
        edge: C('r'),
      },
      fill: C('O'),
      text: C('o'),
      icon: C('o'),
    };
  }
  return {
    chunky: {
      ...base,
      outline: C('o'),
      focusOutline: C('Y'),
      highlight: C('d'),
      edge: C('o'),
    },
    fill: C('e'),
    text: C('s'),
    icon: C('t'),
  };
}

export interface MenuButtonOptions {
  label: string;
  look: MenuButtonLook;
  width: number;
  height: number;
  /** Cap height of the label, in design pixels. */
  cap: number;
  icon?: MenuIcon;
  /** Size of an icon pixel in design pixels. */
  iconPixel?: number;
  edge?: number;
  drop?: number;
  subtitle?: string;
  /** Label and subtitle in block capitals (the title screen). */
  block?: boolean;
  onClick: () => void;
}

/** A chunky menu button centred at (x, y); sizes are in design pixels. */
export function createMenuButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  k: number,
  o: MenuButtonOptions,
): Button {
  const look = menuButtonLook(o.look, k, o.edge, o.drop);
  const fontFor = o.block ? blockFontFor : bodyFontFor;
  const font = fontFor(o.cap * k);
  const small = fontFor(10 * k);
  return new Button(scene, x, y, {
    label: o.label,
    width: px(o.width, k),
    height: px(o.height, k),
    font: font.font,
    fontSize: font.size,
    k,
    onClick: o.onClick,
    flat: {
      fill: look.fill,
      text: look.text,
      chunky: look.chunky,
      centred: true,
      pixelIcon: o.icon ? menuIcon(o.icon, look.icon) : undefined,
      iconPixel: Math.max(1, Math.round((o.iconPixel ?? 3) * k)),
      iconGap: px(12, k),
      subtitle: o.subtitle,
      subtitleSize: small.size,
      subtitleFont: small.font,
    },
  });
}

/**
 * A paper ticket with its border and hard shadow. `weight` scales the border
 * and shadow: 0.5 for small tooltips on the shop floor, so the paper doesn't
 * drown a one-line label.
 */
export function drawTicket(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  k: number,
  weight = 1,
): void {
  const line = Math.max(1, px(4 * weight, k));
  const shadow = Math.max(1, px(8 * weight, k));
  g.fillStyle(PAPER.shadow).fillRect(x + shadow, y + shadow, width, height);
  g.fillStyle(PAPER.border).fillRect(x, y, width, height);
  g.fillStyle(PAPER.face);
  g.fillRect(x + line, y + line, width - 2 * line, height - 2 * line);
}

/** drawTicket's weight for the shop floor's tooltips and speech bubbles. */
export const TIP_WEIGHT = 0.5;

/** A row of dashes `dash` long with equal gaps: tear lines and dotted leaders. */
export function drawDashes(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  dash: number,
  thickness: number,
): void {
  g.fillStyle(PAPER.dashes);
  for (let at = 0; at < width; at += 2 * dash) {
    g.fillRect(x + at, y, Math.min(dash, width - at), thickness);
  }
}

/** Barcode bars: x and width, in a 120-wide strip. */
const BARS = [
  [0, 2],
  [4, 4],
  [12, 2],
  [16, 6],
  [26, 2],
  [30, 6],
  [40, 6],
  [48, 2],
  [52, 6],
  [60, 2],
  [64, 2],
  [70, 2],
  [76, 6],
  [86, 6],
  [96, 6],
  [104, 4],
  [110, 2],
  [114, 6],
] as const;

export function drawBarcode(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  height: number,
  unit: number,
): void {
  g.fillStyle(PAPER.value);
  for (const [bx, bw] of BARS) {
    g.fillRect(x + (bx / 2) * unit, y, (bw / 2) * unit, height);
  }
}

/** A heading in block capitals, its centre at (x, y) in game pixels. */
export function createHeading(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  cap: number,
  k: number,
  tint: number = PAPER.value,
): Phaser.GameObjects.BitmapText {
  const font = blockFontFor(cap * k);
  const label = scene.add
    .bitmapText(0, 0, font.font, text, font.size)
    .setTint(tint);
  return label.setPosition(
    x - Math.floor(label.width / 2),
    y - Math.floor(font.height / 2),
  );
}
