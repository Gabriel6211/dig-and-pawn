import Phaser from 'phaser';
import { replaceItem, type Bag } from '../systems/bag';
import { formatTime } from '../systems/run';
import { estimateFor, estimateGuess } from '../systems/appraisal';
import { gameStore } from '../systems/gameStore';
import { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { ITEM_SLOT_SIZE, ItemSlot, itemSlotScale } from '../ui/itemArt';
import { cardSize, createItemCard, itemDefOf } from '../ui/itemCard';
import { PIXEL_FONT } from '../ui/pixelFont';
import { fontSize, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type BagData } from './sceneKeys';

/**
 * Layout in 960x540 design pixels. The overlay multiplies them by its UI
 * scale (see uiScale in layout.ts) when it opens, to fill bigger windows.
 */
const PAD = 24;
const COLUMNS = 4;
// Slots are the item frame art at a whole-number scale (itemSlotScale):
// 2x = 56 px in the design.
const SLOT_GAP = 8;
const PANEL_HEIGHT = 400;
/** Top of the grid and the cards, below the title. */
const CONTENT_TOP = 60;
const BUTTON_HEIGHT = 32;
/** One line of text plus spacing, for a label above a card. */
const TEXT_ROW = 20;
/**
 * In the full-bag choice, presses this soon after it opens are ignored, so
 * mashing Space at the end of a dig can't drop an item by accident.
 */
const CHOICE_GRACE_MS = 300;
const WARNING_MS = 10_000;

/** The design sizes above, scaled by UI scale `k` to whole pixels. */
function scaledSizes(k: number) {
  const pad = px(PAD, k);
  const slot = ITEM_SLOT_SIZE * itemSlotScale(k);
  const slotGap = px(SLOT_GAP, k);
  const gridWidth = COLUMNS * (slot + slotGap) - slotGap;
  const card = cardSize(k);
  return {
    pad,
    slot,
    slotGap,
    gridWidth,
    panelWidth: pad + gridWidth + pad + card.width + pad,
    panelHeight: px(PANEL_HEIGHT, k),
    contentTop: px(CONTENT_TOP, k),
    buttonHeight: px(BUTTON_HEIGHT, k),
    textRow: px(TEXT_ROW, k),
    cardHeight: card.height,
  };
}

/** Key events already acted on (see handleKey). */
const handledEvents = new WeakSet<KeyboardEvent>();

const PANEL = 0x1d2328;
const PANEL_BORDER = 0x3a4a52;
const SLOT_BACK = 0x111518;

/**
 * The bag overlay (C6), launched by RunScene on top of itself. Two uses:
 *
 * - **View** (Tab or I during a run): a grid of slots with rarity-coloured
 *   borders; the card on the right is the tooltip for the hovered/selected slot.
 * - **Full** (a dig found an item but the bag has no room): the new item's card
 *   is shown and you pick a bag item to drop for it, or discard the new one.
 *
 * Walking stops while it's open; the run clock keeps ticking. The rules
 * (what fits, what replaces what) live in systems/bag.ts.
 */
export class BagScene extends Phaser.Scene {
  private bagData!: BagData;
  /** Selected slot; in the full choice, `bag.size` means "Discard new". */
  private selected = 0;
  /** performance.now() when it opened; older key presses and clicks are ignored. */
  private openedAt = 0;
  private closed = false;

  private gridX = 0;
  private gridY = 0;
  private slots!: Phaser.GameObjects.Graphics;
  /** One framed icon per bag slot, drawn over `slots`. */
  private itemSlots: ItemSlot[] = [];
  private tooltip: Phaser.GameObjects.Container | null = null;
  private tooltipX = 0;
  private tooltipY = 0;
  private emptyText!: Phaser.GameObjects.BitmapText;
  private timeText!: Phaser.GameObjects.BitmapText;
  private discard: Button | null = null;
  /**
   * UI scale the bag opened with, and its sizes. A resize only re-centres
   * the panel; the next opening picks up the new scale (restarting would
   * lose the full-bag choice).
   */
  private k = 1;
  private size = scaledSizes(1);

  constructor() {
    super(SceneKey.Bag);
  }

  /** Phaser reuses this object every time the bag opens, so reset here. */
  init(data: BagData): void {
    this.bagData = data;
    this.openedAt = performance.now();
    this.closed = false;
    this.tooltip = null;
    this.discard = null;
    this.selected = data.newItem ? this.cheapestSlot() : 0;
  }

  private get bag(): Bag {
    return this.bagData.bag;
  }

  private get choosing(): boolean {
    return this.bagData.newItem !== undefined;
  }

  create(): void {
    const k = uiScale(this.scale.width, this.scale.height);
    this.k = k;
    const size = scaledSizes(k);
    this.size = size;
    const { pad, slot, slotGap, gridWidth, panelHeight } = size;
    const dim = this.add.rectangle(0, 0, 1, 1, 0x000000, 0.55).setOrigin(0);
    const panel = this.add
      .rectangle(0, 0, size.panelWidth, panelHeight, PANEL)
      .setOrigin(0)
      .setStrokeStyle(1, PANEL_BORDER);
    const text = (value = '', tint: number = COLORS.text) =>
      this.add
        .bitmapText(0, 0, PIXEL_FONT, value, fontSize(8, k))
        .setTint(tint);

    const title = this.choosing
      ? text('BAG FULL! Drop one item or the new one', COLORS.gold)
      : text(`BAG ${this.bag.items.length}/${this.bag.size}`);
    this.timeText = text().setOrigin(1, 0);
    if (this.choosing) this.timeText.setVisible(false);
    this.slots = this.add.graphics();
    this.itemSlots = Array.from({ length: this.bag.size }, () =>
      new ItemSlot(this, 0, 0).setScale(itemSlotScale(k)),
    );
    this.emptyText = text('Empty slot', COLORS.textDim);
    const tooltipLabel = text(
      this.choosing ? 'DROP THIS?' : '',
      COLORS.textDim,
    );
    const help = text(
      this.choosing
        ? 'Click/Space: drop it, keep new   Esc: discard new'
        : 'Arrows/mouse: look   Tab/I/Esc: close',
      COLORS.textDim,
    ).setOrigin(0.5, 1);
    // Text grows in whole steps (fontSize), not by exactly k, so at some
    // scales the help line is wider than the design panel: widen to fit.
    const panelWidth = Math.max(
      size.panelWidth,
      Math.ceil(help.width) + 2 * pad,
    );
    panel.setSize(panelWidth, panelHeight);

    // The new item, shown above the tooltip during the full-bag choice.
    let newLabel: Phaser.GameObjects.BitmapText | null = null;
    let newCard: Phaser.GameObjects.Container | null = null;
    if (this.bagData.newItem) {
      newLabel = text('NEW FIND', COLORS.gold);
      newCard = createItemCard(this, this.bagData.newItem, k);
      this.discard = new Button(this, 0, 0, {
        label: 'Discard new',
        width: gridWidth,
        height: size.buttonHeight,
        fontSize: fontSize(8, k),
        onClick: () => this.choose(this.bag.size),
      });
      this.discard.on('hover', () => this.select(this.bag.size));
    }

    // One invisible hit box per slot for the mouse: hover selects (and shows
    // the tooltip), click picks it in the full-bag choice.
    const zones = Array.from({ length: this.bag.size }, (_, i) => {
      const zone = this.add
        .zone(0, 0, slot, slot)
        .setOrigin(0)
        .setInteractive({ useHandCursor: this.choosing });
      zone.on('pointerover', () => this.select(i));
      zone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (this.isFresh(pointer.event?.timeStamp)) this.choose(i);
      });
      return zone;
    });

    onLayout(this, (width, height) => {
      dim.setSize(width, height);
      const safe = safeArea(width, height, k);
      const x = safe.x + Math.floor((safe.width - panelWidth) / 2);
      const y = safe.y + Math.floor((safe.height - panelHeight) / 2);
      panel.setPosition(x, y);
      title.setPosition(x + pad, y + pad);
      this.timeText.setPosition(x + panelWidth - pad, y + pad);

      this.gridX = x + pad;
      this.gridY = y + size.contentTop;
      zones.forEach((zone, i) => {
        const slot = this.slotPosition(i);
        zone.setPosition(slot.x, slot.y);
      });
      const rows = Math.ceil(this.bag.size / COLUMNS);
      this.discard?.setPosition(
        this.gridX + Math.floor(gridWidth / 2),
        this.gridY +
          rows * (slot + slotGap) +
          px(8, k) +
          Math.floor(size.buttonHeight / 2),
      );

      const right = this.gridX + gridWidth + pad;
      const { textRow } = size;
      let top = this.gridY;
      if (newLabel && newCard) {
        newLabel.setPosition(right, top);
        newCard.setPosition(right, top + textRow);
        top += textRow + size.cardHeight + px(16, k);
      }
      tooltipLabel.setPosition(right, top);
      this.tooltipX = right;
      this.tooltipY = this.choosing ? top + textRow : top;
      this.emptyText.setPosition(right + px(12, k), this.tooltipY + px(12, k));
      help.setPosition(
        x + Math.floor(panelWidth / 2),
        y + panelHeight - px(12, k),
      );
      this.redraw();
    });

    this.createControls();
  }

  update(): void {
    const remaining = this.bagData.remainingMs();
    this.timeText
      .setText(`Time ${formatTime(remaining)}`)
      .setTint(remaining <= WARNING_MS ? COLORS.danger : COLORS.text);
  }

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('BagScene needs a keyboard');
    const onKey = (event: KeyboardEvent) => this.handleKey(event);
    keyboard.on('keydown', onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      keyboard.off('keydown', onKey),
    );
  }

  /**
   * True for an input that happened after the bag opened (plus a short grace
   * in the full-bag choice). The key that opened it is never taken as a
   * press here, e.g. the I that opened the bag doesn't close it again.
   */
  private isFresh(at: number = performance.now()): boolean {
    const grace = this.choosing ? CHOICE_GRACE_MS : 0;
    return !this.closed && at >= this.openedAt + grace;
  }

  private handleKey(event: KeyboardEvent): void {
    // Phaser can hand over the same key event twice when keys arrive within
    // one frame (see ui/Menu.ts). Without this, a quick Right + Space moved
    // two slots and dropped the wrong item.
    if (handledEvents.has(event)) return;
    handledEvents.add(event);
    if (event.repeat || !this.isFresh(event.timeStamp)) return;
    const last = this.bag.size - 1;
    switch (event.key) {
      case 'ArrowLeft':
        this.select(Math.max(0, this.selected - 1));
        break;
      case 'ArrowRight':
        this.select(Math.min(this.maxIndex(), this.selected + 1));
        break;
      case 'ArrowUp':
        if (this.selected > last) this.select(last);
        else if (this.selected - COLUMNS >= 0)
          this.select(this.selected - COLUMNS);
        break;
      case 'ArrowDown':
        if (this.selected + COLUMNS <= last)
          this.select(this.selected + COLUMNS);
        else if (this.choosing) this.select(this.bag.size);
        break;
      case 'Enter':
      case ' ':
        this.choose(this.selected);
        break;
      case 'Escape':
        if (this.choosing) this.choose(this.bag.size);
        else this.close(this.bag);
        break;
      case 'Tab':
      case 'i':
      case 'I':
        // The full-bag choice must be answered; Esc discards the new item.
        if (!this.choosing) this.close(this.bag);
        break;
    }
  }

  /** The last selectable index: in the full choice, the Discard button. */
  private maxIndex(): number {
    return this.choosing ? this.bag.size : this.bag.size - 1;
  }

  private select(index: number): void {
    if (this.closed || index === this.selected) return;
    this.selected = index;
    this.redraw();
  }

  /**
   * Full-bag choice: `index` is the bag item to drop for the new one, or
   * `bag.size` to discard the new item. In the plain view it does nothing.
   */
  private choose(index: number): void {
    const { newItem } = this.bagData;
    if (!newItem || this.closed) return;
    if (index >= this.bag.size) {
      this.close(this.bag);
      return;
    }
    const drop = this.bag.items[index];
    const bag = drop ? replaceItem(this.bag, drop.uid, newItem) : null;
    if (bag) this.close(bag);
  }

  /**
   * The bag item that looks cheapest: selected first in the full-bag choice.
   * Uses what the player can see (the middle of a range, E5), so the choice
   * doesn't give a hidden value away. A "Value ???" item is never picked
   * first, unless every item is one (then the first slot).
   */
  private cheapestSlot(): number {
    let best = 0;
    let bestValue = Infinity;
    const state = gameStore.get();
    this.bag.items.forEach((item, i) => {
      const value = estimateGuess(estimateFor(state, item)) ?? Infinity;
      if (value < bestValue) {
        best = i;
        bestValue = value;
      }
    });
    return best;
  }

  private slotPosition(index: number): { x: number; y: number } {
    const step = this.size.slot + this.size.slotGap;
    return {
      x: this.gridX + (index % COLUMNS) * step,
      y: this.gridY + Math.floor(index / COLUMNS) * step,
    };
  }

  /** Draws every slot, the selection outline and the tooltip card. */
  private redraw(): void {
    const g = this.slots.clear();
    const { slot } = this.size;
    for (let i = 0; i < this.bag.size; i++) {
      const { x, y } = this.slotPosition(i);
      const item = this.bag.items[i];
      if (i === this.selected) {
        g.fillStyle(COLORS.focus).fillRect(x - 2, y - 2, slot + 4, slot + 4);
        g.fillStyle(PANEL).fillRect(x - 1, y - 1, slot + 2, slot + 2);
      }
      // Empty slots get a dim border; a filled one gets its rarity frame
      // and icon from the ItemSlot on top.
      if (!item) g.fillStyle(PANEL_BORDER).fillRect(x, y, slot, slot);
      g.fillStyle(SLOT_BACK).fillRect(x + 2, y + 2, slot - 4, slot - 4);
      this.itemSlots[i]
        .setPosition(x, y)
        .setItem(item ? itemDefOf(item) : null);
    }
    this.discard?.setFocused(this.selected === this.bag.size);

    this.tooltip?.destroy();
    this.tooltip = null;
    const item = this.bag.items[this.selected];
    if (item) {
      this.tooltip = createItemCard(this, item, this.k).setPosition(
        this.tooltipX,
        this.tooltipY,
      );
    }
    // In the full choice the tooltip area is blank while Discard is selected.
    this.emptyText.setVisible(!item && !this.choosing);
  }

  /** Hands the (maybe changed) bag back to the run and removes the overlay. */
  private close(bag: Bag): void {
    if (this.closed) return;
    this.closed = true;
    this.scene.stop();
    this.bagData.onDone(bag);
  }
}
