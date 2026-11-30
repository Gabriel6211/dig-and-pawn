import Phaser from 'phaser';
import {
  dealerPrice,
  junkSale,
  sellAllJunk,
  sellToDealer,
} from '../systems/dealer';
import { gameStore } from '../systems/gameStore';
import { sortByRarity, totalValue } from '../systems/runSummary';
import type { ItemInstance } from '../types/items';
import { Button } from '../ui/Button';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { CARD_HEIGHT, createItemCard, itemDefOf } from '../ui/itemCard';
import { Menu } from '../ui/Menu';
import { PIXEL_FONT } from '../ui/pixelFont';
import { MIN_WIDTH, safeArea } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// The backroom grid, in safe-area pixels (same slot look as the bag).
const COLUMNS = 8;
const ROWS = 4;
const SLOT = 28;
const SLOT_GAP = 4;
const GRID_X = 24;
const GRID_Y = 70;
const GRID_WIDTH = COLUMNS * (SLOT + SLOT_GAP) - SLOT_GAP;
const GRID_HEIGHT = ROWS * (SLOT + SLOT_GAP) - SLOT_GAP;
/** The right column: selected item's card, the sell buttons, the last sale. */
const RIGHT_X = GRID_X + GRID_WIDTH + 16;
const RIGHT_WIDTH = 168;
const BUTTON_HEIGHT = 20;

const PANEL_BORDER = 0x3a4a52;
const SLOT_BACK = 0x111518;

/** Key events already acted on (Phaser can deliver one twice; see ui/Menu.ts). */
const handledEvents = new WeakSet<KeyboardEvent>();

/**
 * The hub (C8): the backroom, where run finds wait, and the dealer, who buys
 * any of them on the spot for a fixed cut (systems/dealer.ts). Shelves (E1)
 * and the shop day (E2) come later.
 *
 * Click a slot (or use the arrow keys) to select an item; Tab moves between
 * the buttons and Enter/Space presses one. Money is drawn by the HUD (UIScene).
 */
export class ShopScene extends Phaser.Scene {
  /** Index into the sorted backroom; -1 when it's empty. */
  private selected = 0;
  /** The first grid row shown, when the backroom has more than ROWS rows. */
  private scrollRow = 0;
  /** The last sale, shown under the buttons. */
  private status = '';
  /** The backroom, rarest first: what the grid shows. */
  private items: ItemInstance[] = [];

  private content!: Phaser.GameObjects.Container;
  private slots!: Phaser.GameObjects.Graphics;
  private card: Phaser.GameObjects.Container | null = null;
  private subtitle!: Phaser.GameObjects.BitmapText;
  private range!: Phaser.GameObjects.BitmapText;
  private emptyText!: Phaser.GameObjects.BitmapText;
  private noSelection!: Phaser.GameObjects.BitmapText;
  private statusText!: Phaser.GameObjects.BitmapText;
  private sellButton!: Button;
  private junkButton!: Button;

  constructor() {
    super(SceneKey.Shop);
  }

  /** Phaser reuses this object every time the shop opens, so reset here. */
  init(): void {
    this.selected = 0;
    this.scrollRow = 0;
    this.status = '';
    this.card = null;
  }

  create(): void {
    // The HUD overlay starts the first time we reach the shop and then stays
    // running on top of every scene that follows.
    if (!this.scene.isActive(SceneKey.UI)) this.scene.launch(SceneKey.UI);

    this.cameras.main.setBackgroundColor(0x2a2320);
    // Everything sits in a container on the safe area, so children use
    // simple 0..480 x 0..270 coordinates.
    this.content = this.add.container();
    const text = (
      x: number,
      y: number,
      value = '',
      tint: number = COLORS.text,
    ) => {
      const t = this.add.bitmapText(x, y, PIXEL_FONT, value).setTint(tint);
      this.content.add(t);
      return t;
    };

    const title = text(0, 18, 'PAWN SHOP', COLORS.gold).setFontSize(16);
    title.x = Math.floor((MIN_WIDTH - title.width) / 2);
    this.subtitle = text(0, 40, '', COLORS.textDim);

    text(GRID_X, GRID_Y - 12, 'BACKROOM', COLORS.textDim);
    this.range = text(0, GRID_Y - 12, '', COLORS.textDim);
    this.slots = this.add.graphics();
    this.content.add(this.slots);
    this.emptyText = text(0, 0, 'Empty. Go detecting!', COLORS.textDim);
    this.emptyText.setPosition(
      GRID_X + Math.floor((GRID_WIDTH - this.emptyText.width) / 2),
      GRID_Y + Math.floor(GRID_HEIGHT / 2) - 4,
    );
    text(
      GRID_X,
      GRID_Y + GRID_HEIGHT + 6,
      'Click/arrows: pick   Tab: buttons   Enter: press',
      COLORS.textDim,
    );
    this.noSelection = text(
      RIGHT_X + 6,
      GRID_Y + 6,
      'No item selected',
      COLORS.textDim,
    );

    this.createSlotZones();

    const buttonX = RIGHT_X + RIGHT_WIDTH / 2;
    const buttonTop = GRID_Y + CARD_HEIGHT + 8 + BUTTON_HEIGHT / 2;
    this.sellButton = new Button(this, buttonX, buttonTop, {
      label: '',
      width: RIGHT_WIDTH,
      height: BUTTON_HEIGHT,
      onClick: () => this.sellSelected(),
    });
    this.junkButton = new Button(this, buttonX, buttonTop + 26, {
      label: '',
      width: RIGHT_WIDTH,
      height: BUTTON_HEIGHT,
      onClick: () => this.sellJunk(),
    });
    this.statusText = text(RIGHT_X, buttonTop + 46, '', COLORS.gold);
    const go = new Button(this, MIN_WIDTH / 2, 240, {
      label: 'Go detecting',
      onClick: () => fadeTo(this, SceneKey.LocationSelect),
    });
    this.content.add([this.sellButton, this.junkButton, go]);
    // Arrow keys move around the grid, so the menu only takes Tab.
    new Menu(this, [this.sellButton, this.junkButton, go], {
      arrowKeys: false,
    });

    this.createControls();

    // Redraw on every change: sales here, but also the F9 debug panel's
    // reset and import.
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    onLayout(this, (width, height) => {
      const safe = safeArea(width, height);
      this.content.setPosition(safe.x, safe.y);
    });
    this.redraw();
    fadeIn(this);
  }

  /** One invisible hit box per visible slot: a click selects that item. */
  private createSlotZones(): void {
    for (let i = 0; i < COLUMNS * ROWS; i++) {
      const { x, y } = slotPosition(i);
      const zone = this.add
        .zone(x, y, SLOT, SLOT)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        const index = this.scrollRow * COLUMNS + i;
        if (index < this.items.length) this.select(index);
      });
      this.content.add(zone);
    }
  }

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.addCapture([
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
      ]);
      const onKey = (event: KeyboardEvent) => this.handleKey(event);
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }
    // The mouse wheel scrolls the grid without changing the selection.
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
    if (this.items.length === 0) return;
    const last = this.items.length - 1;
    switch (event.key) {
      case 'ArrowLeft':
        this.select(Math.max(0, this.selected - 1));
        break;
      case 'ArrowRight':
        this.select(Math.min(last, this.selected + 1));
        break;
      case 'ArrowUp':
        if (this.selected - COLUMNS >= 0) this.select(this.selected - COLUMNS);
        break;
      case 'ArrowDown':
        this.select(Math.min(last, this.selected + COLUMNS));
        break;
    }
  }

  private select(index: number): void {
    this.selected = index;
    // Keep the selected row in view.
    const row = Math.floor(index / COLUMNS);
    if (row < this.scrollRow) this.scrollTo(row);
    else if (row >= this.scrollRow + ROWS) this.scrollTo(row - ROWS + 1);
    this.redraw();
  }

  private scrollTo(row: number): void {
    const maxRow = Math.max(0, Math.ceil(this.items.length / COLUMNS) - ROWS);
    this.scrollRow = Phaser.Math.Clamp(row, 0, maxRow);
  }

  private sellSelected(): void {
    const item = this.items[this.selected];
    if (!item) return;
    const name = itemDefOf(item).name;
    gameStore.update((state) => {
      const price = sellToDealer(state, item.uid);
      if (price !== null) this.status = `Sold ${name}: +$${price}`;
    });
  }

  private sellJunk(): void {
    gameStore.update((state) => {
      const { count, earned } = sellAllJunk(state);
      if (count > 0) this.status = `Sold ${count} junk: +$${earned}`;
    });
  }

  /** Redraws everything that depends on the backroom and the selection. */
  private redraw(): void {
    const { day, backroom } = gameStore.get();
    this.items = sortByRarity(backroom);
    const count = this.items.length;
    // After a sale the next item moves into the sold one's slot.
    this.selected =
      count === 0 ? -1 : Phaser.Math.Clamp(this.selected, 0, count - 1);
    this.scrollTo(this.scrollRow);

    this.subtitle.setText(
      `Day ${day}   Backroom: ${count} ${count === 1 ? 'item' : 'items'}, ~$${totalValue(backroom)}`,
    );
    this.subtitle.x = Math.floor((MIN_WIDTH - this.subtitle.width) / 2);

    const first = this.scrollRow * COLUMNS;
    const shownEnd = Math.min(count, first + COLUMNS * ROWS);
    this.range.setText(
      count > COLUMNS * ROWS ? `${first + 1}-${shownEnd} of ${count}` : '',
    );
    this.range.x = GRID_X + GRID_WIDTH - this.range.width;
    this.emptyText.setVisible(count === 0);

    this.drawSlots(first);

    this.card?.destroy();
    this.card = null;
    const item = this.items[this.selected];
    if (item) {
      this.card = createItemCard(this, item).setPosition(RIGHT_X, GRID_Y);
      this.content.add(this.card);
    }
    this.noSelection.setVisible(!item);

    this.sellButton.setLabel(
      item ? `Sell to dealer: $${dealerPrice(item)}` : 'Select an item',
    );
    const junk = junkSale(backroom);
    this.junkButton.setLabel(
      junk.count > 0
        ? `Sell all junk (${junk.count}): $${junk.earned}`
        : 'No junk to sell',
    );
    this.statusText.setText(this.status);
  }

  /** The visible slots, rarity borders and the selection outline. */
  private drawSlots(first: number): void {
    const g = this.slots.clear();
    for (let i = 0; i < COLUMNS * ROWS; i++) {
      const { x, y } = slotPosition(i);
      const index = first + i;
      const item = this.items[index];
      if (index === this.selected) {
        g.fillStyle(COLORS.focus).fillRect(x - 2, y - 2, SLOT + 4, SLOT + 4);
      }
      const border = item
        ? RARITY_COLORS[itemDefOf(item).rarity]
        : PANEL_BORDER;
      g.fillStyle(border).fillRect(x, y, SLOT, SLOT);
      g.fillStyle(SLOT_BACK).fillRect(x + 2, y + 2, SLOT - 4, SLOT - 4);
      if (item) {
        // Placeholder icon until the art phase (A5): a rarity-coloured gem.
        g.fillStyle(border).fillRect(x + 9, y + 9, SLOT - 18, SLOT - 18);
      }
    }
  }
}

/** Top-left of visible slot `i`, in safe-area pixels. */
function slotPosition(i: number): { x: number; y: number } {
  return {
    x: GRID_X + (i % COLUMNS) * (SLOT + SLOT_GAP),
    y: GRID_Y + Math.floor(i / COLUMNS) * (SLOT + SLOT_GAP),
  };
}
