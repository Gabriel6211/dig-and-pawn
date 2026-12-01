import Phaser from 'phaser';
import { ITEMS } from '../data/items';
import { gameStore } from '../systems/gameStore';
import { estimateFor, estimateText } from '../systems/appraisal';
import { conditionLabel } from '../systems/value';
import type { ItemDef, ItemInstance } from '../types/items';
import { COLORS, RARITY_COLORS } from './colors';
import { fontSize, px } from '../scenes/layout';
import { PIXEL_FONT } from './pixelFont';

export const CARD_WIDTH = 264;
export const CARD_HEIGHT = 100;
const PAD = 12;
const LINE = 20;
const CARD = 0x1d2328;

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
 * An item card (C6): name in its rarity colour, rarity, condition label and
 * its value: exact for common and uncommon (C8), an estimated range for rarer
 * items until an expert appraises them (E5), in a box with a
 * rarity-coloured border. It's a Container,
 * so move it with setPosition (top-left corner) and remove it with destroy().
 */
export function createItemCard(
  scene: Phaser.Scene,
  item: ItemInstance,
  /** UI scale (scenes/layout.ts uiScale); the run's found-card uses 1. */
  k = 1,
): Phaser.GameObjects.Container {
  const { width, height } = cardSize(k);
  const pad = px(PAD, k);
  const lineGap = px(LINE, k);
  const def = itemDefOf(item);
  const colour = RARITY_COLORS[def.rarity];
  const box = scene.add.graphics();
  // fillRect only, so the 1 px border stays exactly one game pixel.
  box.fillStyle(colour).fillRect(0, 0, width, height);
  box.fillStyle(CARD).fillRect(1, 1, width - 2, height - 2);

  const line = (row: number, text: string, tint: number) =>
    scene.add
      .bitmapText(pad, pad + row * lineGap, PIXEL_FONT, text, fontSize(8, k))
      .setTint(tint);
  // Rare-or-better values stay hidden (C8): the card shows "Value ???", the
  // appraisal range (E5), or the exact value once an expert has appraised it.
  const estimate = estimateFor(gameStore.get(), item);
  const hint = estimateText(estimate, item);
  const known = estimate.kind === 'exact';
  return scene.add.container(0, 0, [
    box,
    line(0, def.name, colour),
    line(1, def.rarity.toUpperCase(), COLORS.textDim),
    line(
      2,
      `${conditionLabel(item.condition)} ${item.condition}%`,
      COLORS.text,
    ),
    line(3, hint, known ? COLORS.gold : COLORS.textDim),
  ]);
}
