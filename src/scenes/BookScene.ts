import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { COLLECTION_SETS } from '../data/collections';
import { LOCATIONS } from '../data/locations';
import {
  bookItems,
  isDiscovered,
  isSetComplete,
  keepCandidate,
  keepItem,
  setItems,
} from '../systems/collection';
import { gameStore } from '../systems/gameStore';
import { conditionLabel } from '../systems/value';
import type { CollectionSetDef } from '../types/collections';
import type { ItemDef } from '../types/items';
import { Button } from '../ui/Button';
import { COLORS, paletteColor, RARITY_COLORS } from '../ui/colors';
import { ITEM_SLOT_SIZE, ItemSlot, itemSlotScale } from '../ui/itemArt';
import { claimKey, Menu } from '../ui/Menu';
import { Panel } from '../ui/Panel';
import { PIXEL_FONT } from '../ui/pixelFont';
import { TREE_CHECK, uiArtScale } from '../ui/uiKit';
import { fontSize, MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// Layout in the 960x540 design (F8); px() scales it by the UI scale k.
const TAB = { y: 80, width: 224, height: 32, gap: 8 };
const GRID = { x: 36, y: 120, columns: 5, rows: 4, step: 64, cell: 60 };
const GRID_PANEL = { x: 24, y: 108, width: 344, height: 280 };
const DETAIL = { x: 384, y: 108, width: 552, height: 208 };
const SETS = { x: 384, y: 324, width: 552, height: 84, gap: 8 };
const PAD = 16;
const LINE = 22;
/** The icon art inside an item slot, in art pixels (its frame is 2 px wide). */
const ICON = 24;

/** What survives a restart to rebuild the book at a new window size. */
interface KeptState {
  tab: number;
  selected: number;
}

/**
 * The collections book (P6): one page per location with every item that can
 * be found there, and its sets. Items never found are dark silhouettes.
 * Select an item and "Add to collection" keeps a copy from storage for good;
 * one of each of a set's items grants its reward. Rules: systems/collection.ts.
 *
 * Keys: arrows move in the grid, Tab and Enter use the buttons, Esc leaves.
 */
export class BookScene extends Phaser.Scene {
  private k = 1;
  private tab = 0;
  private selected = 0;
  /** "Add to collection" was pressed once; the next press does it. */
  private armed = false;
  /** Said under the grid, e.g. that a set was just completed. */
  private message = '';
  /** Everything redraw() makes again. Cell zones and buttons stay. */
  private page!: Phaser.GameObjects.Container;
  private tabs: Button[] = [];
  private keepButton!: Button;

  constructor() {
    super(SceneKey.Book);
  }

  /** Phaser reuses this object every time the book opens, so reset here. */
  init(kept?: Partial<KeptState>): void {
    this.tab = kept?.tab ?? 0;
    this.selected = kept?.selected ?? 0;
    this.armed = false;
    this.message = '';
    this.tabs = [];
  }

  create(): void {
    this.k = uiScale(this.scale.width, this.scale.height);
    const p = (length: number) => px(length, this.k);
    this.cameras.main.setBackgroundColor(paletteColor('1'));
    const content = this.add.container();
    this.page = this.add.container();
    content.add(this.page);

    const title = this.text(0, 16, 'COLLECTIONS', COLORS.gold, 16);
    title.x = Math.floor((p(MIN_WIDTH) - title.width) / 2);
    content.add(title);

    const span = LOCATIONS.length * (TAB.width + TAB.gap) - TAB.gap;
    const tabX = (MIN_WIDTH - span) / 2 + TAB.width / 2;
    LOCATIONS.forEach((location, i) => {
      const tab = new Button(
        this,
        p(tabX + i * (TAB.width + TAB.gap)),
        p(TAB.y),
        {
          label: location.name,
          width: p(TAB.width),
          height: p(TAB.height),
          k: this.k,
          onClick: () => this.openTab(i),
        },
      );
      content.add(tab);
      this.tabs.push(tab);
    });

    for (let i = 0; i < GRID.columns * GRID.rows; i++) {
      const { x, y } = this.cellPosition(i);
      const zone = this.add
        .zone(x, y, p(GRID.cell), p(GRID.cell))
        .setOrigin(0)
        .setInteractive();
      zone.on('pointerdown', () => this.select(i));
      content.add(zone);
    }

    this.keepButton = new Button(
      this,
      p(DETAIL.x + DETAIL.width / 2),
      p(DETAIL.y + DETAIL.height - 28),
      {
        label: '',
        width: p(480),
        height: p(32),
        k: this.k,
        onClick: () => this.pressKeep(),
      },
    );
    const back = new Button(this, p(GRID_PANEL.x + 112), p(496), {
      label: 'Back to shop',
      width: p(224),
      height: p(32),
      k: this.k,
      onClick: () => fadeTo(this, SceneKey.Shop),
    });
    content.add([this.keepButton, back]);

    // The scene's keys first, so it can claim the arrows before the Menu.
    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => this.handleKey(event);
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }
    new Menu(this, [...this.tabs, this.keepButton, back], {
      arrowKeys: false,
    });

    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
    this.redraw();
    onLayout(this, (width, height) => {
      // A different UI scale means different sizes: rebuild the screen.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        const kept: KeptState = { tab: this.tab, selected: this.selected };
        this.scene.restart(kept);
        return;
      }
      const safe = safeArea(width, height, this.k);
      content.setPosition(safe.x, safe.y);
    });
    fadeIn(this);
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
      fadeTo(this, SceneKey.Shop);
    }
  }

  private openTab(tab: number): void {
    this.tab = tab;
    this.selected = 0;
    this.armed = false;
    this.message = '';
    this.redraw();
  }

  private select(index: number): void {
    if (index < 0 || index >= this.items.length || index === this.selected) {
      return;
    }
    this.selected = index;
    this.armed = false;
    this.message = '';
    this.redraw();
  }

  /** Keeping is for good, so the button asks once more before doing it. */
  private pressKeep(): void {
    const item = this.items[this.selected];
    if (!keepCandidate(gameStore.get(), item.id)) return;
    if (!this.armed) {
      this.armed = true;
      this.redraw();
      return;
    }
    this.armed = false;
    let result = { kept: false, completedSetId: null as string | null };
    // The message is set before the store redraws the page.
    gameStore.update((state) => {
      result = keepItem(state, item.id);
      const set = COLLECTION_SETS.find((s) => s.id === result.completedSetId);
      this.message = set ? `${set.name} complete!` : 'Added to your collection';
    });
    if (!result.kept) return;
    gameStore.save();
    playSfx(result.completedSetId ? 'revealLegendary' : 'upgradeBought');
  }

  // --- Drawing ---------------------------------------------------------------

  /** The items on the open page. */
  private get items(): ItemDef[] {
    return bookItems(LOCATIONS[this.tab].id);
  }

  private cellPosition(i: number): { x: number; y: number } {
    return {
      x: px(GRID.x + (i % GRID.columns) * GRID.step, this.k),
      y: px(GRID.y + Math.floor(i / GRID.columns) * GRID.step, this.k),
    };
  }

  private redraw(): void {
    this.page.removeAll(true);
    this.tabs.forEach((tab, i) =>
      tab.setLabelTint(i === this.tab ? COLORS.gold : COLORS.text),
    );
    this.drawGrid();
    this.drawDetail(this.items[this.selected]);
    COLLECTION_SETS.filter(
      (set) => set.locationId === LOCATIONS[this.tab].id,
    ).forEach((set, i) => this.drawSet(set, i));
  }

  private drawGrid(): void {
    const state = gameStore.get();
    this.panel(GRID_PANEL, 'panel');
    this.items.forEach((item, i) => {
      const { x, y } = this.cellPosition(i);
      const cell = px(GRID.cell, this.k);
      this.page.add(
        new Panel(
          this,
          x,
          y,
          cell,
          cell,
          i === this.selected ? 'inset-selected' : 'inset',
          this.k,
        ),
      );
      this.drawSlot(item, x, y, cell);
      if (item.id in state.collection) {
        this.page.add(
          this.add
            .image(x + cell, y, TREE_CHECK)
            .setOrigin(1, 0)
            .setScale(uiArtScale(this.k)),
        );
      }
    });
    const items = this.items;
    const found = items.filter((d) => isDiscovered(state, d.id)).length;
    const kept = items.filter((d) => d.id in state.collection).length;
    const y = GRID_PANEL.y + GRID_PANEL.height + 12;
    this.label(
      GRID_PANEL.x,
      y,
      `Found ${found} / ${items.length}   Kept ${kept}`,
      COLORS.text,
    );
    if (this.message) {
      this.label(GRID_PANEL.x, y + LINE, this.message, COLORS.gold);
    }
  }

  /** An item in its rarity frame, or its silhouette, centred in a cell. */
  private drawSlot(item: ItemDef, x: number, y: number, cell: number): void {
    const scale = itemSlotScale(this.k);
    const pad = Math.floor((cell - ITEM_SLOT_SIZE * scale) / 2);
    if (isDiscovered(gameStore.get(), item.id)) {
      const slot = new ItemSlot(this, x + pad, y + pad)
        .setItem(item)
        .setScale(scale);
      this.page.add(slot);
    } else {
      this.page.add(
        this.add
          .image(
            x + pad + Math.floor(((ITEM_SLOT_SIZE - ICON) / 2) * scale),
            y + pad + Math.floor(((ITEM_SLOT_SIZE - ICON) / 2) * scale),
            item.sprite,
          )
          .setOrigin(0)
          .setScale(scale)
          .setTintFill(COLORS.line),
      );
    }
  }

  private drawDetail(item: ItemDef): void {
    const state = gameStore.get();
    this.panel(DETAIL, 'panel');
    const x = DETAIL.x + PAD;
    const y = DETAIL.y + PAD;
    const textX = x + 76;
    this.drawSlot(item, px(x, this.k), px(y, this.k), px(GRID.cell, this.k));
    const found = isDiscovered(state, item.id);
    const candidate = keepCandidate(state, item.id);
    const kept = state.collection[item.id];
    if (found) {
      this.label(textX, y, item.name, RARITY_COLORS[item.rarity]);
      const best = state.discovered[item.id];
      this.label(
        textX,
        y + LINE,
        `Best found: ${best === null ? '?' : conditionText(best)}`,
        COLORS.text,
      );
      this.label(
        textX,
        y + 2 * LINE,
        kept
          ? `In your collection: ${conditionText(kept.condition)}`
          : 'Not in your collection',
        kept ? COLORS.gold : COLORS.textDim,
      );
      this.label(x, y + 78, item.description, COLORS.textDim).setMaxWidth(
        px(DETAIL.width - 2 * PAD, this.k),
      );
    } else {
      this.label(textX, y, '???', COLORS.textDim);
      this.label(textX, y + LINE, 'Not found yet', COLORS.textDim);
    }
    this.keepButton.setVisible(candidate !== null);
    if (candidate) {
      const what = kept ? 'Swap in' : 'Add to collection:';
      this.keepButton
        .setLabel(
          this.armed
            ? 'Keep it for good? Press again'
            : `${what} ${conditionText(candidate.condition)}`,
        )
        .setLabelTint(this.armed ? COLORS.gold : COLORS.text);
    }
  }

  /** A set's name, reward and items: kept ones in full colour. */
  private drawSet(set: CollectionSetDef, index: number): void {
    const state = gameStore.get();
    const y = SETS.y + index * (SETS.height + SETS.gap);
    this.panel({ ...SETS, y }, 'inset');
    const items = setItems(set.id);
    const kept = items.filter((d) => d.id in state.collection).length;
    const done = isSetComplete(state, set.id);
    this.label(
      SETS.x + PAD,
      y + 16,
      `${set.name} ${kept}/${items.length}`,
      done ? COLORS.gold : COLORS.text,
    );
    this.label(
      SETS.x + PAD,
      y + 56,
      done ? `Active: ${set.rewardText}` : `Reward: ${set.rewardText}`,
      done ? COLORS.barFull : COLORS.textDim,
    );
    const scale = Math.max(2, Math.floor(2 * this.k));
    const step = 44; // the art has empty edges, so 48 px icons can overlap
    items.forEach((item, i) => {
      const icon = this.add
        .image(
          px(SETS.x + SETS.width - PAD - (items.length - i) * step, this.k),
          px(y + 4, this.k),
          item.sprite,
        )
        .setOrigin(0)
        .setScale(scale);
      if (!isDiscovered(state, item.id)) icon.setTintFill(COLORS.line);
      else if (!(item.id in state.collection)) icon.setAlpha(0.4);
      this.page.add(icon);
    });
  }

  private panel(
    box: { x: number; y: number; width: number; height: number },
    style: 'panel' | 'inset',
  ): void {
    this.page.add(
      new Panel(
        this,
        px(box.x, this.k),
        px(box.y, this.k),
        px(box.width, this.k),
        px(box.height, this.k),
        style,
        this.k,
      ),
    );
  }

  /** Text on the page (made again by redraw). */
  private label(
    x: number,
    y: number,
    text: string,
    tint: number,
  ): Phaser.GameObjects.BitmapText {
    const t = this.text(x, y, text, tint);
    this.page.add(t);
    return t;
  }

  /** Text at design coordinates (960x540) scaled by k; size 8 = body, 16 = heading. */
  private text(
    x: number,
    y: number,
    text: string,
    tint: number,
    size = 8,
  ): Phaser.GameObjects.BitmapText {
    return this.add
      .bitmapText(
        px(x, this.k),
        px(y, this.k),
        PIXEL_FONT,
        text,
        fontSize(size, this.k),
      )
      .setTint(tint);
  }
}

/** e.g. "Good 87%". */
function conditionText(condition: number): string {
  return `${conditionLabel(condition)} ${condition}%`;
}
