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
  hubMedallion,
  LOCK_BADGE,
  mapTile,
  nodeFrame,
  TREE_NODE_STATES,
  type TreeNodeState,
} from '../art/treeArt';
import { CURSOR_MAP, UI_ICONS } from '../art/uiIcons';
import { UPGRADE_ICONS } from '../art/upgradeIcons';
import { fontSize } from '../scenes/layout';

/**
 * The UI kit (A7): every picture the menus and HUD are made of. It's all
 * drawn in code as pixel maps (src/art/uiFrames.ts, uiIcons.ts,
 * upgradeIcons.ts) and turned into textures here, like the item icons.
 */

/** The boxes Panel can draw (see Panel.ts). */
export type PanelStyle =
  | 'panel'
  | 'inset'
  | 'inset-selected'
  | 'tooltip'
  | `button-${ButtonState}`
  | `node-${TreeNodeState}`;

/** Every frame's art, by style. */
export const FRAMES: Readonly<Record<PanelStyle, FrameArt>> = {
  panel: panelFrame(),
  inset: insetFrame(),
  'inset-selected': insetFrame(true),
  tooltip: tooltipFrame(),
  ...(Object.fromEntries(
    BUTTON_STATES.map((state) => [`button-${state}`, buttonFrame(state)]),
  ) as Record<`button-${ButtonState}`, FrameArt>),
  // The upgrade tree's node frames (A11), one per node state.
  ...(Object.fromEntries(
    TREE_NODE_STATES.map((state) => [`node-${state}`, nodeFrame(state)]),
  ) as Record<`node-${TreeNodeState}`, FrameArt>),
};

/** Texture key of a frame style. */
export const frameKey = (style: PanelStyle): string => `ui-${style}`;

export const ICON_MONEY = 'icon-money';
export const ICON_TIME = 'icon-time';
export const ICON_BAG = 'icon-bag';
export const ICON_PAUSE = 'icon-pause';
/** Upgrade tree art (A11, src/art/treeArt.ts). */
export const TREE_HUB = 'tree-hub';
export const TREE_LOCK = 'tree-lock';
export const TREE_MAP = 'tree-map';
/** The mouse pointer (see cursor.ts). */
export const CURSOR = 'ui-cursor';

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

function generate(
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
 * Makes every UI kit texture: the frames, the small icons, the cursor, and
 * one 48x48 icon per upgrade track (24x24 maps drawn at 2x, the size the
 * upgrade tree expects). Call once before any menu shows (BootScene does).
 */
export function registerUiKit(scene: Phaser.Scene): void {
  for (const [style, art] of Object.entries(FRAMES)) {
    generate(scene, frameKey(style as PanelStyle), art.map);
  }
  for (const [key, map] of Object.entries(UI_ICONS)) generate(scene, key, map);
  generate(scene, CURSOR, CURSOR_MAP);
  for (const [key, map] of Object.entries(UPGRADE_ICONS)) {
    generate(scene, key, map, 2);
  }
  generate(scene, TREE_HUB, hubMedallion(), 2);
  generate(scene, TREE_LOCK, LOCK_BADGE, 2);
  generate(scene, TREE_MAP, mapTile());
}
