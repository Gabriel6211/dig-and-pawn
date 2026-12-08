import Phaser from 'phaser';
import { itemName } from '../i18n/content';
import { ITEMS } from '../data/items';
import { gameStore } from '../systems/gameStore';
import { estimateFor, estimateText } from '../systems/appraisal';
import { t } from '../i18n';
import { conditionText } from './conditionText';
import type { ItemDef, ItemInstance } from '../types/items';
import { RARITY_COLORS } from './colors';
import { px } from '../scenes/layout';
import { ITEM_SLOT_SIZE, ItemSlot, itemSlotScale } from './itemArt';
import { drawDashes, drawTicket, PAPER } from './menuStyle';
import { bodyFontFor, PIXEL_FONT, pixelFontSize } from './pixelFont';

export const CARD_WIDTH = 300;
export const CARD_HEIGHT = 116;
const PAD = 16;
/** The strip in the rarity's colour along the ticket's top. */
const STRIP = 6;
/** Text starts here, right of the item's picture. */
const TEXT_LEFT = 88;
/** The tops of the four lines of text. */
const ROWS = [20, 41, 70, 90] as const;

/** The card's size at UI scale k (see uiScale in scenes/layout.ts). */
export function cardSize(k = 1): { width: number; height: number } {
  return { width: px(CARD_WIDTH, k), height: px(CARD_HEIGHT, k) };
}

/** The ItemDef an ItemInstance points to. */
export function itemDefOf(item: ItemInstance): ItemDef {
  const def = ITEMS.find((d) => d.id === item.defId);
  if (!def) throw new Error(`Unknown item id: ${item.defId}`);
  return def;
}

/**
 * An item card (C6), a paper ticket since A15: the item's picture, name,
 * rarity, condition label and what's known of its value (hidden, a range or
 * exact, from the Price Guide, E11), plus what that kind last sold for.
 * It's a Container, so move it with setPosition (top-left corner) and remove
 * it with destroy().
 */
export function createItemCard(
  scene: Phaser.Scene,
  item: ItemInstance,
  /** UI scale (scenes/layout.ts uiScale). */
  k = 1,
): Phaser.GameObjects.Container {
  const { width, height } = cardSize(k);
  const p = (n: number) => px(n, k);
  const def = itemDefOf(item);
  const g = scene.add.graphics();
  const border = p(4);
  drawTicket(g, 0, 0, width, height, k);
  g.fillStyle(RARITY_COLORS[def.rarity]);
  g.fillRect(border, border, width - 2 * border, p(STRIP));
  const left = p(TEXT_LEFT);
  const right = width - p(PAD);
  drawDashes(g, left, p(60), right - left, p(4), p(2));
  // The rarity's colour again, beside its name.
  const chip = p(8);
  g.fillStyle(PAPER.border).fillRect(left, p(ROWS[1]), chip + 4, chip + 4);
  g.fillStyle(RARITY_COLORS[def.rarity]);
  g.fillRect(left + 2, p(ROWS[1]) + 2, chip, chip);

  const scale = itemSlotScale(k);
  const slotSize = ITEM_SLOT_SIZE * scale;
  const slot = new ItemSlot(scene, 0, 0).setScale(scale).setItem(def);
  const slotX = Math.floor((left - slotSize) / 2) + Math.floor(border / 2);
  const slotY = Math.floor((height + p(STRIP) - slotSize) / 2);
  slot.setPosition(slotX, slotY);
  const back = scene.add
    .rectangle(slotX, slotY, slotSize, slotSize, PAPER.value)
    .setOrigin(0);

  const font = bodyFontFor(10 * k);
  const line = (row: number, text: string, tint: number, x = left) => {
    const label = scene.add
      .bitmapText(x, p(ROWS[row]), font.font, text, font.size)
      .setTint(tint);
    // A very long line drops to the small font instead of leaving the card.
    if (label.width > right - x) label.setFont(PIXEL_FONT, pixelFontSize(1));
    return label;
  };
  // Values stay hidden until learned (E11): the card shows "Value ???", a
  // Price Guide range, or the exact value (Price Guide 3 or an expert).
  const state = gameStore.get();
  const estimate = estimateFor(state, item);
  const known = estimate.kind === 'exact';
  const value = line(
    3,
    estimateText(estimate),
    known ? PAPER.value : PAPER.label,
  );
  // What a customer last paid for this kind (E11), right of the value.
  const lastSold = state.priceBook[item.defId]?.lastSold;
  const sold =
    lastSold === undefined
      ? null
      : line(3, t('shop.lastSold', { price: lastSold }), PAPER.value);
  if (sold) sold.x = right - Math.ceil(sold.width);
  return scene.add.container(0, 0, [
    g,
    back,
    slot,
    line(0, itemName(def), PAPER.value),
    line(1, t(`dig.tier.${def.rarity}`), PAPER.label, left + chip + 4 + p(6)),
    line(2, conditionText(item.condition), PAPER.label),
    value,
    ...(sold ? [sold] : []),
  ]);
}
