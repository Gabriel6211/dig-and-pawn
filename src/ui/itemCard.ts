import Phaser from 'phaser';
import { ITEMS } from '../data/items';
import { gameStore } from '../systems/gameStore';
import { estimateFor, estimateText } from '../systems/appraisal';
import { conditionLabel } from '../systems/value';
import type { ItemDef, ItemInstance } from '../types/items';
import { COLORS, RARITY_COLORS } from './colors';
import { fontSize, px } from '../scenes/layout';
import { fillRing, Panel } from './Panel';
import { PIXEL_FONT } from './pixelFont';
import { uiArtScale } from './uiKit';

export const CARD_WIDTH = 264;
export const CARD_HEIGHT = 108;
const PAD = 16;
const LINE = 20;
/** The rarity line sits this many frame pixels in, just inside the frame. */
const RARITY_LINE_DEPTH = 7;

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
 * items until an expert appraises them (E5), in a UI kit window with a
 * rarity-coloured line inside the frame. It's a Container,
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
  const box = new Panel(scene, 0, 0, width, height, 'panel', k);
  // A one-pixel line in the rarity colour, just inside the frame.
  const u = uiArtScale(k);
  const d = RARITY_LINE_DEPTH * u;
  const ring = scene.add.graphics().fillStyle(colour);
  fillRing(ring, d, d, width - 2 * d, height - 2 * d, u);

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
    ring,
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
