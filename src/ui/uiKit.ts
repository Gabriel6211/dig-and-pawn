import type Phaser from 'phaser';

/**
 * The UI kit (A7): every image the menus and HUD are made of. The PNGs live
 * in public/assets/sprites/ and use only the Endesga 32 palette (docs/ART.md),
 * so you can open and edit them in Aseprite. Keep the size and frame layout
 * the same when you do, or update the numbers below.
 */

/** A 9-slice image (see nineSlice.ts): frames side by side, all the same size. */
export interface SliceArt {
  key: string;
  frameWidth: number;
  frameHeight: number;
  /** Size of the corner squares, which never stretch. */
  corner: number;
}

export const PANEL_ART = {
  /** A raised window: dark slate with a 1 px outline and a lit top-left edge. */
  panel: { key: 'ui-panel', frameWidth: 7, frameHeight: 7, corner: 3 },
  /** A sunken well: slots, bars and input boxes. Lit on the bottom-right. */
  inset: { key: 'ui-inset', frameWidth: 7, frameHeight: 7, corner: 3 },
  /** Buttons: 4 frames, one per ButtonFrame. */
  button: { key: 'ui-button', frameWidth: 7, frameHeight: 7, corner: 3 },
} as const satisfies Record<string, SliceArt>;

export type PanelStyle = keyof typeof PANEL_ART;

/** The frames of ui-button.png, left to right. */
export const ButtonFrame = {
  Normal: 0,
  Hover: 1,
  Pressed: 2,
  Disabled: 3,
} as const;

/** 8x8 icons, the same height as the font. */
export const ICON_MONEY = 'icon-money';
export const ICON_TIME = 'icon-time';
export const ICON_SIZE = 8;

/** The mouse pointer (see cursor.ts). Its tip is the top-left pixel. */
export const CURSOR = 'ui-cursor';

const SPRITES = 'assets/sprites';

/** Queues every UI kit image. Call from a scene's preload(). */
export function loadUiKit(load: Phaser.Loader.LoaderPlugin): void {
  for (const art of Object.values(PANEL_ART)) {
    load.image(art.key, `${SPRITES}/${art.key}.png`);
  }
  for (const key of [ICON_MONEY, ICON_TIME, CURSOR]) {
    load.image(key, `${SPRITES}/${key}.png`);
  }
}
