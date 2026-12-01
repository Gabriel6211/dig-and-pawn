import Phaser from 'phaser';
import { playMusic, playSfx } from '../audio/audio';
import { SHOP_FAST_FORWARD } from '../data/balance';
import { SHOP_MUSIC } from '../data/sounds';
import {
  dealerPrice,
  junkSale,
  sellAllJunk,
  sellToDealer,
} from '../systems/dealer';
import { gameStore } from '../systems/gameStore';
import {
  notebookLines,
  notebookVerdict,
  quickPrices,
  valueHint,
  valuePercent,
  VERDICT_TEXT,
  type QuickPrice,
} from '../systems/pricing';
import { formatTime } from '../systems/run';
import { backroomOrder, type StorageSort } from '../systems/shop';
import {
  canOpenShop,
  placeOnShelf,
  pricedSlots,
  removeFromShelf,
  setShelfPrice,
  swapOntoShelf,
  type Visit,
} from '../systems/shop';
import { conditionLabel } from '../systems/value';
import type { ItemInstance } from '../types/items';
import { Button } from '../ui/Button';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { ITEM_SLOT_SIZE, ItemSlot } from '../ui/itemArt';
import { itemDefOf } from '../ui/itemCard';
import { claimKey, Menu } from '../ui/Menu';
import { PIXEL_FONT } from '../ui/pixelFont';
import { MIN_WIDTH, safeArea } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { DayReportPanel } from './DayReportPanel';
import { REACTION_COLORS, ShopCustomers } from './ShopCustomers';
import { addAsepriteSprite } from './sprites';
import { fadeIn, fadeTo } from './transition';

// Everything is in safe-area pixels (0..480 x 0..270).

// The shop floor: shelves along the back wall, customers walk in from the door.
const FLOOR = { x: 8, y: 20, width: 464, height: 96 };
const DOOR = { x: 452, y: 80, width: 20, height: 36 };
/** The spinning test coin (A2), on the wall above the door. */
const COIN = { x: 462, y: 30 };
const SHELF_SPACING = 72;
const SHELF_CENTRE_X = 220;
const SHELF_SLOT = ITEM_SLOT_SIZE;
/** Top of a shelf item's slot: it sits on the table (TABLE_Y). */
const SHELF_ITEM_Y = 38;
const TABLE_Y = 66;
const TABLE_WIDTH = 48;
const TABLE_HEIGHT = 12;
const FEET_Y = 112;
const BUBBLE_Y = 24;

// The backroom grid.
// 7 columns of 28 px slots end at x 236, left of the panel at 248.
const COLUMNS = 7;
const ROWS = 3;
const SLOT = ITEM_SLOT_SIZE;
const SLOT_GAP = 4;
const GRID_X = 16;
const GRID_Y = 134;
const GRID_WIDTH = COLUMNS * (SLOT + SLOT_GAP) - SLOT_GAP;
const GRID_HEIGHT = ROWS * (SLOT + SLOT_GAP) - SLOT_GAP;

// The selected item's panel.
const PANEL_X = 248;
const PANEL_WIDTH = 224;
const CONTROLS_Y = 196;
const SMALL_BUTTON = 24;
const BUTTON_HEIGHT = 16;
const PRICE_BOX = { x: 300, width: 60 };
/** The Bargain / Fair / High row under the price box. */
const QUICK_Y = CONTROLS_Y + 16;
const QUICK_WIDTH = 72;
const QUICK_LABELS: Record<QuickPrice, string> = {
  bargain: 'Bargain',
  fair: 'Fair',
  high: 'High',
};
/** Digits the price box takes (MAX_PRICE has 5). */
const MAX_DIGITS = 5;

const SLOT_BORDER = 0x3a4a52;
const SLOT_BACK = 0x111518;
const FLOOR_COLOR = 0x3b2f2a;
const WALL_COLOR = 0x2f2522;
const TABLE_COLOR = 0x6b4f3a;

/**
 * Key events this scene already acted on. Phaser can deliver the same event
 * more than once when keys arrive within one frame (see ui/Menu.ts); without
 * this, typing "105" quickly gave "$11010".
 */
const handledEvents = new WeakSet<KeyboardEvent>();

/**
 * How storage is sorted. Kept outside the scene so the choice is remembered
 * every time you come back to the shop (until the page is reloaded).
 */
let storageSort: StorageSort = 'newest';

type Selection =
  { kind: 'backroom'; index: number } | { kind: 'shelf'; slot: number };

/**
 * The pawn shop (C8). Up top, the shop floor: shelves with your prices, where
 * customers walk in during the shop day. Below, the backroom (run finds) and
 * the selected item's panel: put it on a shelf, sell it to the dealer, or
 * set a shelf item's price.
 *
 * You never see an item's real value. Customers react to your price ("What a
 * steal!", "Way too pricey!") and the notebook remembers it; see
 * systems/pricing.ts. Rules live in systems/shop.ts and systems/dealer.ts.
 *
 * Keys: arrows move the selection (Up from the backroom's top row reaches the
 * shelves), digits type a shelf item's price, Enter sets it and Esc cancels;
 * Tab moves between the buttons and Enter/Space presses one.
 */
export class ShopScene extends Phaser.Scene {
  private selection: Selection = { kind: 'backroom', index: 0 };
  /** The first backroom row shown, when there are more than ROWS rows. */
  private scrollRow = 0;
  /** The price being typed for the selected shelf, or null when not typing. */
  private draft: string | null = null;
  /** The last thing that happened, shown under the backroom. */
  private status = '';
  /** The end-of-day report, while it's on screen. */
  private reportPanel: DayReportPanel | null = null;
  /** The backroom, newest finds first: what the grid shows. */
  private items: ItemInstance[] = [];

  private content!: Phaser.GameObjects.Container;
  private shelves!: Phaser.GameObjects.Graphics;
  private shelfPrices: Phaser.GameObjects.BitmapText[] = [];
  private slots!: Phaser.GameObjects.Graphics;
  /** Framed item icons, drawn over the slot graphics. */
  private shelfIcons: ItemSlot[] = [];
  private backroomIcons: ItemSlot[] = [];
  private title!: Phaser.GameObjects.BitmapText;
  private range!: Phaser.GameObjects.BitmapText;
  private emptyText!: Phaser.GameObjects.BitmapText;
  private statusText!: Phaser.GameObjects.BitmapText;
  private infoLines: Phaser.GameObjects.BitmapText[] = [];
  private priceBox!: Phaser.GameObjects.Graphics;
  private priceText!: Phaser.GameObjects.BitmapText;
  private priceHelp!: Phaser.GameObjects.BitmapText;
  private shelfButtons: Button[] = [];
  private quickButtons: Record<QuickPrice, Button> | null = null;
  /** The backroom item being dragged towards a shelf, if any. */
  private dragging: ItemInstance | null = null;
  private dragGhost!: ItemSlot;
  private backroomButtons: Button[] = [];
  private dealerButton!: Button;
  private junkButton!: Button;
  private openButton!: Button;
  private sortButton!: Button;
  private toShelfButton!: Button;
  private priceZone!: Phaser.GameObjects.Zone;
  /** One line on the shop floor saying what's going on (open, closed, what to do). */
  private floorSign!: Phaser.GameObjects.BitmapText;
  private customers!: ShopCustomers;

  constructor() {
    super(SceneKey.Shop);
  }

  /** Phaser reuses this object every time the shop opens, so reset here. */
  init(): void {
    this.selection = { kind: 'backroom', index: 0 };
    this.scrollRow = 0;
    this.draft = null;
    this.status = '';
    this.reportPanel = null;
    this.shelfPrices = [];
    this.shelfIcons = [];
    this.backroomIcons = [];
    this.infoLines = [];
    this.shelfButtons = [];
    this.quickButtons = null;
    this.dragging = null;
    this.backroomButtons = [];
  }

  create(): void {
    // The HUD overlay starts the first time we reach the shop and then stays
    // running on top of every scene that follows.
    if (!this.scene.isActive(SceneKey.UI)) this.scene.launch(SceneKey.UI);
    playMusic(SHOP_MUSIC);
    // Fast-forward changes these; a new visit starts at normal speed.
    this.time.timeScale = 1;
    this.tweens.timeScale = 1;

    this.cameras.main.setBackgroundColor(0x2a2320);
    this.content = this.add.container();
    this.createFloor();
    this.createBackroom();
    this.createPanel();
    // A drag starts only after the mouse moves a few pixels, so a plain
    // click still just selects. The ghost is the item following the mouse.
    this.input.dragDistanceThreshold = 4;
    this.dragGhost = new ItemSlot(this, 0, 0);
    this.content.add(this.dragGhost);

    // The scene's own keys first, so a typed price's Enter can be claimed
    // before the Menu would press a button with it.
    this.createControls();
    const go = new Button(this, 340, 252, {
      label: 'Go detecting',
      width: 132,
      height: BUTTON_HEIGHT,
      onClick: () => this.leaveTo(SceneKey.LocationSelect),
    });
    this.openButton = new Button(this, 190, 252, {
      label: '',
      width: 156,
      height: BUTTON_HEIGHT,
      onClick: () => this.pressOpen(),
    });
    const upgrades = new Button(this, 56, 252, {
      label: 'Upgrades',
      width: 88,
      height: BUTTON_HEIGHT,
      onClick: () => this.leaveTo(SceneKey.Upgrades),
    });
    this.content.add([upgrades, this.openButton, go]);
    new Menu(
      this,
      [
        this.sortButton,
        ...this.backroomButtons,
        ...this.shelfButtons,
        ...Object.values(this.quickButtons ?? {}),
        this.junkButton,
        upgrades,
        this.openButton,
        go,
      ],
      { arrowKeys: false },
    );

    this.customers = new ShopCustomers(
      this,
      {
        content: this.content,
        shelfX: (slot) => this.shelfX(slot),
        doorX: DOOR.x + DOOR.width / 2,
        feetY: FEET_Y,
        bubbleY: BUBBLE_Y,
      },
      (visit) => this.onVisit(visit),
    );

    // Redraw on every change: sales, customers, and the F9 debug panel.
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    onLayout(this, (width, height) => {
      const safe = safeArea(width, height);
      this.content.setPosition(safe.x, safe.y);
    });
    this.redraw();
    fadeIn(this);
  }

  update(_time: number, delta: number): void {
    if (this.customers.update(delta)) {
      this.customers.setSpeed(1);
      const { report } = this.customers;
      this.status = `Closed. Sold ${report.sales.length} for $${report.earned}.`;
      this.redraw();
      this.reportPanel = new DayReportPanel(
        this,
        this.content,
        gameStore.get().day,
        report,
        () => (this.reportPanel = null),
      );
    } else if (this.customers.isOpen) {
      this.updateOpenButton();
    }
  }

  // --- Building the screen ---------------------------------------------------

  private text(
    x: number,
    y: number,
    value = '',
    tint: number = COLORS.text,
  ): Phaser.GameObjects.BitmapText {
    const t = this.add.bitmapText(x, y, PIXEL_FONT, value).setTint(tint);
    this.content.add(t);
    return t;
  }

  private shelfX(slot: number): number {
    const count = gameStore.get().displaySlots.length;
    return Math.round(
      SHELF_CENTRE_X + (slot - (count - 1) / 2) * SHELF_SPACING,
    );
  }

  private createFloor(): void {
    const g = this.add.graphics();
    g.fillStyle(WALL_COLOR).fillRect(FLOOR.x, FLOOR.y, FLOOR.width, 52);
    g.fillStyle(FLOOR_COLOR).fillRect(
      FLOOR.x,
      FLOOR.y + 52,
      FLOOR.width,
      FLOOR.height - 52,
    );
    g.fillStyle(0x1a1412).fillRect(DOOR.x, DOOR.y, DOOR.width, DOOR.height);
    this.content.add(g);
    // A2's pipeline test: a sheet exported from Aseprite, animated by its tag.
    this.content.add(
      addAsepriteSprite(this, COIN.x, COIN.y, 'fx-coin-spin', 'spin'),
    );
    this.shelves = this.add.graphics();
    this.content.add(this.shelves);
    this.title = this.text(0, 8, '', COLORS.gold);
    // Between the tables and the customers' heads.
    this.floorSign = this.text(0, TABLE_Y + TABLE_HEIGHT + 4);

    gameStore.get().displaySlots.forEach((_, slot) => {
      const x = this.shelfX(slot);
      this.shelfPrices.push(this.text(x, TABLE_Y + 2));
      const icon = new ItemSlot(this, x - SHELF_SLOT / 2, SHELF_ITEM_Y);
      this.shelfIcons.push(icon);
      this.content.add(icon);
      // A drop zone: a backroom item dragged here lands on this shelf.
      const zone = this.add
        .zone(x - TABLE_WIDTH / 2, SHELF_ITEM_Y - 4, TABLE_WIDTH, 42)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true, dropZone: true })
        .setData('slot', slot);
      zone.on('pointerdown', () => {
        // With a storage item selected, clicking an empty shelf puts it there.
        const empty = gameStore.get().displaySlots[slot] === null;
        if (empty && this.selectedBackroomItem()) this.toShelf(slot);
        else this.select({ kind: 'shelf', slot });
      });
      this.content.add(zone);
    });
  }

  private createBackroom(): void {
    this.text(GRID_X, GRID_Y - 12, 'STORAGE', COLORS.textDim);
    this.sortButton = new Button(this, GRID_X + 104, GRID_Y - 9, {
      label: '',
      width: 92,
      height: 12,
      onClick: () => this.toggleSort(),
    });
    this.content.add(this.sortButton);
    this.range = this.text(0, GRID_Y - 12, '', COLORS.textDim);
    this.slots = this.add.graphics();
    this.content.add(this.slots);
    this.emptyText = this.text(0, 0, 'Empty. Go detecting!', COLORS.textDim);
    this.emptyText.setPosition(
      GRID_X + Math.floor((GRID_WIDTH - this.emptyText.width) / 2),
      GRID_Y + Math.floor(GRID_HEIGHT / 2) - 4,
    );
    this.statusText = this.text(
      GRID_X,
      GRID_Y + GRID_HEIGHT + 6,
      '',
      COLORS.gold,
    );

    for (let i = 0; i < COLUMNS * ROWS; i++) {
      const { x, y } = slotPosition(i);
      const icon = new ItemSlot(this, x, y);
      this.backroomIcons.push(icon);
      this.content.add(icon);
      const zone = this.add
        .zone(x, y, SLOT, SLOT)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true, draggable: true });
      zone.on('pointerdown', () => {
        const index = this.scrollRow * COLUMNS + i;
        if (index < this.items.length) this.select({ kind: 'backroom', index });
      });
      // Drag and drop (E1): drag a storage item onto a shelf.
      zone.on('dragstart', () => {
        this.dragging = this.items[this.scrollRow * COLUMNS + i] ?? null;
      });
      zone.on('drag', (pointer: Phaser.Input.Pointer) =>
        this.moveDragGhost(pointer),
      );
      zone.on(
        'drop',
        (_p: Phaser.Input.Pointer, target: Phaser.GameObjects.Zone) => {
          const slot = target.getData('slot') as number | undefined;
          if (this.dragging && slot !== undefined) {
            this.dropOnShelf(slot, this.dragging);
          }
        },
      );
      zone.on('dragend', () => {
        this.dragging = null;
        this.dragGhost.setItem(null);
      });
      this.content.add(zone);
    }
  }

  private createPanel(): void {
    for (let i = 0; i < 6; i++) {
      this.infoLines.push(this.text(PANEL_X, 122 + i * 10));
    }
    const button = (
      x: number,
      width: number,
      label: string,
      onClick: () => void,
      y = CONTROLS_Y,
    ) => {
      const b = new Button(this, x, y, {
        label,
        width,
        height: BUTTON_HEIGHT,
        onClick,
      });
      this.content.add(b);
      return b;
    };

    // Backroom item: put it on a shelf, or sell it to the dealer right away.
    this.backroomButtons = [
      (this.toShelfButton = button(PANEL_X + 46, 92, 'To shelf', () =>
        this.toShelf(),
      )),
      (this.dealerButton = button(PANEL_X + 160, 128, '', () =>
        this.sellToDealer(),
      )),
    ];

    // Shelf item: -5 -1 [price] +1 +5, and back to the backroom.
    const small = (x: number, label: string, step: number) =>
      button(x, SMALL_BUTTON, label, () => this.nudgePrice(step));
    this.priceBox = this.add.graphics();
    this.content.add(this.priceBox);
    this.priceText = this.text(0, CONTROLS_Y - 4);
    this.priceHelp = this.text(
      PANEL_X,
      QUICK_Y + 12,
      '0-9 type, Enter set, Esc cancel',
      COLORS.textDim,
    );
    // Clicking the price box starts typing. It overlaps "To shelf" and
    // "Dealer", so drawPanel() turns it off unless a shelf item is selected;
    // otherwise it swallowed clicks on those buttons.
    this.priceZone = this.add
      .zone(
        PRICE_BOX.x,
        CONTROLS_Y - BUTTON_HEIGHT / 2,
        PRICE_BOX.width,
        BUTTON_HEIGHT,
      )
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    this.priceZone.on('pointerdown', () => {
      if (this.selectedShelfItem()) {
        this.draft = '';
        this.redraw();
      }
    });
    this.content.add(this.priceZone);
    this.shelfButtons = [
      small(PANEL_X + 12, '-5', -5),
      small(PANEL_X + 38, '-1', -1),
      small(PRICE_BOX.x + PRICE_BOX.width + 14, '+1', 1),
      small(PRICE_BOX.x + PRICE_BOX.width + 40, '+5', 5),
      button(PANEL_X + PANEL_WIDTH - 22, 44, 'Back', () => this.toBackroom()),
    ];
    // Bargain / Fair / High: one click sets a ready-made price.
    const quick = (index: number, kind: QuickPrice) => {
      const x = PANEL_X + QUICK_WIDTH / 2 + index * (QUICK_WIDTH + 4);
      const b = new Button(this, x, QUICK_Y, {
        label: QUICK_LABELS[kind],
        width: QUICK_WIDTH,
        height: 12,
        onClick: () => this.setQuickPrice(kind),
      });
      this.content.add(b);
      return b;
    };
    this.quickButtons = {
      bargain: quick(0, 'bargain'),
      fair: quick(1, 'fair'),
      high: quick(2, 'high'),
    };

    this.junkButton = button(
      PANEL_X + PANEL_WIDTH / 2,
      PANEL_WIDTH,
      '',
      () => this.sellJunk(),
      CONTROLS_Y + 32,
    );
  }

  // --- Input -----------------------------------------------------------------

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.addCapture([
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
        Phaser.Input.Keyboard.KeyCodes.BACKSPACE,
      ]);
      const onKey = (event: KeyboardEvent) => this.handleKey(event);
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }
    // The mouse wheel scrolls the backroom without changing the selection.
    this.input.on(
      'wheel',
      (_p: unknown, _o: unknown, _dx: number, dy: number) => {
        this.scrollTo(this.scrollRow + Math.sign(dy));
        this.redraw();
      },
    );
  }

  private handleKey(event: KeyboardEvent): void {
    if (handledEvents.has(event)) return;
    handledEvents.add(event);
    // The day report takes every key while it's open; these close it.
    if (this.reportPanel) {
      claimKey(event);
      if (
        event.key === 'Enter' ||
        event.key === 'Escape' ||
        event.key === ' '
      ) {
        this.reportPanel.close();
      }
      return;
    }
    if (/^[0-9]$/.test(event.key)) {
      this.typeDigit(event.key);
      return;
    }
    switch (event.key) {
      case 'Backspace':
        if (this.draft !== null) {
          this.draft = this.draft.slice(0, -1);
          this.redraw();
        }
        return;
      case 'Enter':
        if (this.draft !== null) {
          claimKey(event); // don't also press the focused button
          this.commitDraft();
        }
        return;
      case 'Escape':
        if (this.draft !== null) {
          claimKey(event);
          this.draft = null;
          this.redraw();
        }
        return;
      case 's':
      case 'S':
        return this.toggleSort();
      case 'ArrowLeft':
        return this.moveSelection(-1, 0);
      case 'ArrowRight':
        return this.moveSelection(1, 0);
      case 'ArrowUp':
        return this.moveSelection(0, -1);
      case 'ArrowDown':
        return this.moveSelection(0, 1);
    }
  }

  private moveSelection(dx: number, dy: number): void {
    const shelfCount = gameStore.get().displaySlots.length;
    const last = this.items.length - 1;
    const sel = this.selection;
    if (sel.kind === 'shelf') {
      if (dx !== 0) {
        const slot = Phaser.Math.Clamp(sel.slot + dx, 0, shelfCount - 1);
        this.select({ kind: 'shelf', slot });
      } else if (dy > 0 && last >= 0) {
        // Down from the shelves: the backroom's first visible row.
        const index = Math.min(last, this.scrollRow * COLUMNS + sel.slot);
        this.select({ kind: 'backroom', index });
      }
      return;
    }
    if (last < 0) {
      if (dy < 0) this.select({ kind: 'shelf', slot: 0 });
      return;
    }
    if (dx !== 0) {
      const index = Phaser.Math.Clamp(sel.index + dx, 0, last);
      this.select({ kind: 'backroom', index });
    } else if (dy < 0) {
      if (sel.index - COLUMNS >= 0) {
        this.select({ kind: 'backroom', index: sel.index - COLUMNS });
      } else {
        // Up from the top row: the shelves.
        const slot = Math.min(shelfCount - 1, sel.index % COLUMNS);
        this.select({ kind: 'shelf', slot });
      }
    } else if (dy > 0) {
      this.select({
        kind: 'backroom',
        index: Math.min(last, sel.index + COLUMNS),
      });
    }
  }

  /** Switches storage between newest-first and rarest-first, keeping the selected item selected. */
  private toggleSort(): void {
    const selected =
      this.selection.kind === 'backroom'
        ? this.items[this.selection.index]?.uid
        : undefined;
    storageSort = storageSort === 'newest' ? 'rarity' : 'newest';
    this.redraw();
    const index = this.items.findIndex((item) => item.uid === selected);
    if (index >= 0) this.select({ kind: 'backroom', index });
  }

  private select(selection: Selection): void {
    this.selection = selection;
    this.draft = null;
    if (selection.kind === 'backroom') {
      const row = Math.floor(selection.index / COLUMNS);
      if (row < this.scrollRow) this.scrollTo(row);
      else if (row >= this.scrollRow + ROWS) this.scrollTo(row - ROWS + 1);
    }
    this.redraw();
  }

  private scrollTo(row: number): void {
    const maxRow = Math.max(0, Math.ceil(this.items.length / COLUMNS) - ROWS);
    this.scrollRow = Phaser.Math.Clamp(row, 0, maxRow);
  }

  // --- Actions ---------------------------------------------------------------

  private selectedBackroomItem(): ItemInstance | undefined {
    return this.selection.kind === 'backroom'
      ? this.items[this.selection.index]
      : undefined;
  }

  private selectedShelfItem(): ItemInstance | undefined {
    return this.selection.kind === 'shelf'
      ? gameStore.get().displaySlots[this.selection.slot]?.item
      : undefined;
  }

  /**
   * Puts a storage item on shelf `target` (a click or drop on that shelf), or
   * on the first free shelf ("To shelf").
   */
  private toShelf(target?: number, item = this.selectedBackroomItem()): void {
    if (!item) return;
    let slot: number | null = null;
    gameStore.update((state) => {
      slot = placeOnShelf(state, item.uid, target);
    });
    const placed = slot as number | null;
    if (placed === null) {
      this.status =
        target === undefined
          ? 'The shelves are full.'
          : `Shelf ${target + 1} is taken. Drag an item on it to swap.`;
      this.redraw();
      return;
    }
    // Select it so its price can be typed straight away.
    this.status = '';
    this.select({ kind: 'shelf', slot: placed });
  }

  /**
   * A storage item dropped on a shelf: it goes there, and whatever the shelf
   * held goes back to storage (owner's request: an easy way to change it).
   */
  private dropOnShelf(slot: number, item: ItemInstance): void {
    let out: ItemInstance | null | undefined;
    gameStore.update((state) => {
      out = swapOntoShelf(state, item.uid, slot);
    });
    const swapped = out as ItemInstance | null | undefined;
    if (swapped === undefined) return;
    this.status = swapped
      ? `${itemDefOf(swapped).name} went back to storage.`
      : '';
    this.select({ kind: 'shelf', slot });
  }

  private toBackroom(): void {
    if (this.selection.kind !== 'shelf') return;
    const { slot } = this.selection;
    this.status = ''; // e.g. "The shelves are full." no longer applies
    gameStore.update((state) => {
      removeFromShelf(state, slot);
    });
  }

  private sellToDealer(): void {
    const item = this.selectedBackroomItem();
    if (!item) return;
    const name = itemDefOf(item).name;
    gameStore.update((state) => {
      const price = sellToDealer(state, item.uid);
      if (price !== null) {
        this.status = `Dealer took ${name}: +$${price}`;
        playSfx('cashRegister');
      }
    });
  }

  private sellJunk(): void {
    gameStore.update((state) => {
      const { count, earned } = sellAllJunk(state);
      if (count > 0) {
        this.status = `Dealer took ${count} junk: +$${earned}`;
        playSfx('cashRegister');
      }
    });
  }

  private typeDigit(digit: string): void {
    if (!this.selectedShelfItem()) return;
    const draft = this.draft ?? '';
    if (draft.length >= MAX_DIGITS || (draft === '' && digit === '0')) return;
    this.draft = draft + digit;
    this.redraw();
  }

  private commitDraft(): void {
    const draft = this.draft;
    this.draft = null;
    if (draft && this.selection.kind === 'shelf') {
      const { slot } = this.selection;
      gameStore.update((state) => {
        setShelfPrice(state, slot, Number(draft));
      });
    }
    this.redraw();
  }

  /** Bargain / Fair / High. Rarer items need the notebook to know the price first. */
  private setQuickPrice(kind: QuickPrice): void {
    if (this.selection.kind !== 'shelf') return;
    const { slot } = this.selection;
    const shelf = gameStore.get().displaySlots[slot];
    if (!shelf) return;
    const price = quickPrices(
      shelf.item,
      gameStore.get().priceBook[shelf.item.defId],
    )[kind];
    this.draft = null;
    if (price === null) {
      this.status = `${QUICK_LABELS[kind]}: customers haven't said yet.`;
      this.redraw();
      return;
    }
    this.status = '';
    gameStore.update((state) => {
      setShelfPrice(state, slot, price);
    });
  }

  /** Moves the dragged item's ghost (its framed icon) under the mouse. */
  private moveDragGhost(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.dragGhost
      .setItem(itemDefOf(this.dragging))
      .setPosition(
        Math.round(pointer.worldX - this.content.x - SLOT / 2),
        Math.round(pointer.worldY - this.content.y - SLOT / 2),
      );
  }

  /** The -5/-1/+1/+5 buttons. An unpriced item starts from $0. */
  private nudgePrice(step: number): void {
    if (this.selection.kind !== 'shelf') return;
    const { slot } = this.selection;
    const shelf = gameStore.get().displaySlots[slot];
    if (!shelf) return;
    this.draft = null;
    gameStore.update((state) => {
      setShelfPrice(state, slot, shelf.price + step);
    });
  }

  private pressOpen(): void {
    if (this.customers.isOpen) {
      // While open, the button toggles fast-forward.
      const speed = this.customers.currentSpeed === 1 ? SHOP_FAST_FORWARD : 1;
      this.customers.setSpeed(speed);
      this.updateOpenButton();
      return;
    }
    if (!canOpenShop(gameStore.get())) {
      this.status = 'Already opened today. Go detecting!';
    } else if (pricedSlots(gameStore.get()).length === 0) {
      this.status = 'Put items on shelves and price them first.';
    } else if (this.customers.open()) {
      this.status = 'Open! Watch the customers react.';
    }
    this.redraw();
  }

  /** Go detecting or to the upgrades, but not while customers are in. */
  private leaveTo(scene: SceneKey): void {
    if (this.customers.isOpen) {
      this.status = 'Wait until the shop closes.';
      this.redraw();
      return;
    }
    fadeTo(this, scene);
  }

  private onVisit(visit: Visit | null): void {
    if (visit?.buys) {
      this.status = `Sold ${itemDefOf(visit.item).name} for $${visit.price}!`;
      this.redraw();
    }
  }

  // --- Drawing ---------------------------------------------------------------

  /** The open button and the floor sign: is the shop open, and what to do next. */
  private updateOpenButton(): void {
    const state = gameStore.get();
    let sign: string;
    let tint: number = COLORS.textDim;
    if (this.customers.isOpen) {
      const time = formatTime(this.customers.remainingMs);
      const speed = this.customers.currentSpeed;
      this.openButton.setLabel(`Speed: x${speed} (click)`);
      if (this.customers.remainingMs > 0) {
        sign = `OPEN ${time} - customers are coming`;
        tint = COLORS.barFull;
      } else {
        sign = 'CLOSING - the last customers are leaving';
        tint = COLORS.gold;
      }
    } else if (canOpenShop(state)) {
      this.openButton.setLabel('Open shop (1 min)');
      sign =
        pricedSlots(state).length > 0
          ? 'Ready: press Open shop. Customers come for 1 min.'
          : 'Put items on shelves and price them, then Open shop.';
    } else {
      this.openButton.setLabel('Closed for today');
      sign = 'CLOSED today. Go detecting to start a new day.';
      tint = COLORS.danger;
    }
    if (this.floorSign.text !== sign) {
      this.floorSign.setText(sign);
      this.floorSign.x = Math.floor(
        FLOOR.x + (DOOR.x - FLOOR.x - this.floorSign.width) / 2,
      );
    }
    this.floorSign.setTint(tint);
  }

  /** Redraws everything that depends on the state and the selection. */
  private redraw(): void {
    const state = gameStore.get();
    this.items = backroomOrder(state.backroom, storageSort);
    this.sortButton.setLabel(
      storageSort === 'newest' ? 'Sort: Newest' : 'Sort: Rarity',
    );
    const count = this.items.length;
    // Keep the selection valid after sales and moves.
    if (this.selection.kind === 'backroom') {
      if (count === 0) {
        this.selection = { kind: 'shelf', slot: 0 };
      } else if (this.selection.index >= count) {
        this.selection = { kind: 'backroom', index: count - 1 };
      }
    }
    this.scrollTo(this.scrollRow);

    this.title.setText(`PAWN SHOP - Day ${state.day}`);
    this.title.x = Math.floor((MIN_WIDTH - this.title.width) / 2);
    this.drawShelves();
    this.drawBackroom();
    this.drawPanel();
    this.updateOpenButton();
    this.statusText.setText(this.status);
  }

  private drawShelves(): void {
    const g = this.shelves.clear();
    gameStore.get().displaySlots.forEach((shelf, slot) => {
      const x = this.shelfX(slot);
      const left = x - SHELF_SLOT / 2;
      if (this.selection.kind === 'shelf' && this.selection.slot === slot) {
        g.fillStyle(COLORS.focus).fillRect(
          x - TABLE_WIDTH / 2 - 2,
          SHELF_ITEM_Y - 4,
          TABLE_WIDTH + 4,
          TABLE_Y + TABLE_HEIGHT - SHELF_ITEM_Y + 6,
        );
        g.fillStyle(WALL_COLOR).fillRect(
          x - TABLE_WIDTH / 2,
          SHELF_ITEM_Y - 2,
          TABLE_WIDTH,
          TABLE_Y + TABLE_HEIGHT - SHELF_ITEM_Y + 2,
        );
      }
      g.fillStyle(TABLE_COLOR).fillRect(
        x - TABLE_WIDTH / 2,
        TABLE_Y,
        TABLE_WIDTH,
        TABLE_HEIGHT,
      );
      drawSlot(g, left, SHELF_ITEM_Y, SHELF_SLOT, shelf !== null);
      this.shelfIcons[slot].setItem(shelf ? itemDefOf(shelf.item) : null);

      const label = this.shelfPrices[slot];
      if (!shelf) label.setText('').setTint(COLORS.textDim);
      else if (shelf.price > 0) {
        // The tag's colour is the notebook's verdict on this price: red too
        // pricey, gold pricey, white fair, green steal, dim when unknown.
        const verdict = notebookVerdict(
          shelf.item,
          shelf.price,
          gameStore.get().priceBook[shelf.item.defId],
        );
        label
          .setText(`$${shelf.price}`)
          .setTint(verdict ? REACTION_COLORS[verdict] : COLORS.textDim);
      } else label.setText('$?').setTint(COLORS.textDim);
      label.x = Math.round(x - label.width / 2);
    });
  }

  private drawBackroom(): void {
    const count = this.items.length;
    const first = this.scrollRow * COLUMNS;
    const shownEnd = Math.min(count, first + COLUMNS * ROWS);
    this.range.setText(
      count > COLUMNS * ROWS ? `${first + 1}-${shownEnd} of ${count}` : '',
    );
    this.range.x = GRID_X + GRID_WIDTH - this.range.width;
    this.emptyText.setVisible(count === 0);

    const g = this.slots.clear();
    for (let i = 0; i < COLUMNS * ROWS; i++) {
      const { x, y } = slotPosition(i);
      const index = first + i;
      const item = this.items[index];
      if (
        this.selection.kind === 'backroom' &&
        index === this.selection.index
      ) {
        g.fillStyle(COLORS.focus).fillRect(x - 2, y - 2, SLOT + 4, SLOT + 4);
      }
      drawSlot(g, x, y, SLOT, item !== undefined);
      this.backroomIcons[i].setItem(item ? itemDefOf(item) : null);
    }
  }

  private drawPanel(): void {
    const state = gameStore.get();
    const lines: [string, number][] = [];
    const backroomItem = this.selectedBackroomItem();
    const shelf =
      this.selection.kind === 'shelf'
        ? state.displaySlots[this.selection.slot]
        : null;
    const item = backroomItem ?? shelf?.item;

    if (item) {
      const def = itemDefOf(item);
      lines.push([def.name, RARITY_COLORS[def.rarity]]);
      lines.push([
        `${def.rarity.toUpperCase()}  ${conditionText(item)}`,
        COLORS.textDim,
      ]);
      // The notebook: what customers said about this kind of item.
      const notes = state.priceBook[item.defId];
      // On a shelf: what the notebook says about the price asked right now.
      // Common and uncommon also show it as a share of their value.
      if (shelf && shelf.price > 0) {
        const verdict = notebookVerdict(item, shelf.price, notes);
        const percent = valuePercent(item, shelf.price);
        const at =
          percent === null
            ? `At $${shelf.price}`
            : `At $${shelf.price} (${percent}%)`;
        lines.push(
          verdict
            ? [`${at}: ${VERDICT_TEXT[verdict]}`, REACTION_COLORS[verdict]]
            : [`${at}: no reactions yet`, COLORS.textDim],
        );
      }
      const learned = notebookLines(item, notes);
      if (learned.length === 0)
        lines.push([valueHint(item, notes), COLORS.textDim]);
      learned.forEach((line) => lines.push([line, COLORS.gold]));
    } else if (this.selection.kind === 'shelf') {
      lines.push([`Shelf ${this.selection.slot + 1}: empty`, COLORS.text]);
      lines.push(['Pick an item in storage, then', COLORS.textDim]);
      lines.push(['click this shelf (or drag it', COLORS.textDim]);
      lines.push(['here).', COLORS.textDim]);
    }
    this.infoLines.forEach((text, i) => {
      const [value, tint] = lines[i] ?? ['', COLORS.text];
      text.setText(value).setTint(tint);
    });

    this.backroomButtons.forEach((b) =>
      b.setVisible(backroomItem !== undefined),
    );
    if (backroomItem) {
      this.dealerButton.setLabel(`Dealer: $${dealerPrice(backroomItem)}`);
      this.toShelfButton.setLabel(
        state.displaySlots.includes(null) ? 'To shelf' : 'Shelves full',
      );
    }

    const onShelf = shelf !== null && shelf !== undefined;
    if (this.priceZone.input) this.priceZone.input.enabled = onShelf;
    this.shelfButtons.forEach((b) => b.setVisible(onShelf));
    this.drawQuickButtons(onShelf ? shelf : null);
    // The junk button's spot shows the typing help while pricing.
    this.junkButton.setVisible(!onShelf);
    this.priceHelp.setVisible(onShelf);
    this.priceText.setVisible(onShelf);
    const g = this.priceBox.clear();
    if (onShelf) {
      const typing = this.draft !== null;
      g.fillStyle(typing ? COLORS.focus : SLOT_BORDER).fillRect(
        PRICE_BOX.x,
        CONTROLS_Y - BUTTON_HEIGHT / 2,
        PRICE_BOX.width,
        BUTTON_HEIGHT,
      );
      g.fillStyle(SLOT_BACK).fillRect(
        PRICE_BOX.x + 1,
        CONTROLS_Y - BUTTON_HEIGHT / 2 + 1,
        PRICE_BOX.width - 2,
        BUTTON_HEIGHT - 2,
      );
      const value = typing
        ? `$${this.draft}_`
        : shelf.price > 0
          ? `$${shelf.price}`
          : 'no price';
      this.priceText
        .setText(value)
        .setTint(!typing && shelf.price === 0 ? COLORS.danger : COLORS.text);
      this.priceText.x = Math.round(
        PRICE_BOX.x + (PRICE_BOX.width - this.priceText.width) / 2,
      );
    }

    const junk = junkSale(state.backroom);
    this.junkButton.setLabel(
      junk.count > 0
        ? `Dealer: all junk (${junk.count}) $${junk.earned}`
        : 'No junk in storage',
    );
  }

  /**
   * Bargain / Fair / High with their prices. A button whose price isn't known
   * yet is dim; the one matching the current price is gold.
   */
  private drawQuickButtons(
    shelf: { item: ItemInstance; price: number } | null,
  ): void {
    if (!this.quickButtons) return;
    const prices = shelf
      ? quickPrices(shelf.item, gameStore.get().priceBook[shelf.item.defId])
      : null;
    for (const [kind, button] of Object.entries(this.quickButtons) as [
      QuickPrice,
      Button,
    ][]) {
      button.setVisible(prices !== null);
      if (!prices || !shelf) continue;
      const price = prices[kind];
      button.setLabel(
        price === null ? QUICK_LABELS[kind] : `${QUICK_LABELS[kind]} $${price}`,
      );
      button.setLabelTint(
        price === null
          ? COLORS.textDim
          : price === shelf.price
            ? COLORS.gold
            : COLORS.text,
      );
    }
  }
}

/** Top-left of visible backroom slot `i`. */
function slotPosition(i: number): { x: number; y: number } {
  return {
    x: GRID_X + (i % COLUMNS) * (SLOT + SLOT_GAP),
    y: GRID_Y + Math.floor(i / COLUMNS) * (SLOT + SLOT_GAP),
  };
}

/**
 * One slot's background: a dark inside, plus a dim border when it's empty. A
 * filled slot's rarity frame and icon come from its ItemSlot, drawn on top.
 */
function drawSlot(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  filled: boolean,
): void {
  if (!filled) g.fillStyle(SLOT_BORDER).fillRect(x, y, size, size);
  g.fillStyle(SLOT_BACK).fillRect(x + 2, y + 2, size - 4, size - 4);
}

function conditionText(item: ItemInstance): string {
  return `${conditionLabel(item.condition)} ${item.condition}%`;
}
