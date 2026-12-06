import type { Rect } from './layout';

/** The shop's phone tabs (M4): what each shows. Pure, so it can be tested; see shopTabs.ts. */
export type ShopTab = 'floor' | 'storage' | 'today';

export const SHOP_TABS: readonly ShopTab[] = ['floor', 'storage', 'today'];

/**
 * Each tab's part of the shop, in 960x540 design pixels (the panels are at
 * ShopScene's STORAGE_PANEL, ITEM_PANEL and TODAY_PANEL). The item panel is
 * in both tray tabs, so pricing sits beside storage and beside Open shop.
 */
export const SHOP_TAB_REGIONS: Record<ShopTab, Rect> = {
  floor: { x: 0, y: 0, width: 960, height: 282 },
  storage: { x: 6, y: 292, width: 696, height: 242 },
  today: { x: 354, y: 292, width: 600, height: 242 },
};

export interface TabView {
  /** Camera zoom. */
  zoom: number;
  /** The camera's viewport on screen: exactly the region at that zoom. */
  viewport: Rect;
  /** The world point at the viewport's centre. */
  centre: { x: number; y: number };
}

/**
 * How the camera shows `region` (game pixels, in the world) as big as fits in
 * `area` (screen pixels): centred across, and at the top or centred down.
 */
export function tabView(region: Rect, area: Rect, top = false): TabView {
  const zoom = Math.min(area.width / region.width, area.height / region.height);
  const width = Math.round(region.width * zoom);
  const height = Math.round(region.height * zoom);
  return {
    zoom,
    viewport: {
      x: area.x + Math.floor((area.width - width) / 2),
      y: top ? area.y : area.y + Math.floor((area.height - height) / 2),
      width,
      height,
    },
    centre: {
      x: region.x + region.width / 2,
      y: region.y + region.height / 2,
    },
  };
}
