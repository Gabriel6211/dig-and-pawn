import Phaser from 'phaser';
import { t } from '../i18n';
import { drawPocket, drawSatchel, SATCHEL_HANDLE } from '../art/satchel';
import { replaceItem, type Bag } from '../systems/bag';
import { formatTime } from '../systems/run';
import { estimateFor, estimateGuess } from '../systems/appraisal';
import { gameStore } from '../systems/gameStore';
import { makeClickable } from '../ui/clickable';
import type { ItemInstance } from '../types/items';
import { TapPeek } from '../ui/tapPeek';
import type { Button } from '../ui/Button';
import { COLORS } from '../ui/colors';
import { ITEM_SLOT_SIZE, ItemSlot, itemSlotScale } from '../ui/itemArt';
import { cardSize, createItemCard, itemDefOf } from '../ui/itemCard';
import { createHeading, createMenuButton } from '../ui/menuStyle';
import { blockFontFor, bodyFontFor } from '../ui/pixelFont';
import { sceneBand } from '../ui/hud';
import { COMPACT_HEIGHT, COMPACT_WIDTH, px, sceneFit } from './layout';
import { onLayout } from './resize';
import { SceneKey, type BagData } from './sceneKeys';

/**
 * Layout in 960x540 design pixels. The overlay multiplies them by its UI
 * scale (see uiScale in layout.ts) when it opens, to fill bigger windows.
 */
const PAD = 24;
// Slots are the item frame art at a whole-number scale (itemSlotScale):
// 2x = 56 px in the design.
const SLOT_GAP = 8;
/** Height of the satchel's flap, where the title is. */
const FLAP = 64;
/** Top of the pockets and the cards, below the flap and its clasp. */
const CONTENT_TOP = 96;
const BUTTON_HEIGHT = 44;
/** One line of text plus spacing, for a label above a card. */
const TEXT_ROW = 20;
/**
 * In the full-bag choice, presses this soon after it opens are ignored, so
 * mashing Space at the end of a dig can't drop an item by accident.
 */
const CHOICE_GRACE_MS = 300;
const WARNING_MS = 10_000;

/**
 * The phone layout (M4): the satchel fills the 480x224 phone box. In
 * phone design pixels.
 */
const PHONE = {
  pad: 10,
  flap: 34,
  contentTop: 42,
  buttonHeight: 28,
  /** Biggest pocket, so a small bag doesn't fill the screen. */
  maxSlot: 44,
  /** The item card beside the pockets, at this share of its size. */
  card: 0.8,
  /** The satchel's handle and seams, at this share of the scale. */
  satchel: 0.6,
};

/** The design sizes above, scaled by UI scale `k` to whole pixels. */
function scaledSizes(
  k: number,
  bagSize: number,
  choosing: boolean,
  /** On a phone: the room under the top band, in game pixels (else null). */
  phoneRoom: number | null = null,
) {
  if (phoneRoom !== null) return phoneSizes(k, bagSize, choosing, phoneRoom);
  const pad = px(PAD, k);
  // A small bag has big pockets, so it doesn't look empty.
  const columns = bagSize <= 6 ? 3 : 4;
  const slotScale = itemSlotScale(k) + (bagSize <= 8 ? 1 : 0);
  const slot = ITEM_SLOT_SIZE * slotScale;
  const slotGap = px(SLOT_GAP, k);
  const gridWidth = columns * (slot + slotGap) - slotGap;
  const card = cardSize(k);
  const textRow = px(TEXT_ROW, k);
  const gridHeight = Math.ceil(bagSize / columns) * (slot + slotGap) - slotGap;
  const buttonHeight = px(BUTTON_HEIGHT, k);
  const buttonTop = gridHeight + px(16, k);
  const cards = choosing
    ? 2 * (textRow + card.height) + px(16, k)
    : card.height;
  // Both views have a button under the grid: Discard new, or Close (M3).
  const left = buttonTop + buttonHeight;
  const contentHeight = Math.max(left, cards);
  return {
    columns,
    slotScale,
    contentHeight,
    buttonTop,
    pad,
    slot,
    slotGap,
    gridWidth,
    panelWidth: pad + gridWidth + pad + card.width + pad,
    panelHeight: px(CONTENT_TOP, k) + contentHeight + px(PAD + 16, k),
    contentTop: px(CONTENT_TOP, k),
    buttonHeight,
    textRow,
    cardHeight: card.height,
    flap: px(FLAP, k),
    satchelK: k,
    cardK: k,
    titleCap: 14,
    /** The new find gets a pocket of its own (phone layout only). */
    pockets: bagSize,
  };
}

/**
 * The phone bag (M4): two stacked cards don't fit 224 px, so the new find
 * of the full-bag choice is a pocket at the end of the grid instead, and the
 * one card beside the grid shows whichever pocket is selected.
 */
function phoneSizes(
  k: number,
  bagSize: number,
  choosing: boolean,
  room: number,
) {
  const p = (n: number) => px(n, k);
  const pad = p(PHONE.pad);
  const pockets = bagSize + (choosing ? 1 : 0);
  const columns = pockets <= 6 ? 3 : pockets <= 8 ? 4 : 5;
  const rows = Math.ceil(pockets / columns);
  const satchelK = k * PHONE.satchel;
  const panelWidth = p(COMPACT_WIDTH);
  // Under the top band: the money and pause stay visible above it.
  const panelHeight = Math.min(p(COMPACT_HEIGHT), room);
  const contentTop = p(PHONE.contentTop);
  const buttonHeight = p(PHONE.buttonHeight);
  const slotGap = p(SLOT_GAP / 2);
  const cardK = k * PHONE.card;
  const card = cardSize(cardK);
  // The pockets get what's left beside the card, and above the button.
  const gridRoomX = panelWidth - 3 * pad - card.width;
  const gridRoomY = panelHeight - contentTop - pad - buttonHeight - slotGap * 2;
  const fits = Math.min(
    Math.floor((gridRoomX + slotGap) / columns) - slotGap,
    Math.floor((gridRoomY + slotGap) / rows) - slotGap,
    p(PHONE.maxSlot),
  );
  // Item art only scales by whole numbers (docs/ART.md).
  const slotScale = Math.max(1, Math.floor(fits / ITEM_SLOT_SIZE));
  const slot = ITEM_SLOT_SIZE * slotScale;
  const gridWidth = columns * (slot + slotGap) - slotGap;
  const gridHeight = rows * (slot + slotGap) - slotGap;
  const buttonTop = gridHeight + 2 * slotGap;
  return {
    columns,
    slotScale,
    contentHeight: panelHeight - contentTop - pad,
    buttonTop,
    pad,
    slot,
    slotGap,
    gridWidth,
    panelWidth,
    panelHeight,
    contentTop,
    buttonHeight,
    textRow: p(TEXT_ROW * 0.8),
    cardHeight: card.height,
    flap: p(PHONE.flap),
    satchelK,
    cardK,
    titleCap: 10,
    pockets,
  };
}

/** Key events already acted on (see handleKey). */
const handledEvents = new WeakSet<KeyboardEvent>();

/**
 * The bag overlay (C6), an open satchel since A15, launched by RunScene on top of itself. Two uses:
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
  /** One framed icon per bag slot, drawn over its well. */
  private pockets!: Phaser.GameObjects.Graphics;
  private itemSlots: ItemSlot[] = [];
  private tooltip: Phaser.GameObjects.Container | null = null;
  private tooltipX = 0;
  private tooltipY = 0;
  private emptyText!: Phaser.GameObjects.BitmapText;
  private timeText!: Phaser.GameObjects.BitmapText;
  /** Under the grid: Discard new in the full-bag choice, Close in the view. */
  private footer: Button | null = null;
  /** Touch: the first tap on a slot selects it, the second drops it (M3). */
  private peek!: TapPeek<number>;
  /**
   * UI scale the bag opened with, and its sizes. A resize only re-centres
   * the panel; the next opening picks up the new scale (restarting would
   * lose the full-bag choice).
   */
  private k = 1;
  private size = scaledSizes(1, 6, false);
  /** The phone layout (M4, see phoneSizes). */
  private compact = false;
  private tooltipLabel!: Phaser.GameObjects.BitmapText;

  constructor() {
    super(SceneKey.Bag);
  }

  /** Phaser reuses this object every time the bag opens, so reset here. */
  init(data: BagData): void {
    this.bagData = data;
    this.openedAt = performance.now();
    this.closed = false;
    this.tooltip = null;
    this.footer = null;
    this.selected = data.newItem ? this.cheapestSlot() : 0;
  }

  private get bag(): Bag {
    return this.bagData.bag;
  }

  private get choosing(): boolean {
    return this.bagData.newItem !== undefined;
  }

  create(): void {
    const fit = sceneFit(this);
    const k = fit.k;
    this.k = k;
    this.compact = fit.compact;
    const band = sceneBand(this);
    const size = scaledSizes(
      k,
      this.bag.size,
      this.choosing,
      fit.compact ? this.scale.height - band.height - band.margin : null,
    );
    this.size = size;
    const { pad, slot, gridWidth, panelHeight } = size;
    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.55).setOrigin(0);
    const panel = this.add.graphics();
    drawSatchel(panel, size.panelWidth, panelHeight, size.flap, size.satchelK);
    this.pockets = this.add.graphics();
    const font = bodyFontFor(10 * k);
    const text = (value = '', tint: number = COLORS.text) =>
      this.add.bitmapText(0, 0, font.font, value, font.size).setTint(tint);

    const title = createHeading(
      this,
      0,
      0,
      this.choosing
        ? t('bag.full')
        : t('bag.title', {
            count: this.bag.items.length,
            size: this.bag.size,
          }),
      size.titleCap,
      k,
      COLORS.gold,
    );
    this.timeText = text().setOrigin(1, 0);
    if (this.choosing) this.timeText.setText(t('bag.chooseHint'));
    this.itemSlots = Array.from({ length: size.pockets }, () =>
      new ItemSlot(this, 0, 0).setScale(size.slotScale),
    );
    this.emptyText = text(t('bag.emptyPocket'), COLORS.text);
    const tooltipLabel = text(
      this.choosing ? t('bag.dropThis') : '',
      COLORS.text,
    );
    this.tooltipLabel = tooltipLabel;
    const panelWidth = size.panelWidth;

    // The new item, shown above the tooltip during the full-bag choice.
    let newLabel: Phaser.GameObjects.BitmapText | null = null;
    let newCard: Phaser.GameObjects.Container | null = null;
    if (this.bagData.newItem) {
      // The phone shows the new find in a pocket of its own instead.
      if (!fit.compact) {
        newLabel = text(t('bag.newFind'), COLORS.gold);
        newCard = createItemCard(this, this.bagData.newItem, k);
      }
      this.footer = createMenuButton(this, 0, 0, k, {
        label: t('bag.discardNew'),
        look: 'danger',
        width: gridWidth / k,
        height: size.buttonHeight / k,
        cap: 12,
        onClick: () => this.choose(this.bag.size),
      });
      this.footer.on('hover', () => this.select(this.bag.size));
    } else {
      // Touch has no Tab, I or Esc to close the bag (M3).
      this.footer = createMenuButton(this, 0, 0, k, {
        label: t('bag.close'),
        look: 'paper',
        width: gridWidth / k,
        height: size.buttonHeight / k,
        cap: 12,
        onClick: () => this.close(this.bag),
      });
    }
    this.peek = new TapPeek(this, (index) => {
      if (index !== null) this.select(index);
    });

    // One invisible hit box per slot: hover selects (and shows the tooltip),
    // click picks it in the full-bag choice. Touch: tap, then tap again.
    // On a phone the last zone is the new find's pocket: picking it
    // discards the new find, like the button.
    const zones = Array.from({ length: size.pockets }, (_, i) => {
      const zone = this.add.zone(0, 0, slot, slot).setOrigin(0);
      makeClickable(zone, {
        when: () =>
          this.choosing && (i < this.bag.items.length || i === this.bag.size),
        onClick: (pointer) => {
          if (!this.isFresh(pointer.event?.timeStamp)) return;
          if (this.peek.tap(pointer, i)) this.choose(i);
        },
      });
      zone.on('pointerover', (pointer: Phaser.Input.Pointer) => {
        if (this.peek.hovers(pointer)) this.select(i);
      });
      return this.peek.zone(zone);
    });

    onLayout(this, (width, height) => {
      dim.setSize(width, height);
      const { safe } = sceneFit(this);
      const x = safe.x + Math.floor((safe.width - panelWidth) / 2);
      const handle = px(SATCHEL_HANDLE, size.satchelK);
      // On a phone it hangs under the top band (its handle behind it).
      const y = this.compact
        ? sceneBand(this).height
        : safe.y + Math.floor((safe.height - panelHeight + handle) / 2);
      panel.setPosition(x, y);
      const flapMiddle = y + Math.floor(size.flap / 2);
      title.setPosition(
        x + pad,
        flapMiddle - Math.floor(blockFontFor(size.titleCap * k).height / 2),
      );
      this.timeText.setPosition(
        x + panelWidth - pad,
        flapMiddle - Math.floor(font.height / 2),
      );

      this.gridX = x + pad;
      this.gridY = y + size.contentTop;
      zones.forEach((zone, i) => {
        const slot = this.slotPosition(i);
        zone.setPosition(slot.x, slot.y);
      });
      this.footer?.setPosition(
        this.gridX + Math.floor(gridWidth / 2),
        this.gridY + size.buttonTop + Math.floor(size.buttonHeight / 2),
      );

      const right = this.compact
        ? x + panelWidth - pad - cardSize(size.cardK).width
        : this.gridX + gridWidth + pad;
      const { textRow } = size;
      // Looking in the bag, the one card is centred beside the pockets.
      let top =
        this.choosing && !this.compact
          ? this.gridY
          : this.gridY + Math.floor((size.contentHeight - size.cardHeight) / 2);
      if (newLabel && newCard) {
        newLabel.setPosition(right, top);
        newCard.setPosition(right, top + textRow);
        top += textRow + size.cardHeight + px(16, k);
      }
      tooltipLabel.setPosition(right, top);
      this.tooltipX = right;
      this.tooltipY = this.choosing ? top + textRow : top;
      if (this.compact && this.choosing) {
        // One label and one card, centred beside the pockets.
        const block = textRow + size.cardHeight;
        tooltipLabel.setY(
          this.gridY + Math.floor((size.contentHeight - block) / 2),
        );
        this.tooltipY = tooltipLabel.y + textRow;
      }
      this.emptyText.setPosition(right + px(12, k), this.tooltipY + px(12, k));
      this.redraw();
    });

    this.createControls();
  }

  update(): void {
    if (this.choosing) return;
    const remaining = this.bagData.remainingMs();
    this.timeText
      .setText(t('bag.time', { time: formatTime(remaining) }))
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
        else if (this.selected - this.size.columns >= 0)
          this.select(this.selected - this.size.columns);
        break;
      case 'ArrowDown':
        if (this.selected + this.size.columns <= last)
          this.select(this.selected + this.size.columns);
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
      x: this.gridX + (index % this.size.columns) * step,
      y: this.gridY + Math.floor(index / this.size.columns) * step,
    };
  }

  /** Draws every slot (the selected one lit up) and the tooltip card. */
  private redraw(): void {
    this.pockets.clear();
    for (let i = 0; i < this.size.pockets; i++) {
      const { x, y } = this.slotPosition(i);
      const item = i < this.bag.size ? this.bag.items[i] : this.bagData.newItem;
      drawPocket(
        this.pockets,
        x,
        y,
        this.size.slot,
        item !== undefined,
        i === this.selected,
        this.k,
      );
      this.itemSlots[i]
        .setPosition(x, y)
        .setItem(item ? itemDefOf(item) : null);
    }
    this.footer?.setFocused(this.selected === this.bag.size);

    this.tooltip?.destroy();
    this.tooltip = null;
    let item: ItemInstance | undefined = this.bag.items[this.selected];
    if (this.compact && this.choosing) {
      // The new find's pocket (or Discard) shows the new find.
      const isNew = this.selected === this.bag.size;
      if (isNew) item = this.bagData.newItem;
      this.tooltipLabel
        .setText(isNew ? t('bag.newFind') : t('bag.dropThis'))
        .setTint(isNew ? COLORS.gold : COLORS.text);
    }
    if (item) {
      this.tooltip = createItemCard(this, item, this.size.cardK).setPosition(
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
