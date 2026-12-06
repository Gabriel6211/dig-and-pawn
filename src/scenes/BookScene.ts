import Phaser from 'phaser';
import {
  itemName,
  itemDescription,
  locationName,
  collectionName,
  collectionReward,
} from '../i18n/content';
import { t } from '../i18n';
import { conditionText } from '../ui/conditionText';
import { COLLECTION_SETS } from '../data/collections';
import { LOCATIONS } from '../data/locations';
import {
  bookItems,
  isDiscovered,
  isSetComplete,
  setItems,
} from '../systems/collection';
import { gameStore } from '../systems/gameStore';
import type { HintFacts } from '../systems/onboarding';
import type { CollectionSetDef } from '../types/collections';
import type { ItemDef, Rarity } from '../types/items';
import { makeClickable } from '../ui/clickable';
import { drawPixelIcon } from '../ui/Button';
import { RARITY_COLORS } from '../ui/colors';
import { claimKey, Menu, type MenuItem } from '../ui/Menu';
import { fillRing } from '../ui/Panel';
import { bodyFontFor } from '../ui/pixelFont';
import { createPauseButton } from '../ui/pauseButton';
import { SHOP_ICONS } from '../ui/shopTheme';
import { usingTouch } from '../ui/touch';
import {
  BOOK,
  BookButton,
  drawMark,
  MARK_SIZE,
  type MarkShape,
} from './bookParts';
import { addBackdrop } from './backdrop';
import { MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { togglePause } from './PauseScene';
import { onLayout } from './resize';
import { type FromBook, SceneKey } from './sceneKeys';

// Layout in the 960x540 design (the handoff's numbers); px() scales it.
const COVER = { x: 36, y: 54, width: 888, height: 470 };
const PAGE = { y: 69, width: 421, height: 432 };
const LEFT = { page: 51, x: 73, right: 444 };
const RIGHT = { page: 488, x: 516, right: 887 };
const SPINE = { x: 472, width: 16 };
const GRID = { x: 98, y: 164, columns: 5, rows: 4, cell: 56, gap: 10 };
const FRAME = { x: 516, y: 88, size: 104 };
const DETAIL_X = 634;
const SET = { y: 264, height: 92, gap: 8, side: 84, mini: 34, miniGap: 4 };
/** Icons are 24x24 pixel art, always drawn at a whole-number scale. */
const ICON = 24;
/** How far the book slides up while it appears, and for how long. */
const SLIDE = 16;
const SLIDE_MS = 180;

/** Rarity names on paper: darker than RARITY_COLORS so they can be read. */
const RARITY_INK: Record<Rarity, number> = {
  common: 0x3a4466,
  uncommon: BOOK.greenInk,
  rare: 0x124e89,
  epic: 0x68386c,
  legendary: BOOK.inkSoft,
};

/** Text sizes of the handoff, in its CSS px. */
type TextSize = 12 | 13 | 14 | 15 | 16 | 21 | 22 | 28;

/** What opens the book again as it was (other page, new window size). */
interface BookView {
  tab: number;
  selected?: number;
  /** Don't play the slide again. */
  still: boolean;
  /** The shop's own state, handed back to it when the book closes. */
  shop: object;
}

/** The page the book was left on, until the game is closed. */
let lastTab: number | null = null;

/**
 * The collections book (P6), opened at the shop's lectern: an open book over
 * the blurred shop. Left page: every item of a location, silhouettes until
 * found. Right page: the selected item and the location's sets, whose rewards
 * are active once each of their items was found. Rules: systems/collection.ts.
 *
 * Keys: arrows move in the grid, Tab and Enter use the buttons, Esc closes.
 */
export class BookScene extends Phaser.Scene {
  private k = 1;
  private tab = 0;
  private selected = 0;
  /** The set whose pieces stand out in the grid. */
  private highlighted: string | null = null;
  private still = false;
  private closing = false;
  private shop: object = {};
  /** The blurred shop and the dark layer over it. */
  private behind: (Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle)[] =
    [];
  private hud!: Phaser.GameObjects.Container;
  /** The book itself: everything that slides in. */
  private book!: Phaser.GameObjects.Container;
  /** What redraw() makes again. Buttons and zones stay. */
  private page!: Phaser.GameObjects.Container;
  /** The set rows under the mouse or focus. */
  private litSet: string | null = null;

  constructor() {
    super(SceneKey.Book);
  }

  /** Phaser reuses this object every time the book opens, so reset here. */
  init(view?: Partial<BookView>): void {
    const open = LOCATIONS.map((_, i) => i).filter((i) => this.isOpen(i));
    const tab = view?.tab ?? lastTab ?? open[open.length - 1] ?? 0;
    this.tab = open.includes(tab) ? tab : 0;
    const firstFound = this.items.findIndex((d) => this.found(d));
    this.selected = view?.selected ?? Math.max(0, firstFound);
    this.highlighted = null;
    this.litSet = null;
    this.still = view?.still ?? false;
    this.closing = false;
    this.shop = view?.shop ?? {};
  }

  /** For the tutorial's hints (R2). */
  hintFacts(): HintFacts {
    return { screen: 'Book' };
  }

  create(): void {
    this.k = uiScale(this.scale.width, this.scale.height);
    lastTab = this.tab;
    const backdrop = addBackdrop(this);
    // Clicking outside the book closes it; the cover's zone is in the way.
    const dim = this.add
      .rectangle(0, 0, 1, 1, BOOK.night, 0.5)
      .setOrigin(0)
      .setInteractive();
    dim.on('pointerup', () => this.close());
    const content = this.add.container();
    this.book = this.add.container();
    this.hud = this.add.container();
    content.add([this.book, this.hud]);
    this.behind = backdrop ? [backdrop, dim] : [dim];

    const tabs = this.makeTabs();
    this.drawCover();
    this.book.add(
      this.add
        .zone(
          this.p(COVER.x),
          this.p(COVER.y),
          this.p(COVER.width),
          this.p(COVER.height),
        )
        .setOrigin(0)
        .setInteractive(),
    );
    this.page = this.add.container();
    this.book.add(this.page);
    for (let i = 0; i < this.items.length; i++) {
      const { x, y } = this.cellPosition(i);
      const zone = this.add
        .zone(x, y, this.p(GRID.cell), this.p(GRID.cell))
        .setOrigin(0);
      makeClickable(zone, { onClick: () => this.select(i) });
      this.book.add(zone);
    }
    const rows = this.sets.map((set, i) => {
      const row = new BookButton(
        this,
        this.p(RIGHT.x),
        this.p(this.setY(i)),
        this.p(RIGHT.right - RIGHT.x),
        this.p(SET.height),
        () => {
          this.highlighted = this.highlighted === set.id ? null : set.id;
          this.redraw();
        },
        (lit) => {
          const now = lit
            ? set.id
            : this.litSet === set.id
              ? null
              : this.litSet;
          if (now === this.litSet) return;
          this.litSet = now;
          this.redraw();
        },
      );
      this.book.add(row);
      return row;
    });
    const hud = this.makeHud(this.hud);

    // The scene's keys first, so it can claim the arrows before the Menu.
    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => this.handleKey(event);
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }
    new Menu(this, [...tabs, ...rows, ...hud], { arrowKeys: false });

    this.redraw();
    if (this.still) {
      this.scene.stop(SceneKey.Shop);
    } else {
      const layers = [...this.behind, this.book, this.hud];
      for (const layer of layers) layer.setAlpha(0);
      this.book.y = this.p(SLIDE);
      this.tweens.add({
        targets: this.book,
        y: 0,
        duration: SLIDE_MS,
        ease: 'Quad.Out',
      });
      this.tweens.add({
        targets: layers,
        alpha: 1,
        duration: SLIDE_MS,
        // The shop is hidden now: no need to keep it.
        onComplete: () => this.scene.stop(SceneKey.Shop),
      });
    }
    onLayout(this, (width, height) => {
      // A different UI scale means different sizes: rebuild the screen.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        this.reopen(this.tab, this.selected);
        return;
      }
      const safe = safeArea(width, height, this.k);
      content.setPosition(safe.x, safe.y);
      backdrop?.setDisplaySize(width, height);
      dim.setSize(width, height);
      dim.input?.hitArea.setTo(0, 0, width, height);
    });
  }

  // --- Input -----------------------------------------------------------------

  /** Key events already acted on (Phaser can repeat one; see ui/Menu.ts). */
  private readonly handled = new WeakSet<KeyboardEvent>();

  private handleKey(event: KeyboardEvent): void {
    if (this.handled.has(event)) return;
    this.handled.add(event);
    const step = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -GRID.columns,
      ArrowDown: GRID.columns,
    }[event.key];
    if (step !== undefined) {
      claimKey(event);
      this.select(this.selected + step);
    } else if (event.key === 'Escape') {
      this.close();
    }
  }

  private close(): void {
    if (this.closing) return;
    this.closing = true;
    this.tweens.killAll();
    gameStore.save();
    // The shop is made again underneath; only then does the book slide away.
    const back: FromBook = { fromBook: true };
    this.scene
      .get(SceneKey.Shop)
      .events.once(Phaser.Scenes.Events.CREATE, () => {
        this.tweens.add({
          targets: this.book,
          y: this.p(SLIDE),
          duration: SLIDE_MS,
        });
        this.tweens.add({
          targets: [...this.behind, this.book, this.hud],
          alpha: 0,
          duration: SLIDE_MS,
          onComplete: () => this.scene.stop(),
        });
      });
    this.scene.launch(SceneKey.Shop, { ...this.shop, ...back });
  }

  private reopen(tab: number, selected?: number): void {
    if (this.closing) return;
    const view: BookView = { tab, selected, still: true, shop: this.shop };
    this.scene.restart(view);
  }

  private select(index: number): void {
    if (index < 0 || index >= this.items.length) return;
    this.selected = index;
    this.redraw();
  }

  // --- What's shown ----------------------------------------------------------

  private isOpen(tab: number): boolean {
    return gameStore.get().unlockedLocationIds.includes(LOCATIONS[tab].id);
  }

  private get items(): ItemDef[] {
    return bookItems(LOCATIONS[this.tab].id);
  }

  private get sets(): CollectionSetDef[] {
    return COLLECTION_SETS.filter(
      (set) => set.locationId === LOCATIONS[this.tab].id,
    );
  }

  private found(item: ItemDef): boolean {
    return isDiscovered(gameStore.get(), item.id);
  }

  /** The little sign of a set, on its row and on its items. */
  private mark(setId: string): { shape: MarkShape; color: number } {
    const set = COLLECTION_SETS.find((s) => s.id === setId);
    const index = COLLECTION_SETS.filter(
      (s) => s.locationId === set?.locationId,
    ).findIndex((s) => s.id === setId);
    return index % 2 === 0
      ? { shape: 'circle', color: BOOK.orange }
      : { shape: 'diamond', color: BOOK.green };
  }

  private cellPosition(i: number): { x: number; y: number } {
    const step = GRID.cell + GRID.gap;
    return {
      x: this.p(GRID.x + (i % GRID.columns) * step),
      y: this.p(GRID.y + Math.floor(i / GRID.columns) * step),
    };
  }

  private setY(i: number): number {
    return SET.y + i * (SET.height + SET.gap);
  }

  // --- The book --------------------------------------------------------------

  /** The leather cover, pages, spine, corners and ribbon. */
  private drawCover(): void {
    const g = this.add.graphics();
    this.book.add(g);
    const { x, y, width, height } = COVER;
    const r = this.rect(g);
    r(x, y + 6, width, height, BOOK.ink);
    r(x, y, width, height, BOOK.ink);
    r(x + 3, y + 3, width - 6, height - 6, BOOK.inkSoft);
    r(x + 3, y + 3, width - 6, 3, BOOK.leatherHi);

    // The ribbon hangs out under the cover, with a notch at its end.
    const ribbonX = SPINE.x;
    const ribbonY = y + height - 29;
    r(ribbonX, ribbonY, 16, 34, BOOK.ink);
    r(ribbonX, ribbonY + 34, 6, 6, BOOK.ink);
    r(ribbonX + 10, ribbonY + 34, 6, 6, BOOK.ink);
    r(ribbonX + 2, ribbonY, 12, 32, BOOK.ribbon);
    r(ribbonX + 2, ribbonY + 32, 4, 4, BOOK.ribbon);
    r(ribbonX + 10, ribbonY + 32, 4, 4, BOOK.ribbon);
    r(ribbonX + 4, ribbonY, 2, 30, BOOK.ribbonLight);

    r(SPINE.x, PAGE.y, SPINE.width, PAGE.height, BOOK.gap);
    r(SPINE.x + 3, PAGE.y, SPINE.width - 6, PAGE.height, BOOK.ink);
    for (let i = 0; i < 8; i++) {
      r(SPINE.x + 6, PAGE.y + 24 + i * 53, 4, 8, BOOK.leatherHi);
    }

    for (const left of [true, false]) {
      const px0 = left ? LEFT.page : RIGHT.page;
      /** A box this far in from the page's outer side, on either page. */
      const side = (inset: number, w: number) =>
        left ? px0 + inset : px0 + PAGE.width - inset - w;
      const end = PAGE.y + PAGE.height;
      r(px0, end, PAGE.width, 10, BOOK.shade);
      r(px0, end, PAGE.width, 3, BOOK.tile);
      r(px0, end + 5, PAGE.width, 3, BOOK.tile);
      r(px0, PAGE.y, PAGE.width, PAGE.height, BOOK.paper);
      r(px0, PAGE.y, PAGE.width, 3, 0xffffff);
      // The fold towards the spine.
      r(side(PAGE.width - 12, 7), PAGE.y, 7, PAGE.height, BOOK.recess);
      r(side(PAGE.width - 5, 5), PAGE.y, 5, PAGE.height, BOOK.shade);
      const w = PAGE.width - 24;
      const h = PAGE.height - 14;
      r(side(7, w), PAGE.y + 7, w, 2, BOOK.recess);
      r(side(7, w), end - 9, w, 2, BOOK.recess);
      r(side(7, 2), PAGE.y + 7, 2, h, BOOK.recess);
      r(side(5 + w, 2), PAGE.y + 7, 2, h, BOOK.recess);
      for (const top of [true, false]) {
        r(side(7, 10), top ? PAGE.y + 7 : end - 9, 10, 2, BOOK.leatherHi);
        r(side(7, 2), top ? PAGE.y + 7 : end - 17, 2, 10, BOOK.leatherHi);
      }
    }

    // Gold corner protectors: L shapes, [offset, length, thickness, colour].
    for (const right of [false, true]) {
      for (const bottom of [false, true]) {
        for (const [o, length, t, color] of [
          [0, 24, 6, BOOK.ink],
          [2, 20, 2, BOOK.goldLight],
          [4, 16, 2, BOOK.gold],
        ]) {
          const at = (w: number, h: number) =>
            r(
              right ? x + width - o - w : x + o,
              bottom ? y + height - o - h : y + o,
              w,
              h,
              color,
            );
          at(length, t);
          at(t, length);
        }
      }
    }
  }

  /** The location bookmarks, tucked in behind the cover's top edge. */
  private makeTabs(): BookButton[] {
    const state = gameStore.get();
    const tabs = LOCATIONS.map((location, i) => {
      const open = this.isOpen(i);
      const active = i === this.tab;
      const items = bookItems(location.id);
      const found = items.filter((d) => isDiscovered(state, d.id)).length;
      const name = this.newText(locationName(location), active ? 16 : 15);
      const count = open ? this.newText(`${found}/${items.length}`, 12) : null;
      const pad = this.p(active ? 16 : 14);
      const gap = this.p(8);
      const chip = active ? this.p(6) : 0;
      const lock = open ? 0 : this.p(12) + gap;
      const nameW = Math.ceil(name.width);
      const countW = count ? gap + Math.ceil(count.width) + 2 * chip : 0;
      return {
        i,
        open,
        active,
        name,
        count,
        pad,
        gap,
        chip,
        lock,
        nameW,
        width: 2 * pad + lock + nameW + countW,
      };
    });
    const gap = this.p(6);
    const total =
      tabs.reduce((sum, t) => sum + t.width, 0) + gap * (tabs.length - 1);
    let x = Math.floor((this.p(MIN_WIDTH) - total) / 2);
    const buttons: BookButton[] = [];
    for (const t of tabs) {
      const y = this.p(t.active ? 16 : 22);
      const height = this.p(t.active ? 44 : 38);
      const line = this.p(3);
      const g = this.add.graphics();
      const body = this.add.container(x, y, [g]);
      this.book.add(body);
      const visible = this.p(COVER.y) - y; // the cover hides the rest
      const middle = line + Math.floor((visible - line) / 2);
      const draw = (lit: boolean) => {
        const [border, fill, light] = t.active
          ? [BOOK.ink, BOOK.inkSoft, BOOK.leatherHi]
          : t.open
            ? [BOOK.night, lit ? BOOK.inkSoft : BOOK.ink, BOOK.inkSoft]
            : [BOOK.night, BOOK.slate, BOOK.slate];
        g.clear().fillStyle(border).fillRect(0, 0, t.width, height);
        g.fillStyle(fill).fillRect(line, line, t.width - 2 * line, height);
        g.fillStyle(lit ? BOOK.leatherHi : light);
        g.fillRect(line, line, t.width - 2 * line, line);
        if (t.lock) {
          const u = Math.max(1, Math.round(this.k));
          const top = middle - 7 * u;
          g.fillStyle(BOOK.slateText)
            .fillRect(t.pad + 3 * u, top, 6 * u, 2 * u)
            .fillRect(t.pad + u, top + 2 * u, 2 * u, 4 * u)
            .fillRect(t.pad + 9 * u, top + 2 * u, 2 * u, 4 * u)
            .fillRect(t.pad, top + 6 * u, 12 * u, 8 * u);
          g.fillStyle(fill).fillRect(t.pad + 5 * u, top + 9 * u, 2 * u, 3 * u);
        }
        if (t.count && t.active) {
          const w = Math.ceil(t.count.width) + 2 * t.chip;
          const h = this.capOf(12) + this.p(8);
          g.fillStyle(BOOK.ink).fillRect(
            t.pad + t.nameW + t.gap,
            middle - Math.floor(h / 2),
            w,
            h,
          );
        }
      };
      draw(false);
      const nameY = middle - Math.floor(this.capOf(t.active ? 16 : 15) / 2);
      const color = t.active
        ? BOOK.goldLight
        : t.open
          ? BOOK.tile
          : BOOK.slateText;
      t.name.setTint(color).setPosition(t.pad + t.lock, nameY);
      body.add(t.name);
      if (t.count) {
        t.count
          .setTint(t.active ? BOOK.paper : BOOK.tile)
          .setPosition(
            t.pad + t.lock + t.nameW + t.gap + t.chip,
            middle - Math.floor(this.capOf(12) / 2),
          );
        body.add(t.count);
      }
      if (t.open && !t.active) {
        const button = new BookButton(
          this,
          x,
          y,
          t.width,
          visible,
          () => this.reopen(t.i),
          draw,
        );
        this.book.add(button);
        buttons.push(button);
      } else {
        // Clicks here shouldn't fall through to the backdrop and close it.
        this.book.add(
          this.add.zone(x, y, t.width, visible).setOrigin(0).setInteractive(),
        );
      }
      x += t.width + gap;
    }
    return buttons;
  }

  /** Money top left; Close (brown like the cover) and the shared pause button top right. */
  private makeHud(content: Phaser.GameObjects.Container): MenuItem[] {
    const coin = this.add.graphics();
    const unit = Math.max(2, Math.round(2.2 * this.k));
    const middle = this.p(30);
    drawPixelIcon(
      coin,
      SHOP_ICONS.coins,
      this.p(24),
      middle - Math.floor((9 * unit) / 2),
      unit,
    );
    const moneyX = this.p(24) + 9 * unit + this.p(8);
    const moneyY = middle - Math.floor(this.capOf(22) / 2);
    for (const [drop, color] of [
      [this.p(2), BOOK.night],
      [0, BOOK.goldLight],
    ]) {
      const money = this.newText(`${gameStore.get().money}`, 22);
      content.add(money.setTint(color).setPosition(moneyX, moneyY + drop));
    }
    content.add(coin);

    const button = (
      x: number,
      width: number,
      onClick: () => void,
      icon: (g: Phaser.GameObjects.Graphics) => void,
    ) => {
      const y = this.p(12);
      const height = this.p(36);
      const line = this.p(2);
      const g = this.add.graphics({ x, y });
      const made = new BookButton(this, x, y, width, height, onClick, (lit) => {
        g.clear().fillStyle(lit ? BOOK.goldLight : BOOK.ink);
        g.fillRect(0, 0, width, height);
        g.fillStyle(lit ? BOOK.leatherHi : BOOK.inkSoft);
        g.fillRect(line, line, width - 2 * line, height - 2 * line);
        g.fillStyle(BOOK.leatherHi);
        g.fillRect(line, line, width - 2 * line, line);
        const shade = this.p(3);
        g.fillStyle(BOOK.ink);
        g.fillRect(line, height - line - shade, width - 2 * line, shade);
        g.fillStyle(BOOK.paper);
        icon(g);
      });
      content.add([g, made]);
      return made;
    };
    const u = Math.max(1, Math.round(1.4 * this.k));
    const size = this.p(36);
    const pauseX = this.p(936) - size;
    const pause = createPauseButton(this, size, this.k, () =>
      togglePause(this),
    ).setPosition(
      pauseX + Math.floor(size / 2),
      this.p(12) + Math.floor(size / 2),
    );
    content.add(pause);
    const label = this.newText(t('common.close'), 15).setTint(BOOK.paper);
    const pad = this.p(14);
    const cross = 7 * u;
    const width = 2 * pad + Math.ceil(label.width) + this.p(8) + cross;
    const closeX = pauseX - this.p(8) - width;
    const close = button(
      closeX,
      width,
      () => this.close(),
      (g) => {
        const top = Math.floor((size - cross) / 2);
        for (let i = 0; i < 7; i++) {
          g.fillRect(pad + i * u, top + i * u, u, u);
          g.fillRect(pad + (6 - i) * u, top + i * u, u, u);
          if (i === 6) continue;
          g.fillRect(pad + (i + 1) * u, top + i * u, u, u);
          g.fillRect(pad + (5 - i) * u, top + i * u, u, u);
        }
      },
    );
    content.add(
      label.setPosition(
        closeX + pad + cross + this.p(8),
        this.p(12) + Math.floor((size - this.capOf(15)) / 2),
      ),
    );
    return [close, pause];
  }

  // --- The pages -------------------------------------------------------------

  private redraw(): void {
    this.page.removeAll(true);
    this.drawLeft();
    this.drawDetail(this.items[this.selected]);
    this.drawSets();
  }

  private drawLeft(): void {
    const items = this.items;
    const found = items.filter((d) => this.found(d)).length;
    const heading = this.label(
      LEFT.x,
      88,
      t('book.collections'),
      12,
      BOOK.inkSoft,
    );
    heading.setLetterSpacing(2);
    const name = locationName(LOCATIONS[this.tab]);
    this.label(LEFT.x, 106, name, 28, BOOK.recess).y += this.p(2);
    this.label(LEFT.x, 106, name, 28, BOOK.ink);
    const count = this.label(
      0,
      112,
      t('book.found', { found, total: items.length }),
      14,
    );
    count.setTint(BOOK.inkSoft).x = this.p(LEFT.right) - Math.ceil(count.width);

    const g = this.graphics();
    this.drawDivider(g, LEFT.x, LEFT.right, 146);
    items.forEach((item, i) => this.drawSlot(item, i));

    const r = this.rect(this.graphics());
    const width = LEFT.right - LEFT.x;
    r(LEFT.x, 455, width, 14, BOOK.inkSoft);
    r(LEFT.x + 2, 457, width - 4, 10, BOOK.tile);
    const fill = ((width - 4) * found) / Math.max(1, items.length);
    r(LEFT.x + 2, 457, fill, 10, BOOK.green);
    r(LEFT.x + 2, 457, fill, 2, BOOK.greenLight);
  }

  private drawSlot(item: ItemDef, i: number): void {
    const { x, y } = this.cellPosition(i);
    const cell = this.p(GRID.cell);
    const slot = this.add.container(x, y);
    this.page.add(slot);
    const g = this.add.graphics();
    slot.add(g);
    const found = this.found(item);
    const line = this.p(2);
    if (i === this.selected) {
      const ring = this.p(3);
      g.fillStyle(BOOK.redInk);
      fillRing(g, -ring, -ring, cell + 2 * ring, cell + 2 * ring, ring);
    }
    if (found) {
      const foot = this.p(4);
      g.fillStyle(BOOK.inkSoft).fillRect(0, 0, cell, cell);
      g.fillStyle(BOOK.tile);
      g.fillRect(line, line, cell - 2 * line, cell - line - foot);
      g.fillStyle(RARITY_COLORS[item.rarity]);
      g.fillRect(0, cell - foot, cell, foot);
    } else {
      g.fillStyle(BOOK.recess).fillRect(0, 0, cell, cell);
      g.fillStyle(BOOK.shade).fillRect(0, 0, cell, this.p(3));
    }
    slot.add(this.icon(item, 0, 0, cell));
    if (item.setId !== undefined) {
      const { shape, color } = this.mark(item.setId);
      const u = Math.max(1, Math.round(this.k));
      const top = this.add.graphics();
      const inset = this.p(5);
      drawMark(top, cell - inset - MARK_SIZE * u, inset, shape, color, u);
      slot.add(top);
    }
    if (this.highlighted !== null && item.setId !== this.highlighted) {
      slot.setAlpha(0.25);
    }
  }

  /** An item (or its silhouette) as big as fits a square, centred in it. */
  private icon(
    item: ItemDef,
    x: number,
    y: number,
    box: number,
  ): Phaser.GameObjects.Image {
    const scale = Math.max(1, Math.floor(box / ICON));
    const pad = Math.floor((box - ICON * scale) / 2);
    const image = this.add
      .image(x + pad, y + pad, item.sprite)
      .setOrigin(0)
      .setScale(scale);
    if (!this.found(item)) image.setTintFill(BOOK.shade);
    return image;
  }

  private drawDetail(item: ItemDef): void {
    const state = gameStore.get();
    const found = this.found(item);
    const g = this.graphics();
    const r = this.rect(g);
    const border = found ? RARITY_COLORS[item.rarity] : BOOK.shade;
    const { x, y, size } = FRAME;
    r(x - 4, y - 4, size + 8, size + 8, BOOK.inkSoft);
    r(x - 2, y - 2, size + 4, size + 4, BOOK.paper);
    r(x, y, size, size, border);
    r(x + 3, y + 3, size - 6, size - 6, BOOK.tile);
    this.page.add(
      this.icon(
        item,
        this.p(x + 3),
        this.p(y + 3),
        this.p(x + size - 3) - this.p(x + 3),
      ),
    );

    this.label(DETAIL_X, 88, found ? itemName(item) : '???', 21, BOOK.ink);
    // The rarity pill, then the set it belongs to.
    const pillX = this.p(DETAIL_X);
    const pillY = this.p(112);
    const pillH = this.p(22);
    const rarity = t(`rarity.${item.rarity}`);
    const pad = this.p(8);
    const textY = pillY + Math.floor((pillH - this.capOf(12)) / 2);
    const pill = this.newText(rarity, 12).setTint(RARITY_INK[item.rarity]);
    this.page.add(pill.setPosition(pillX + pad, textY));
    const pillW = Math.ceil(pill.width) + 2 * pad;
    g.fillStyle(RARITY_COLORS[item.rarity]);
    fillRing(g, pillX, pillY, pillW, pillH, this.p(2));
    const set = COLLECTION_SETS.find((s) => s.id === item.setId);
    if (set) {
      const { shape, color } = this.mark(set.id);
      const u = Math.max(1, Math.round(this.k));
      const markX = pillX + pillW + this.p(10);
      const markY = pillY + Math.floor((pillH - MARK_SIZE * u) / 2);
      drawMark(g, markX, markY, shape, color, u);
      const name = this.newText(collectionName(set), 12).setTint(BOOK.inkSoft);
      name.setPosition(markX + MARK_SIZE * u + this.p(6), textY);
      this.page.add(name);
    }
    const text = found
      ? itemDescription(item)
      : t('book.notFound', { location: locationName(LOCATIONS[this.tab]) });
    this.label(DETAIL_X, 144, text, 13, BOOK.ink)
      .setLineSpacing(this.p(3))
      .setMaxWidth(this.p(RIGHT.right - DETAIL_X));

    const best = state.discovered[item.id];
    const stored = state.backroom.filter((i) => i.defId === item.id).length;
    let statX = this.p(RIGHT.x);
    for (const [name, value] of [
      [t('book.bestFound'), found && best != null ? conditionText(best) : '?'],
      [t('book.inStorage'), found ? `${stored}` : '-'],
    ]) {
      const label = this.newText(name, 13).setTint(BOOK.inkSoft);
      label.setPosition(statX, this.p(206));
      const number = this.newText(value, 13).setTint(BOOK.ink);
      statX += Math.ceil(label.width) + this.p(6);
      number.setPosition(statX, this.p(206));
      statX += Math.ceil(number.width) + this.p(20);
      this.page.add([label, number]);
    }
    this.drawDivider(g, RIGHT.x, RIGHT.right, 230);
  }

  private drawSets(): void {
    this.label(RIGHT.x, 246, t('book.sets'), 14, BOOK.inkSoft).setLetterSpacing(
      2,
    );
    const hint = this.label(
      0,
      247,
      t(usingTouch() ? 'book.setsHint.touch' : 'book.setsHint'),
      12,
    );
    hint.setTint(BOOK.inkSoft).x = this.p(RIGHT.right) - Math.ceil(hint.width);
    this.sets.forEach((set, i) => this.drawSet(set, this.setY(i)));
  }

  private drawSet(set: CollectionSetDef, y: number): void {
    const items = setItems(set.id);
    const found = items.filter((d) => this.found(d)).length;
    const done = isSetComplete(gameStore.get(), set.id);
    const chosen = this.highlighted === set.id;
    const g = this.graphics();
    const r = this.rect(g);
    const { x } = RIGHT;
    const width = RIGHT.right - x;
    const border = chosen
      ? BOOK.redInk
      : done
        ? BOOK.green
        : this.litSet === set.id
          ? BOOK.inkSoft
          : BOOK.shade;
    r(x, y, width, SET.height, border);
    const fill = chosen ? BOOK.recess : BOOK.tile;
    r(x + 2, y + 2, width - 4, SET.height - 4, fill);

    const u = Math.max(1, Math.round(this.k));
    const nameY = this.p(y + 10);
    const { shape, color } = this.mark(set.id);
    const markY = nameY + Math.floor((this.capOf(16) - MARK_SIZE * u) / 2);
    drawMark(g, this.p(x + 12), markY, shape, color, u);
    const nameX = this.p(x + 12) + MARK_SIZE * u + this.p(8);
    const name = this.newText(collectionName(set), 16).setTint(BOOK.ink);
    const count = this.newText(`${found}/${items.length}`, 13);
    name.setPosition(nameX, nameY);
    count
      .setTint(BOOK.inkSoft)
      .setPosition(
        nameX + Math.ceil(name.width) + this.p(8),
        nameY + this.capOf(16) - this.capOf(13),
      );
    this.page.add([name, count]);

    items.forEach((item, i) => {
      const boxX = x + 10 + i * (SET.mini + SET.miniGap);
      r(
        boxX,
        y + 28,
        SET.mini,
        SET.mini,
        this.found(item) ? BOOK.paper : chosen ? BOOK.tile : BOOK.recess,
      );
      this.page.add(
        this.icon(item, this.p(boxX), this.p(y + 28), this.p(SET.mini)),
      );
    });
    this.label(
      x + 10,
      y + 72,
      t('book.setReward', {
        state: done ? t('book.active') : t('book.reward'),
        reward: collectionReward(set),
      }),
      12,
      done ? BOOK.greenInk : BOOK.inkSoft,
    );

    // Right side: a check and "Active", or how many are missing.
    const state = this.newText(
      done ? t('book.active') : t('book.toGo', { count: items.length - found }),
      done ? 14 : 13,
    ).setTint(done ? BOOK.greenInk : BOOK.inkSoft);
    const check = done ? 9 * u + this.p(5) : 0;
    const sideX = this.p(RIGHT.right - SET.side);
    const left =
      sideX +
      Math.floor((this.p(SET.side) - check - Math.ceil(state.width)) / 2);
    const middle = this.p(y + SET.height / 2);
    const cap = this.capOf(done ? 14 : 13);
    state.setPosition(left + check, middle - Math.floor(cap / 2));
    this.page.add(state);
    if (done) {
      g.fillStyle(BOOK.greenInk);
      [3, 4, 5, 4, 3, 2, 1, 0].forEach((row, i) =>
        g.fillRect(left + i * u, middle + (row - 4) * u, 2 * u, 2 * u),
      );
    }
  }

  private drawDivider(
    g: Phaser.GameObjects.Graphics,
    left: number,
    right: number,
    y: number,
  ): void {
    const r = this.rect(g);
    const u = Math.max(1, Math.round(this.k));
    const middle = this.p((left + right) / 2);
    r(left, y - 1, (right - left) / 2 - 14, 2, BOOK.shade);
    r((left + right) / 2 + 14, y - 1, (right - left) / 2 - 14, 2, BOOK.shade);
    const half = Math.floor((MARK_SIZE * u) / 2);
    drawMark(
      g,
      middle - half,
      this.p(y) - half,
      'diamond',
      BOOK.orange,
      u,
      BOOK.inkSoft,
    );
  }

  // --- Drawing helpers -------------------------------------------------------

  private p(length: number): number {
    return px(length, this.k);
  }

  private graphics(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    this.page.add(g);
    return g;
  }

  /** Fills boxes given in design pixels; edges are rounded, so boxes that touch there touch here. */
  private rect(g: Phaser.GameObjects.Graphics) {
    return (x: number, y: number, w: number, h: number, color: number) => {
      const left = this.p(x);
      const top = this.p(y);
      g.fillStyle(color).fillRect(
        left,
        top,
        this.p(x + w) - left,
        this.p(y + h) - top,
      );
    };
  }

  /** The font for a handoff text size: capitals are 0.63 of the CSS size. */
  private font(size: TextSize) {
    return bodyFontFor(size * 0.63 * this.k);
  }

  /** The height of a text size's capitals, in game pixels. */
  private capOf(size: TextSize): number {
    return this.font(size).height;
  }

  /** Text that still needs a position, colour and container. */
  private newText(text: string, size: TextSize): Phaser.GameObjects.BitmapText {
    const { font, size: fontSize } = this.font(size);
    return this.add.bitmapText(0, 0, font, text, fontSize);
  }

  /** Text on the page (made again by redraw), at design coordinates. */
  private label(
    x: number,
    y: number,
    text: string,
    size: TextSize,
    tint: number = BOOK.ink,
  ): Phaser.GameObjects.BitmapText {
    const t = this.newText(text, size)
      .setTint(tint)
      .setPosition(this.p(x), this.p(y));
    this.page.add(t);
    return t;
  }
}
