import type Phaser from 'phaser';
import { PALETTE, type PixelMap } from '../art/palette';
import {
  BUTTON_STATES,
  buttonFrame,
  type ButtonState,
  type FrameArt,
  insetFrame,
  panelFrame,
  tooltipFrame,
} from '../art/uiFrames';
import {
  CHECK_BADGE,
  COIN_ICON,
  dotTile,
  LOCK_BADGE,
  QUESTION_MARK,
} from '../art/treeArt';
import { CURSOR_MAP, HAND_MAP, UI_ICONS } from '../art/uiIcons';
import { UPGRADE_ICONS } from '../art/upgradeIcons';
import { fontSize } from '../scenes/layout';

/**
 * The UI kit (A7): every picture the menus and HUD are made of. It's all
 * drawn in code as pixel maps (src/art/uiFrames.ts, uiIcons.ts,
 * upgradeIcons.ts) and turned into textures here, like the item icons.
 */

/** The boxes Panel can draw (see Panel.ts). */
export type PanelStyle =
  'panel' | 'inset' | 'inset-selected' | 'tooltip' | `button-${ButtonState}`;

/** Every frame's art, by style. */
export const FRAMES: Readonly<Record<PanelStyle, FrameArt>> = {
  panel: panelFrame(),
  inset: insetFrame(),
  'inset-selected': insetFrame(true),
  tooltip: tooltipFrame(),
  ...(Object.fromEntries(
    BUTTON_STATES.map((state) => [`button-${state}`, buttonFrame(state)]),
  ) as Record<`button-${ButtonState}`, FrameArt>),
};

/** Texture key of a frame style. */
export const frameKey = (style: PanelStyle): string => `ui-${style}`;

export const ICON_MONEY = 'icon-money';
export const ICON_TIME = 'icon-time';
export const ICON_BAG = 'icon-bag';
export const ICON_PAUSE = 'icon-pause';
/** Upgrade tree art (A11, src/art/treeArt.ts). */
export const TREE_COIN = 'tree-coin';
export const TREE_CHECK = 'tree-check';
export const TREE_LOCK = 'tree-lock';
export const TREE_DOTS = 'tree-dots';
export const TREE_QUESTION = 'tree-question';
/** The mouse pointers (see cursor.ts). */
export const CURSOR = 'ui-cursor';
export const CURSOR_HAND = 'ui-cursor-hand';

/**
 * How many game pixels each frame pixel takes at UI scale k (see uiScale in
 * scenes/layout.ts): 1 in the 960x540 design, 2 once menus are about twice
 * as big. Always whole, so the art stays crisp.
 */
export function uiArtScale(k = 1): number {
  return Math.max(1, Math.round(k));
}

/**
 * How many game pixels each pixel of a small icon takes: the same as a font
 * pixel (2 at 960x540), so icons and text match at every UI scale.
 */
export function iconScale(k = 1): number {
  return fontSize(8, k) / 4;
}

/**
 * Turns a pixel map into a texture called `key`, once (later calls do
 * nothing). `pixelWidth` draws each map pixel that many pixels wide.
 */
export function generatePixelTexture(
  scene: Phaser.Scene,
  key: string,
  map: PixelMap,
  pixelWidth = 1,
): void {
  if (scene.textures.exists(key)) return;
  scene.textures.generate(key, {
    data: [...map],
    pixelWidth,
    // Phaser's type only lists hex-digit keys, but any character works.
    palette: PALETTE as unknown as Phaser.Types.Create.Palette,
  });
}

/**
 * Makes every UI kit texture: the frames, the small icons, the cursors, and
 * one 16x16 icon per upgrade track and the upgrade tree's art (A11). Call once before any menu shows (BootScene does).
 */
export function registerUiKit(scene: Phaser.Scene): void {
  for (const [style, art] of Object.entries(FRAMES)) {
    generatePixelTexture(scene, frameKey(style as PanelStyle), art.map);
  }
  for (const [key, map] of Object.entries(UI_ICONS))
    generatePixelTexture(scene, key, map);
  generatePixelTexture(scene, CURSOR, CURSOR_MAP);
  generatePixelTexture(scene, CURSOR_HAND, HAND_MAP);
  for (const [key, map] of Object.entries(UPGRADE_ICONS)) {
    generatePixelTexture(scene, key, map);
  }
  generatePixelTexture(scene, TREE_COIN, COIN_ICON);
  generatePixelTexture(scene, TREE_CHECK, CHECK_BADGE);
  generatePixelTexture(scene, TREE_LOCK, LOCK_BADGE);
  generatePixelTexture(scene, TREE_DOTS, dotTile());
  generatePixelTexture(scene, TREE_QUESTION, QUESTION_MARK);
}
