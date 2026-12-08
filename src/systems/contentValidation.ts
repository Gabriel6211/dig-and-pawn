import { DIG_STEPS_RANGE } from '../data/balance';
import type { CollectionSetDef } from '../types/collections';
import { RARITIES, type ItemDef } from '../types/items';
import type { LocationDef } from '../types/locations';
import type { UpgradeDef } from '../types/upgrades';
import { upgradeLevel } from '../data/upgrades';

export interface Content {
  items: readonly ItemDef[];
  locations: readonly LocationDef[];
  upgrades: readonly UpgradeDef[];
  sets: readonly CollectionSetDef[];
  /** Ids of every detector model, for locations that require one (P4). */
  detectorIds: readonly string[];
}

/**
 * Checks the content data for mistakes the type checker can't catch: duplicate ids,
 * references to ids that don't exist, and numbers out of range.
 * Returns one readable message per problem; an empty list means the data is fine.
 */
export function validateContent({
  items,
  locations,
  upgrades,
  sets,
  detectorIds,
}: Content): string[] {
  const errors: string[] = [];

  errors.push(...duplicateIds('item', items));
  errors.push(...duplicateIds('location', locations));
  errors.push(...duplicateIds('upgrade', upgrades));
  errors.push(...duplicateIds('set', sets));

  const itemsById = new Map(items.map((item) => [item.id, item]));
  const locationsById = new Map(locations.map((loc) => [loc.id, loc]));
  const upgradeIds = new Set(upgrades.map((upgrade) => upgrade.id));

  for (const item of items) {
    const where = `item "${item.id}"`;
    const [min, max] = item.depthRange;
    if (min < 0 || min > max) {
      errors.push(
        `${where}: depthRange [${min}, ${max}] must be 0 ≤ min ≤ max`,
      );
    }
    if (item.fragility < 0 || item.fragility > 1) {
      errors.push(`${where}: fragility ${item.fragility} must be 0–1`);
    }
    // P13: each rarity's band, so step counts never name the tier.
    const [fewest, most] = DIG_STEPS_RANGE[item.rarity];
    if (
      !Number.isInteger(item.digSteps) ||
      item.digSteps < fewest ||
      item.digSteps > most
    ) {
      errors.push(
        `${where}: digSteps ${item.digSteps} must be ${fewest}–${most} for ${item.rarity}`,
      );
    }
    if (item.baseValue < 0) {
      errors.push(`${where}: baseValue ${item.baseValue} must not be negative`);
    }
    if (item.junk && item.rarity !== 'common') {
      errors.push(`${where}: junk items must be common, not ${item.rarity}`);
    }
    for (const locationId of item.locationIds) {
      const location = locationsById.get(locationId);
      if (!location) {
        errors.push(`${where}: unknown location "${locationId}"`);
      } else if (!location.lootTable.itemIds.includes(item.id)) {
        errors.push(
          `${where}: lists location "${locationId}", but that location's loot table doesn't include it`,
        );
      }
    }
  }

  for (const location of locations) {
    const where = `location "${location.id}"`;
    if (location.junkRatio < 0 || location.junkRatio > 1) {
      errors.push(`${where}: junkRatio ${location.junkRatio} must be 0–1`);
    }
    if (location.groundHardness <= 0) {
      errors.push(
        `${where}: groundHardness ${location.groundHardness} must be above 0`,
      );
    }
    const detector = location.requiresDetectorId;
    if (detector !== undefined && !detectorIds.includes(detector)) {
      errors.push(`${where}: requires unknown detector "${detector}"`);
    }

    const dropped: ItemDef[] = [];
    for (const itemId of location.lootTable.itemIds) {
      const item = itemsById.get(itemId);
      if (!item) {
        errors.push(`${where}: loot table has unknown item "${itemId}"`);
      } else if (!item.locationIds.includes(location.id)) {
        errors.push(
          `${where}: loot table has item "${itemId}", but the item doesn't list this location`,
        );
      } else {
        dropped.push(item);
      }
    }

    for (const rarity of RARITIES) {
      const weight = location.lootTable.rarityWeights[rarity] ?? 0;
      if (weight < 0) {
        errors.push(
          `${where}: ${rarity} weight ${weight} must not be negative`,
        );
      }
      const hasItem = dropped.some((i) => i.rarity === rarity && !i.junk);
      if (weight > 0 && !hasItem) {
        errors.push(`${where}: can drop ${rarity} but has no ${rarity} item`);
      }
    }
    if (location.junkRatio > 0 && !dropped.some((i) => i.junk)) {
      errors.push(`${where}: has a junk ratio but no junk items`);
    }
  }

  for (const item of items) {
    if (item.setId === undefined) continue;
    const where = `item "${item.id}"`;
    const set = sets.find((s) => s.id === item.setId);
    if (!set) errors.push(`${where}: unknown set "${item.setId}"`);
    else if (!item.locationIds.includes(set.locationId)) {
      errors.push(`${where}: in set "${set.id}" but not found at its location`);
    }
  }
  for (const set of sets) {
    const where = `set "${set.id}"`;
    if (!locationsById.has(set.locationId)) {
      errors.push(`${where}: unknown location "${set.locationId}"`);
    }
    if (!items.some((item) => item.setId === set.id)) {
      errors.push(`${where}: has no items`);
    }
    if (set.effects.length === 0) errors.push(`${where}: has no effects`);
    if (set.effects.some((effect) => effect.stat === 'displaySlots')) {
      errors.push(`${where}: sets can't add shelves`);
    }
  }

  // Tree positions already taken, so two nodes can't be drawn on top of each other.
  const cells = new Map<string, string>();
  for (const upgrade of upgrades) {
    const where = `upgrade "${upgrade.id}"`;
    const { x, y } = upgrade;
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      errors.push(`${where}: tree position (${x}, ${y}) must be whole numbers`);
    }
    const cell = `${x},${y}`;
    const other = cells.get(cell);
    // A stacked track's levels (E11) share their one tag.
    const sameTag =
      other !== undefined &&
      upgradeLevel(other)?.track.stacked === true &&
      upgradeLevel(other)?.track === upgradeLevel(upgrade.id)?.track;
    if (other !== undefined && !sameTag) {
      errors.push(`${where}: same tree position (${cell}) as "${other}"`);
    } else cells.set(cell, upgrade.id);
    if (upgrade.cost < 0) {
      errors.push(`${where}: cost ${upgrade.cost} must not be negative`);
    }
    if (upgrade.effects.length === 0) {
      errors.push(`${where}: has no effects`);
    }
    for (const prerequisite of upgrade.prerequisites) {
      if (prerequisite === upgrade.id) {
        errors.push(`${where}: lists itself as a prerequisite`);
      } else if (!upgradeIds.has(prerequisite)) {
        errors.push(`${where}: unknown prerequisite "${prerequisite}"`);
      }
    }
  }
  errors.push(...prerequisiteCycles(upgrades));

  return errors;
}

/**
 * Upgrades that can never be bought because they need each other, directly
 * (A needs B, B needs A) or round a longer loop. One message per loop, naming
 * its upgrades in order. An upgrade needing itself is reported above instead.
 */
function prerequisiteCycles(upgrades: readonly UpgradeDef[]): string[] {
  const byId = new Map(upgrades.map((upgrade) => [upgrade.id, upgrade]));
  const done = new Set<string>();
  const errors: string[] = [];
  // Depth-first search; `path` is the chain being followed right now.
  const visit = (id: string, path: string[]) => {
    const start = path.indexOf(id);
    if (start >= 0) {
      const loop = [...path.slice(start), id].map((step) => `"${step}"`);
      errors.push(`upgrade prerequisites loop: ${loop.join(' needs ')}`);
      return;
    }
    const upgrade = byId.get(id);
    if (done.has(id) || !upgrade) return;
    for (const prerequisite of upgrade.prerequisites) {
      if (prerequisite !== id) visit(prerequisite, [...path, id]);
    }
    done.add(id);
  };
  for (const upgrade of upgrades) visit(upgrade.id, []);
  return errors;
}

function duplicateIds(
  kind: string,
  entries: readonly { id: string }[],
): string[] {
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const { id } of entries) {
    if (seen.has(id)) errors.push(`duplicate ${kind} id "${id}"`);
    seen.add(id);
  }
  return errors;
}
