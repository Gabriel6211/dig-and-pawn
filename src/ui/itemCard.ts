import Phaser from 'phaser';
import { ITEMS } from '../data/items';
import { gameStore } from '../systems/gameStore';
import { valueHint } from '../systems/pricing';
import { conditionLabel } from '../systems/value';
import type { ItemDef, ItemInstance } from '../types/items';
import { COLORS, RARITY_COLORS } from './colors';
import { fillRing, Panel } from './Panel';
import { PIXEL_FONT } from './pixelFont';

export const CARD_WIDTH = 132;
export const CARD_HEIGHT = 50;
const PAD = 6;
const LINE = 10;

/** The ItemDef an ItemInstance points to. */
export function itemDefOf(item: ItemInstance): ItemDef {
  const def = ITEMS.find((d) => d.id === item.defId);
  if (!def) throw new Error(`Unknown item id: ${item.defId}`);
  return def;
}

/**
 * An item card (C6): name in its rarity colour, rarity, condition label and
 * what the price notebook knows about its value (C8), on a UI kit panel with
 * a rarity-coloured ring just inside its outline. It's a Container,
 * so move it with setPosition (top-left corner) and remove it with destroy().
 */
export function createItemCard(
  scene: Phaser.Scene,
  item: ItemInstance,
): Phaser.GameObjects.Container {
  const def = itemDefOf(item);
  const colour = RARITY_COLORS[def.rarity];
  const box = new Panel(scene, 0, 0, CARD_WIDTH, CARD_HEIGHT);
  const ring = fillRing(
    scene.add.graphics().fillStyle(colour),
    1,
    1,
    CARD_WIDTH - 2,
    CARD_HEIGHT - 2,
  );

  const line = (row: number, text: string, tint: number) =>
    scene.add.bitmapText(PAD, PAD + row * LINE, PIXEL_FONT, text).setTint(tint);
  // The real value stays hidden (C8): the card shows what the price notebook
  // has learned from customers, or "Value ???".
  const hint = valueHint(item, gameStore.get().priceBook[item.defId]);
  const known = hint !== 'Value ???';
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
