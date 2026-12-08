/**
 * Onboarding (R2): which hint to show, and the guaranteed first find. Pure
 * rules, no Phaser, so they're tested in onboarding.test.ts. The hints
 * themselves are in src/data/hints.ts; HintScene draws them.
 */
import {
  FIRST_FIND_DISTANCE_PX,
  FIRST_FIND_RARITY,
  TARGET_MIN_SPACING_PX,
} from '../data/balance';
import { FIRST_DAY_TASKS, HINTS, madeSale, type HintDef } from '../data/hints';
import { firstDayTaskText } from '../i18n/content';
import { ITEMS } from '../data/items';
import type { ItemDef } from '../types/items';
import type { LocationDef } from '../types/locations';
import type { SpawnArea, Target } from './detector';
import type { Rng } from './rng';
import type { GameState } from './state';

/** The screens that can show a hint. */
export type HintScreen =
  'Shop' | 'LocationSelect' | 'Run' | 'Dig' | 'Upgrades' | 'Detectors' | 'Book';

/** What a hint can ask about the screen. A fact the screen doesn't give is missing. */
export interface HintFacts {
  screen: HintScreen;
  /** Run: the player has walked a few steps. */
  moved?: boolean;
  /** Run: standing on a target. */
  canDig?: boolean;
  /** Run: items in the bag. */
  bagItems?: number;
  /** Dig: zones hit and missed so far. */
  hits?: number;
  misses?: number;
  /** Shop: customers are in, or the day report or the calendar is up. */
  busy?: boolean;
  /** Shop: the selected item, if any: is it on a shelf, its value hidden, damaged? */
  selected?: { onShelf: boolean; hidden: boolean; damaged?: boolean } | null;
  /** Shop: customers are in, with nothing over the shop. */
  open?: boolean;
  /** Shop: a customer said what they think of a price today. */
  reacted?: boolean;
  /** Shop: customers who came in today. */
  visitors?: number;
  /** Shop: the player pressed Sell junk. */
  soldJunk?: boolean;
  /** Shop: the calendar (P8) is open. */
  calendar?: boolean;
  /** Shop: the notice board's note (E9) is open. */
  board?: boolean;
}

/**
 * Hints whose moment is over but aren't marked seen yet, e.g. the player did
 * what the hint asks. Doing it before the hint appears counts too.
 */
export function finishedHints(
  state: Readonly<GameState>,
  facts: HintFacts,
  hints: readonly HintDef[] = HINTS,
): string[] {
  return hints
    .filter(
      (hint) =>
        !state.onboarding.seen.includes(hint.id) && hint.done?.(state, facts),
    )
    .map((hint) => hint.id);
}

/** The hint to show now: the first unseen one that fits, or null. */
export function currentHint(
  state: Readonly<GameState>,
  facts: HintFacts,
  hints: readonly HintDef[] = HINTS,
): HintDef | null {
  if (state.onboarding.skipped) return null;
  return (
    hints.find(
      (hint) =>
        hint.screen === facts.screen &&
        !state.onboarding.seen.includes(hint.id) &&
        !hint.done?.(state, facts) &&
        hint.when(state, facts),
    ) ?? null
  );
}

/** Whether the hint is one of several in a row: its place and how many. */
export function lessonPlace(
  hint: HintDef,
  hints: readonly HintDef[] = HINTS,
): { index: number; count: number } | null {
  if (!hint.lesson) return null;
  const all = hints.filter((h) => h.lesson === hint.lesson);
  return { index: all.indexOf(hint), count: all.length };
}

/** The first day's task list, or null when it's over, skipped or not begun. */
export function firstDayTasks(
  state: Readonly<GameState>,
  facts: HintFacts,
): { text: string; done: boolean }[] | null {
  const { seen, skipped } = state.onboarding;
  if (skipped || !seen.includes('welcome') || madeSale(state)) {
    return null;
  }
  return FIRST_DAY_TASKS.map((task) => ({
    text: firstDayTaskText(task),
    done: task.done(state, facts),
  }));
}

/** True while there are hints left to show (Pause offers to skip them). */
export function tutorialRunning(state: Readonly<GameState>): boolean {
  const { seen, skipped } = state.onboarding;
  return !skipped && HINTS.some((hint) => !seen.includes(hint.id));
}

/** What counts as one lesson: its name, or a single hint's own id. */
export function lessonOf(hint: HintDef): string {
  return hint.lesson ?? hint.id;
}

/**
 * The hints allowed on this shop visit: once a later lesson (HintDef.later)
 * was shown, no other one until the next run, so they don't pile up.
 */
export function hintsThisVisit(
  shownLesson: string | null,
  hints: readonly HintDef[] = HINTS,
): readonly HintDef[] {
  if (shownLesson === null) return hints;
  return hints.filter((h) => !h.later || lessonOf(h) === shownLesson);
}

/**
 * "Replay tutorial" (Settings): every hint can show again. Hints tied to the
 * very first day (Welcome, Go detecting...) still only show while that's true,
 * so a game under way replays the rest. Call inside gameStore.update().
 */
export function restartTutorial(state: GameState): void {
  state.onboarding = { seen: [], skipped: false };
}

/** Marks hints as seen, for good. Call inside gameStore.update(). */
export function markSeen(state: GameState, ids: readonly string[]): void {
  for (const id of ids) {
    if (!state.onboarding.seen.includes(id)) state.onboarding.seen.push(id);
  }
}

/** True until the player has brought something home: the next run has the first find. */
export function getsFirstFind(state: Readonly<GameState>): boolean {
  return state.stats.itemsFound === 0;
}

/**
 * A random uncommon item of this location: a good sale. RunScene marks it
 * appraised, so its price shows (E11).
 */
export function rollFirstFind(
  location: LocationDef,
  rng: Rng,
  defs: readonly ItemDef[] = ITEMS,
): ItemDef {
  return rng.pick(
    defs.filter(
      (def) =>
        location.lootTable.itemIds.includes(def.id) &&
        def.rarity === FIRST_FIND_RARITY &&
        !def.junk,
    ),
  );
}

/**
 * Buries the first find close to the start, inside the detector's range, so
 * it beeps straight away (normal targets keep clear of the start). Returns
 * the targets with it added and any too close to it removed, and the find
 * itself; null if there's no free spot.
 */
export function addFirstFind(
  targets: readonly Target[],
  location: LocationDef,
  area: SpawnArea,
  rng: Rng,
): { targets: Target[]; find: Target | null } {
  const { x: startX, y: startY } = area.keepClear;
  const free = (x: number, y: number) =>
    area.areas.some(
      (r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height,
    ) &&
    !area.blocked.some(
      (b) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height,
    );
  for (let attempt = 0; attempt < 500; attempt++) {
    const angle = rng.float() * Math.PI * 2;
    const x = Math.round(startX + Math.cos(angle) * FIRST_FIND_DISTANCE_PX);
    const y = Math.round(startY + Math.sin(angle) * FIRST_FIND_DISTANCE_PX);
    if (!free(x, y)) continue;
    const item = rollFirstFind(location, rng);
    const find: Target = {
      id: Math.max(-1, ...targets.map((t) => t.id)) + 1,
      x,
      y,
      depthCm: item.depthRange[0],
      item,
    };
    const far = targets.filter(
      (t) => Math.hypot(t.x - x, t.y - y) >= TARGET_MIN_SPACING_PX,
    );
    return { targets: [...far, find], find };
  }
  return { targets: [...targets], find: null };
}
