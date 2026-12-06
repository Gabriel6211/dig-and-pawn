import Phaser from 'phaser';
import { t } from '../i18n';
import { Button } from '../ui/Button';
import { sceneBand } from '../ui/hud';
import { pixelFontSize } from '../ui/pixelFont';
import { SHOP_THEME } from '../ui/shopTheme';
import { px, sceneFit } from './layout';
import { onLayout } from './resize';
import {
  SHOP_TAB_REGIONS,
  SHOP_TABS,
  tabView,
  type ShopTab,
} from './shopTabLayout';

/**
 * The shop on a phone (M4, option A): three tabs that each zoom the main
 * camera onto one part of the normal 960x540 shop, so it reads bigger
 * without rebuilding the panels. The owner chose this over redrawing every
 * panel for phones (cheaper; text about 7 px, buttons about 26 px).
 *
 * The camera's viewport is cut to exactly the tab's part, so nothing of the
 * other panels shows or can be tapped. The tab bar is drawn by a second
 * camera with no zoom (like the beach's HUD camera, beachCamera.ts).
 */
/** Registry key: true while the HUD overlay should show money and pause in the shop. */
export const SHOP_USES_BAND = 'shopUsesBand';
/** Registry key: the last tab, kept across the shop's restarts. */
const TAB_KEY = 'shopTab';

/** Height of the tab bar, in the phone layout's design pixels. */
const BAR_HEIGHT = 30;
const TAB_WIDTH = 92;
const TAB_GAP = 6;

export interface ShopTabsOptions {
  /** Where the shop's design (0, 0) is in the world, and its UI scale. */
  origin: () => { x: number; y: number; k: number };
  /** True while a full-screen panel (day report, calendar) is open. */
  blocked: () => boolean;
}

export class ShopTabs {
  private readonly scene: Phaser.Scene;
  private readonly options: ShopTabsOptions;
  private hud: Phaser.Cameras.Scene2D.Camera | null = null;
  private bar: Phaser.GameObjects.Container | null = null;
  private buttons = new Map<ShopTab, Button>();
  private barK = 0;
  private compact = false;
  private wasBlocked = false;

  constructor(scene: Phaser.Scene, options: ShopTabsOptions) {
    this.scene = scene;
    this.options = options;
    onLayout(scene, () => this.apply());
    const sort = () => this.sort();
    scene.events.on(Phaser.Scenes.Events.PRE_RENDER, sort);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.PRE_RENDER, sort);
      if (this.hud) scene.cameras.remove(this.hud);
      this.hud = null;
      scene.registry.set(SHOP_USES_BAND, false);
    });
  }

  /** The tab on screen (on desktop it changes nothing). */
  get tab(): ShopTab {
    const tab = this.scene.registry.get(TAB_KEY) as ShopTab | undefined;
    return tab && SHOP_TABS.includes(tab) ? tab : 'storage';
  }

  /** True on a phone, where only one tab shows at a time. */
  get active(): boolean {
    return this.compact;
  }

  /** Shows a tab (phone only; on desktop the whole shop is on screen). */
  show(tab: ShopTab): void {
    if (tab === this.tab) return;
    this.scene.registry.set(TAB_KEY, tab);
    this.apply();
  }

  /** Call every frame: follows a full-screen panel opening or closing. */
  update(): void {
    if (this.compact && this.options.blocked() !== this.wasBlocked) {
      this.apply();
    }
  }

  /** Points the cameras at the current tab, or resets them on desktop. */
  apply(): void {
    const { scene } = this;
    const main = scene.cameras.main;
    const { width, height } = scene.scale;
    this.compact = sceneFit(scene).compact;
    this.wasBlocked = this.options.blocked();
    if (!this.compact) {
      this.reset(main, width, height);
      if (this.hud) scene.cameras.remove(this.hud);
      this.hud = null;
      this.bar?.setVisible(false);
      for (const object of scene.children.list) object.cameraFilter = 0;
      scene.registry.set(SHOP_USES_BAND, false);
      return;
    }
    if (!this.hud) {
      this.hud = scene.cameras.add(0, 0, width, height, false, 'tabs');
    }
    this.hud.setSize(width, height);
    this.buildBar();
    this.bar?.setVisible(!this.wasBlocked);
    // The day report and the calendar cover the screen at the normal size.
    if (this.wasBlocked) {
      this.reset(main, width, height);
      scene.registry.set(SHOP_USES_BAND, false);
      return;
    }
    const tab = this.tab;
    const { x, y, k } = this.options.origin();
    const r = SHOP_TAB_REGIONS[tab];
    const region = {
      x: x + px(r.x, k),
      y: y + px(r.y, k),
      width: px(r.width, k),
      height: px(r.height, k),
    };
    const barTop = height - this.barHeight;
    // The floor has its own top row (money, buttons, pause); the tray tabs
    // sit under the HUD overlay's band.
    const top = tab === 'floor' ? 0 : sceneBand(scene).height;
    const view = tabView(
      region,
      { x: 0, y: top, width, height: barTop - top },
      tab === 'floor',
    );
    const v = view.viewport;
    main.setViewport(v.x, v.y, v.width, v.height);
    main.setZoom(view.zoom);
    main.centerOn(view.centre.x, view.centre.y);
    scene.registry.set(SHOP_USES_BAND, tab !== 'floor');
    for (const [key, button] of this.buttons) button.setFocused(key === tab);
  }

  private get barHeight(): number {
    return px(BAR_HEIGHT, sceneFit(this.scene).k);
  }

  private reset(
    camera: Phaser.Cameras.Scene2D.Camera,
    width: number,
    height: number,
  ): void {
    camera.setViewport(0, 0, width, height);
    camera.setZoom(1).setScroll(0, 0);
  }

  /** The tab bar along the bottom, rebuilt when the phone scale changes. */
  private buildBar(): void {
    const { scene } = this;
    const k = sceneFit(scene).k;
    const { width, height } = scene.scale;
    const barHeight = this.barHeight;
    if (!this.bar || k !== this.barK) {
      this.bar?.destroy();
      this.buttons.clear();
      this.barK = k;
      const back = scene.add.rectangle(0, 0, 1, 1, SHOP_THEME.ink).setOrigin(0);
      const line = scene.add
        .rectangle(0, 0, 1, Math.max(2, px(2, k)), SHOP_THEME.gold)
        .setOrigin(0);
      this.bar = scene.add.container(0, 0, [back, line]).setDepth(1000);
      const band = sceneBand(scene);
      SHOP_TABS.forEach((tab, i) => {
        const button = new Button(scene, 0, 0, {
          label: t(`shop.tab.${tab}`),
          width: px(TAB_WIDTH, k),
          height: band.box,
          fontSize: pixelFontSize(band.labelScale),
          k,
          flat: { fill: SHOP_THEME.wood, text: SHOP_THEME.text, padX: 8 },
          onClick: () => this.show(tab),
        });
        button.setX(px(6 + TAB_WIDTH / 2 + i * (TAB_WIDTH + TAB_GAP), k));
        this.bar?.add(button);
        this.buttons.set(tab, button);
      });
    }
    const [back, line] = this.bar.list as Phaser.GameObjects.Rectangle[];
    back.setSize(width, barHeight);
    line.setSize(width, line.height);
    this.bar.setPosition(0, height - barHeight);
    for (const button of this.buttons.values()) {
      button.setY(Math.round(barHeight / 2));
    }
  }

  /** The bar is drawn only by the unzoomed camera, the rest only by the zoomed one. */
  private sort(): void {
    if (!this.hud || !this.bar) return;
    const main = this.scene.cameras.main;
    for (const object of this.scene.children.list) {
      object.cameraFilter = object === this.bar ? main.id : this.hud.id;
    }
  }
}
