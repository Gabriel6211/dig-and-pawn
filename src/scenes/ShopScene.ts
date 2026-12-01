import Phaser from 'phaser';
import { playMusic, playSfx } from '../audio/audio';
import { SHOP_FAST_FORWARD } from '../data/balance';
import { SHOP_MUSIC } from '../data/sounds';
import {
  estimateFor,
  estimateText,
  expertAppraise,
  expertFee,
} from '../systems/appraisal';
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
  valuePercent,
  VERDICT_TEXT,
  type QuickPrice,
} from '../systems/pricing';
import { CUSTOMER_TYPE_NAMES } from '../systems/customers';
import type { Haggle } from '../systems/haggle';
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
import { ITEM_SLOT_SIZE, ItemSlot, itemSlotScale } from '../ui/itemArt';
import { itemDefOf } from '../ui/itemCard';
import { claimKey, Menu } from '../ui/Menu';
import { PIXEL_FONT, PIXEL_FONT_SIZE, TEXT_HEIGHT } from '../ui/pixelFont';
import { fontSize, MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { DayReportPanel } from './DayReportPanel';
import { HagglePanel } from './HagglePanel';
import { REACTION_COLORS, ShopCustomers } from './ShopCustomers';
import { addAsepriteSprite } from './sprites';
import { fadeIn, fadeTo } from './transition';

// Everything is in design pixels of the 960x540 safe area. The scene scales
// them by its UI scale k with this.p() (see uiScale in layout.ts), so the shop
// fills big windows. 1-2 px lines and borders are not scaled.

// The shop floor: shelves along the back wall, customers walk in from the door.
const FLOOR = { x: 16, y: 40, width: 928, height: 192 };
/** How tall the back wall is; the rest of FLOOR is the floor. */
const WALL_HEIGHT = 104;
const DOOR = { x: 904, y: 160, width: 40, height: 72 };
/** The spinning test coin (A2), on the wall above the door. */
const COIN = { x: 924, y: 60 };
const SHELF_SPACING = 144;
const SHELF_CENTRE_X = 440;
const TABLE_Y = 132;
const TABLE_WIDTH = 96;
const TABLE_HEIGHT = 24;
const FEET_Y = 224;
const BUBBLE_Y = 48;

// The backroom grid. Item slots (A5) are the 28 px rarity frame at a
// whole-number scale (itemSlotScale: 2x = 56 px in the 960x540 design), so
// their size doesn't follow px(); see grid(). At 2x, 7 columns end at x 472,
// left of the panel at 496.
const COLUMNS = 7;
const ROWS = 3;
const SLOT_GAP = 8;
const GRID_X = 32;
const GRID_Y = 268;
/** The row of text above the grid ("STORAGE") and the panel's first line. */
const HEADER_Y = GRID_Y - 24;
/** Stacked text lines are this far apart. */
const LINE_HEIGHT = 20;

// The selected item's panel.
const PANEL_X = 496;
const PANEL_WIDTH = 448;
const CONTROLS_Y = 392;
const SMALL_BUTTON = 48;
const BUTTON_HEIGHT = 32;
/** Buttons that only hold a short line of text (sort, Bargain / Fair / High). */
const SHORT_BUTTON_HEIGHT = 24;
const PRICE_BOX = { x: 600, width: 120 };
/** The Bargain / Fair / High row under the price box. */
const QUICK_Y = CONTROLS_Y + 32;
const QUICK_WIDTH = 144;
const QUICK_GAP = 8;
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

/** What survives a restart to rebuild the shop at a new window size. */
interface KeptState {
  selection: Selection;
  scrollRow: number;
  status: string;
}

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
  /** UI scale (see uiScale in layout.ts), fixed until the scene restarts. */
  private k = 1;
  /** The window changed size while customers were in; rebuild when they leave. */
  private relayoutPending = false;
  private selection: Selection = { kind: 'backroom', index: 0 };
  /** The first backroom row shown, when there are more than ROWS rows. */
  private scrollRow = 0;
  /** The price being typed for the selected shelf, or null when not typing. */
  private draft: string | null = null;
  /** The last thing that happened, shown under the backroom. */
  private status = '';
  /** The end-of-day report, while it's on screen. */
  private reportPanel: DayReportPanel | null = null;
  /** The haggle (E4), while one is on screen. */
  private hagglePanel: HagglePanel | null = null;
  /** The backroom, newest finds first: what the grid shows. */
  private items: ItemInstance[] = [];

  private content!: Phaser.GameObjects.Container;
  private shelves!: Phaser.GameObjects.Graphics;
  private room!: Phaser.GameObjects.Graphics;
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
  /** "Appraise: $X" (E5): shown for a backroom item whose value is hidden. */
  private appraiseButton!: Button;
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

  /**
   * Phaser reuses this object every time the shop opens, so reset here.
   * `kept` is passed when the scene restarts to fit a new window size.
   */
  init(kept?: Partial<KeptState>): void {
    this.selection = kept?.selection ?? { kind: 'backroom', index: 0 };
    this.scrollRow = kept?.scrollRow ?? 0;
    this.draft = null;
    this.status = kept?.status ?? '';
    this.relayoutPending = false;
    this.reportPanel = null;
    this.hagglePanel = null;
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
    this.k = uiScale(this.scale.width, this.scale.height);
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
    this.input.dragDistanceThreshold = this.p(8);
    this.dragGhost = this.itemSlot(0, 0);
    this.content.add(this.dragGhost);

    // The scene's own keys first, so a typed price's Enter can be claimed
    // before the Menu would press a button with it.
    this.createControls();
    const go = this.button(680, 504, 264, BUTTON_HEIGHT, 'Go detecting', () =>
      this.leaveTo(SceneKey.LocationSelect),
    );
    this.openButton = this.button(380, 504, 312, BUTTON_HEIGHT, '', () =>
      this.pressOpen(),
    );
    const upgrades = this.button(112, 504, 176, BUTTON_HEIGHT, 'Upgrades', () =>
      this.leaveTo(SceneKey.Upgrades),
    );
    const detectors = this.button(
      886,
      504,
      132,
      BUTTON_HEIGHT,
      'Detector',
      () => this.leaveTo(SceneKey.Detectors),
    );
    new Menu(
      this,
      [
        this.sortButton,
        ...this.backroomButtons,
        this.appraiseButton,
        ...this.shelfButtons,
        ...Object.values(this.quickButtons ?? {}),
        this.junkButton,
        upgrades,
        this.openButton,
        go,
        detectors,
      ],
      { arrowKeys: false },
    );

    this.customers = new ShopCustomers(
      this,
      {
        content: this.content,
        k: this.k,
        shelfX: (slot) => this.shelfX(slot),
        doorX: this.p(DOOR.x + DOOR.width / 2),
        feetY: this.p(FEET_Y),
        bubbleY: this.p(BUBBLE_Y),
      },
      (visit) => this.onVisit(visit),
      (haggle, done) => this.openHaggle(haggle, done),
    );

    // Redraw on every change: sales, customers, and the F9 debug panel.
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    onLayout(this, (width, height) => {
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        // A new UI scale needs every box rebuilt at the new size. Not while
        // customers are in, though: that would cut their visits short.
        this.relayoutPending = true;
        if (this.restartIfIdle()) return;
      }
      const safe = safeArea(width, height, this.k);
      this.content.setPosition(safe.x, safe.y);
      this.drawRoom(width, safe.x, safe.y);
    });
    this.redraw();
    fadeIn(this);
  }

  update(_time: number, delta: number): void {
    if (this.relayoutPending && this.restartIfIdle()) return;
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
        this.k,
      );
    } else if (this.customers.isOpen) {
      this.updateOpenButton();
    }
  }

  /**
   * Restarts the scene at the window's new UI scale, keeping the selection
   * and status, unless the shop day is on (customers still in) or its report
   * is up. Returns true if it restarted.
   */
  private restartIfIdle(): boolean {
    if (this.customers.isOpen || this.reportPanel) return false;
    const kept: KeptState = {
      selection: this.selection,
      scrollRow: this.scrollRow,
      status: this.status,
    };
    this.scene.restart(kept);
    return true;
  }

  // --- Building the screen ---------------------------------------------------

  /** A design length (960x540 pixels) at this scene's UI scale. */
  private p(length: number): number {
    return px(length, this.k);
  }

  /** The text size for this UI scale. */
  private get fontPx(): number {
    return fontSize(PIXEL_FONT_SIZE, this.k);
  }

  /** How tall a line of text is, in game pixels. */
  private get textHeight(): number {
    return (TEXT_HEIGHT * this.fontPx) / PIXEL_FONT_SIZE;
  }

  /** Space between stacked text lines (text grows in whole steps, so never less than a line). */
  private get lineHeight(): number {
    return Math.max(this.p(LINE_HEIGHT), this.textHeight + 4);
  }

  /** Text at already-scaled game pixels. */
  private text(
    x: number,
    y: number,
    value = '',
    tint: number = COLORS.text,
  ): Phaser.GameObjects.BitmapText {
    const t = this.add
      .bitmapText(x, y, PIXEL_FONT, value, this.fontPx)
      .setTint(tint);
    this.content.add(t);
    return t;
  }

  /** A button from design numbers (centre, size), scaled and added to the content. */
  private button(
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick: () => void,
  ): Button {
    const b = new Button(this, this.p(x), this.p(y), {
      label,
      width: this.p(width),
      height: this.p(height),
      fontSize: this.fontPx,
      onClick,
    });
    this.content.add(b);
    return b;
  }

  /** An item slot's size in game pixels: the rarity frame at a whole-number scale. */
  private get slotSize(): number {
    return ITEM_SLOT_SIZE * itemSlotScale(this.k);
  }

  /** Top of a shelf item's slot: it sits on the table. */
  private get shelfItemY(): number {
    return this.p(TABLE_Y) - this.slotSize;
  }

  /**
   * The backroom grid in game pixels. Slots grow in whole steps while the
   * rest grows with k, so if the grid would run into the panel the gaps
   * shrink (down to 2 px) and then the grid moves left.
   */
  private grid(): {
    x: number;
    y: number;
    gap: number;
    width: number;
    height: number;
  } {
    const size = this.slotSize;
    const right = this.p(PANEL_X - 8);
    let x = this.p(GRID_X);
    const room = Math.floor((right - x - COLUMNS * size) / (COLUMNS - 1));
    const gap = Math.max(2, Math.min(this.p(SLOT_GAP), room));
    const width = COLUMNS * size + (COLUMNS - 1) * gap;
    x = Math.max(0, Math.min(x, right - width));
    const height = ROWS * size + (ROWS - 1) * gap;
    return { x, y: this.p(GRID_Y), gap, width, height };
  }

  /** Top-left of visible backroom slot `i`, in game pixels. */
  private slotPosition(i: number): { x: number; y: number } {
    const { x, y, gap } = this.grid();
    const step = this.slotSize + gap;
    return {
      x: x + (i % COLUMNS) * step,
      y: y + Math.floor(i / COLUMNS) * step,
    };
  }

  /** A framed item icon (A5) with its top-left at (x, y), at a whole-number scale. */
  private itemSlot(x: number, y: number): ItemSlot {
    const slot = new ItemSlot(this, x, y).setScale(itemSlotScale(this.k));
    this.content.add(slot);
    return slot;
  }

  /** The x of shelf `slot`'s centre, in game pixels. */
  private shelfX(slot: number): number {
    const count = gameStore.get().displaySlots.length;
    return this.p(SHELF_CENTRE_X + (slot - (count - 1) / 2) * SHELF_SPACING);
  }

  /**
   * The shop room: the back wall and the floor. Like every background (see
   * layout.ts) it spans the whole screen width, and the wall reaches up to the
   * top edge, so a big window shows more shop instead of empty dark bands.
   * The door, shelves and customers stay where they are in the safe area.
   * `safeX`/`safeY` turn screen edges into this container's coordinates.
   */
  private drawRoom(screenWidth: number, safeX: number, safeY: number): void {
    const left = -safeX;
    const floorTop = this.p(FLOOR.y + WALL_HEIGHT);
    const floorBottom = this.p(FLOOR.y + FLOOR.height);
    this.room
      .clear()
      .fillStyle(WALL_COLOR)
      .fillRect(left, -safeY, screenWidth, floorTop + safeY)
      .fillStyle(FLOOR_COLOR)
      .fillRect(left, floorTop, screenWidth, floorBottom - floorTop)
      .fillStyle(0x1a1412)
      .fillRect(
        this.p(DOOR.x),
        this.p(DOOR.y),
        this.p(DOOR.width),
        this.p(DOOR.height),
      );
  }

  private createFloor(): void {
    // Drawn by drawRoom() on every layout, because it fills the whole screen.
    this.room = this.add.graphics();
    this.content.add(this.room);
    // A2's pipeline test: a sheet exported from Aseprite, animated by its tag.
    this.content.add(
      addAsepriteSprite(
        this,
        this.p(COIN.x),
        this.p(COIN.y),
        'fx-coin-spin',
        'spin',
      ),
    );
    this.shelves = this.add.graphics();
    this.content.add(this.shelves);
    this.title = this.text(0, this.p(16), '', COLORS.gold);
    // Between the tables and the customers' heads.
    this.floorSign = this.text(0, this.p(TABLE_Y + TABLE_HEIGHT + 8));

    gameStore.get().displaySlots.forEach((_, slot) => {
      const x = this.shelfX(slot);
      // The price tag, centred on the table.
      this.shelfPrices.push(
        this.text(
          x,
          this.p(TABLE_Y) +
            Math.floor((this.p(TABLE_HEIGHT) - this.textHeight) / 2),
        ),
      );
      this.shelfIcons.push(
        this.itemSlot(x - Math.floor(this.slotSize / 2), this.shelfItemY),
      );
      // A drop zone: a backroom item dragged here lands on this shelf.
      const zone = this.add
        .zone(
          x - this.p(TABLE_WIDTH / 2),
          this.shelfItemY - this.p(8),
          this.p(TABLE_WIDTH),
          this.p(TABLE_Y + TABLE_HEIGHT) - this.shelfItemY + this.p(8),
        )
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
    const grid = this.grid();
    this.text(grid.x, this.p(HEADER_Y), 'STORAGE', COLORS.textDim);
    this.sortButton = this.button(
      GRID_X + 208,
      GRID_Y - 18,
      184,
      SHORT_BUTTON_HEIGHT,
      '',
      () => this.toggleSort(),
    );
    this.range = this.text(0, this.p(HEADER_Y), '', COLORS.textDim);
    this.slots = this.add.graphics();
    this.content.add(this.slots);
    this.emptyText = this.text(0, 0, 'Empty. Go detecting!', COLORS.textDim);
    this.emptyText.setPosition(
      grid.x + Math.floor((grid.width - this.emptyText.width) / 2),
      grid.y + Math.floor((grid.height - this.textHeight) / 2),
    );
    this.statusText = this.text(
      grid.x,
      grid.y + grid.height + this.p(12),
      '',
      COLORS.gold,
    );

    for (let i = 0; i < COLUMNS * ROWS; i++) {
      const { x, y } = this.slotPosition(i);
      this.backroomIcons.push(this.itemSlot(x, y));
      const zone = this.add
        .zone(x, y, this.slotSize, this.slotSize)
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
    // 7 lines (E5 added the value line), packed a little tighter when needed
    // so the last one still ends above the To shelf / Dealer buttons.
    const lines = 7;
    const room =
      this.p(CONTROLS_Y - BUTTON_HEIGHT / 2) -
      this.p(HEADER_Y) -
      this.textHeight -
      2;
    const gap = Math.min(this.lineHeight, Math.floor(room / (lines - 1)));
    for (let i = 0; i < lines; i++) {
      this.infoLines.push(
        this.text(this.p(PANEL_X), this.p(HEADER_Y) + i * gap),
      );
    }
    const button = (
      x: number,
      width: number,
      label: string,
      onClick: () => void,
      y = CONTROLS_Y,
    ) => this.button(x, y, width, BUTTON_HEIGHT, label, onClick);

    // Backroom item: put it on a shelf, or sell it to the dealer right away.
    this.backroomButtons = [
      (this.toShelfButton = button(PANEL_X + 92, 184, 'To shelf', () =>
        this.toShelf(),
      )),
      (this.dealerButton = button(PANEL_X + 320, 256, '', () =>
        this.sellToDealer(),
      )),
    ];
    // Pay an expert to reveal a rare item's exact value (E5). It sits in the
    // row the Bargain / Fair / High buttons use for shelf items.
    this.appraiseButton = this.button(
      PANEL_X + 320,
      QUICK_Y,
      256,
      SHORT_BUTTON_HEIGHT,
      '',
      () => this.appraise(),
    );

    // Shelf item: -5 -1 [price] +1 +5, and back to the backroom.
    const small = (x: number, label: string, step: number) =>
      button(x, SMALL_BUTTON, label, () => this.nudgePrice(step));
    this.priceBox = this.add.graphics();
    this.content.add(this.priceBox);
    this.priceText = this.text(
      0,
      this.p(CONTROLS_Y) - Math.floor(this.textHeight / 2),
    );
    this.priceHelp = this.text(
      this.p(PANEL_X),
      this.p(QUICK_Y + 24),
      '0-9 type, Enter set, Esc cancel',
      COLORS.textDim,
    );
    // Clicking the price box starts typing. It overlaps "To shelf" and
    // "Dealer", so drawPanel() turns it off unless a shelf item is selected;
    // otherwise it swallowed clicks on those buttons.
    this.priceZone = this.add
      .zone(
        this.p(PRICE_BOX.x),
        this.p(CONTROLS_Y - BUTTON_HEIGHT / 2),
        this.p(PRICE_BOX.width),
        this.p(BUTTON_HEIGHT),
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
      small(PANEL_X + 24, '-5', -5),
      small(PANEL_X + 76, '-1', -1),
      small(PRICE_BOX.x + PRICE_BOX.width + 28, '+1', 1),
      small(PRICE_BOX.x + PRICE_BOX.width + 80, '+5', 5),
      button(PANEL_X + PANEL_WIDTH - 44, 88, 'Back', () => this.toBackroom()),
    ];
    // Bargain / Fair / High: one click sets a ready-made price.
    const quick = (index: number, kind: QuickPrice) => {
      const x = PANEL_X + QUICK_WIDTH / 2 + index * (QUICK_WIDTH + QUICK_GAP);
      return this.button(
        x,
        QUICK_Y,
        QUICK_WIDTH,
        SHORT_BUTTON_HEIGHT,
        QUICK_LABELS[kind],
        () => this.setQuickPrice(kind),
      );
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
      CONTROLS_Y + 64,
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
    // The haggle takes every key while it's open.
    if (this.hagglePanel) {
      claimKey(event);
      this.hagglePanel.handleKey(event);
      return;
    }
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

  private appraise(): void {
    const item = this.selectedBackroomItem();
    if (!item) return;
    const name = itemDefOf(item).name;
    const fee = expertFee(item);
    gameStore.update((state) => {
      const problem = expertAppraise(state, item.uid);
      if (problem === null) {
        this.status = `Expert appraised ${name}: -$${fee}`;
        playSfx('upgradeBought');
      } else if (problem === 'not-enough-money') {
        this.status = `Appraisal costs $${fee}`;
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
    const half = Math.floor(this.slotSize / 2);
    this.dragGhost
      .setItem(itemDefOf(this.dragging))
      .setPosition(
        Math.round(pointer.worldX - this.content.x) - half,
        Math.round(pointer.worldY - this.content.y) - half,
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

  /** E4: a customer wants to haggle. The day waits until the panel closes. */
  private openHaggle(haggle: Haggle, done: (final: Haggle) => void): void {
    this.draft = null;
    const name = CUSTOMER_TYPE_NAMES[haggle.customer].one;
    const item = itemDefOf(haggle.item).name;
    this.status = `A ${name} wants to haggle over the ${item}.`;
    this.redraw();
    const estimate = estimateText(
      estimateFor(gameStore.get(), haggle.item),
      haggle.item,
    );
    this.hagglePanel = new HagglePanel(
      this,
      this.content,
      haggle,
      estimate,
      (final) => {
        this.hagglePanel = null;
        if (final.status === 'sold') {
          this.status = `Haggled: sold the ${item} for $${final.price}!`;
        } else if (final.status === 'angry') {
          this.status = `The ${name} stormed out. They'll come less for a while.`;
        } else {
          this.status = 'No deal.';
        }
        const bestBefore = gameStore.get().stats.bestDeal;
        done(final); // settles the haggle in the save
        const best = gameStore.get().stats.bestDeal;
        if (best && best !== bestBefore) {
          this.status += ` New best deal: +$${best.price - best.asking}!`;
        }
        this.redraw();
      },
      this.k,
    );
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
        this.p(FLOOR.x) + (this.p(DOOR.x - FLOOR.x) - this.floorSign.width) / 2,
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
    this.title.x = Math.floor((this.p(MIN_WIDTH) - this.title.width) / 2);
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
      const slotSize = this.slotSize;
      const left = x - Math.floor(slotSize / 2);
      const tableLeft = x - this.p(TABLE_WIDTH / 2);
      const tableWidth = this.p(TABLE_WIDTH);
      const tableTop = this.p(TABLE_Y);
      const tableBottom = tableTop + this.p(TABLE_HEIGHT);
      if (this.selection.kind === 'shelf' && this.selection.slot === slot) {
        // A 2 px focus outline around the shelf and its table.
        const top = this.shelfItemY - this.p(8);
        g.fillStyle(COLORS.focus).fillRect(
          tableLeft - 2,
          top,
          tableWidth + 4,
          tableBottom + 2 - top,
        );
        g.fillStyle(WALL_COLOR).fillRect(
          tableLeft,
          top + 2,
          tableWidth,
          tableBottom - top - 2,
        );
      }
      g.fillStyle(TABLE_COLOR).fillRect(
        tableLeft,
        tableTop,
        tableWidth,
        tableBottom - tableTop,
      );
      drawSlot(g, left, this.shelfItemY, slotSize, shelf !== null);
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
    const grid = this.grid();
    this.range.x = grid.x + grid.width - this.range.width;
    this.emptyText.setVisible(count === 0);

    const g = this.slots.clear();
    const size = this.slotSize;
    for (let i = 0; i < COLUMNS * ROWS; i++) {
      const { x, y } = this.slotPosition(i);
      const index = first + i;
      const item = this.items[index];
      if (
        this.selection.kind === 'backroom' &&
        index === this.selection.index
      ) {
        g.fillStyle(COLORS.focus).fillRect(x - 2, y - 2, size + 4, size + 4);
      }
      drawSlot(g, x, y, size, item !== undefined);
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
      // The value: exact, or the appraisal range for hidden ones (E5).
      const estimate = estimateFor(state, item);
      lines.push([
        estimateText(estimate, item),
        estimate.kind === 'exact' ? COLORS.text : COLORS.textDim,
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
      notebookLines(item, notes).forEach((line) =>
        lines.push([line, COLORS.gold]),
      );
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
    const fee = backroomItem ? expertFee(backroomItem) : null;
    this.appraiseButton.setVisible(fee !== null);
    if (fee !== null) this.appraiseButton.setLabel(`Appraise: $${fee}`);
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
      const boxX = this.p(PRICE_BOX.x);
      const boxY = this.p(CONTROLS_Y - BUTTON_HEIGHT / 2);
      const boxWidth = this.p(PRICE_BOX.width);
      const boxHeight = this.p(BUTTON_HEIGHT);
      g.fillStyle(typing ? COLORS.focus : SLOT_BORDER).fillRect(
        boxX,
        boxY,
        boxWidth,
        boxHeight,
      );
      g.fillStyle(SLOT_BACK).fillRect(
        boxX + 1,
        boxY + 1,
        boxWidth - 2,
        boxHeight - 2,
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
        boxX + (boxWidth - this.priceText.width) / 2,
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
