import type { HintFacts, HintScreen } from '../systems/onboarding';
import { canOpenShop, pricedSlots } from '../systems/shop';
import type { GameState } from '../systems/state';
import { nodeState } from '../systems/upgrades';
import { UPGRADES } from './upgrades';

/** One tutorial hint (R2): a bubble that shows once. */
export interface HintDef {
  id: string;
  screen: HintScreen;
  text: string;
  /** Part of the screen it points at (the scene's hintAnchor()). Missing: top centre. */
  anchor?: string;
  /** Where the bubble goes; default beside the anchor. */
  side?: 'above' | 'below';
  /** Shows a "Got it" button. Hints without one wait for the player to do it. */
  ok?: boolean;
  /** Closes by itself after this long on screen. */
  autoMs?: number;
  /** Guided: the screen darkens round the anchor and only that can be clicked. */
  guided?: boolean;
  /** Asks whether to play the tutorial at all (Show me how / I know how to play). */
  choice?: boolean;
  /** Hints of one lesson follow each other: Next, and "1/3". */
  lesson?: string;
  /** What's drawn in the run besides the text. */
  run?: 'keys' | 'signal' | 'space';
  /** Lists the five rarities in their colours under the text. */
  rarities?: boolean;
  when: (state: Readonly<GameState>, facts: HintFacts) => boolean;
  /** The player did it, so it's never shown (again). */
  done?: (state: Readonly<GameState>, facts: HintFacts) => boolean;
}

const stocked = (state: Readonly<GameState>) =>
  state.displaySlots.some((shelf) => shelf !== null);
const opened = (state: Readonly<GameState>) => state.lastShopDay > 0;
const ranOnce = (state: Readonly<GameState>) => state.stats.runs > 0;
const boughtUpgrade = (state: Readonly<GameState>) =>
  state.purchasedUpgradeIds.length > 0;
const canBuyUpgrade = (state: Readonly<GameState>) =>
  UPGRADES.some((def) => nodeState(state, def.id) === 'affordable');
/** The shop is quiet and today's customers have been. */
const afterHours = (state: Readonly<GameState>, facts: HintFacts) =>
  !facts.busy && opened(state) && !canOpenShop(state as GameState);

// In order: when several fit, the first one shows.
export const HINTS: readonly HintDef[] = [
  // --- The first run ---
  {
    id: 'welcome',
    screen: 'Shop',
    text: 'Welcome to your pawn shop! Is this your first time here?',
    guided: true,
    choice: true,
    when: (s, f) => !ranOnce(s) && !f.busy,
    done: (s, f) => ranOnce(s) || f.screen !== 'Shop',
  },
  {
    id: 'go-detecting',
    screen: 'Shop',
    text: 'Your shelves are empty. Finds come from the ground: press Go detecting.',
    anchor: 'go',
    guided: true,
    when: (s, f) => !ranOnce(s) && !f.busy,
    done: (s, f) => ranOnce(s) || f.screen === 'Run',
  },
  {
    id: 'map-beach',
    screen: 'LocationSelect',
    text: 'The Beach is the easiest place to start. Press Go detecting.',
    anchor: 'action',
    guided: true,
    when: (s) => !ranOnce(s),
    done: (s, f) => ranOnce(s) || f.screen === 'Run',
  },
  {
    id: 'run-walk',
    screen: 'Run',
    text: 'Walk with WASD or the arrow keys.',
    run: 'keys',
    when: () => true,
    done: (_s, f) => f.moved === true,
  },
  {
    id: 'run-follow',
    screen: 'Run',
    text: 'Something is buried near you. Walk so the signal bar fills up and the beeps get faster.',
    run: 'signal',
    when: () => true,
    done: (_s, f) => f.canDig === true || f.screen === 'Dig',
  },
  {
    id: 'run-dig',
    screen: 'Run',
    text: "You're right on top of it! Press Space to dig.",
    run: 'space',
    when: (_s, f) => f.canDig === true,
    done: (_s, f) => f.screen === 'Dig',
  },
  {
    id: 'dig-needle',
    screen: 'Dig',
    text: 'Press Space when the needle is on the gold. Each miss damages the item, and a damaged item sells for less.',
    when: () => true,
    done: (_s, f) => (f.hits ?? 0) > 0,
  },
  {
    id: 'run-head-back',
    screen: 'Run',
    text: 'Nice find! Keep looking until time runs out, or End run to go back.',
    autoMs: 9_000,
    ok: true,
    when: (_s, f) => (f.bagItems ?? 0) > 0,
    done: (s) => ranOnce(s),
  },
  // --- The first shop day ---
  {
    id: 'rarity',
    screen: 'Shop',
    text: 'Every item has a rarity, shown by its colour. The rarer it is, the more it sells for:',
    anchor: 'storage',
    side: 'above',
    ok: true,
    rarities: true,
    when: (s, f) => ranOnce(s) && !f.busy && s.backroom.length > 0,
  },
  {
    id: 'place-item',
    screen: 'Shop',
    text: 'Drag an item onto a shelf, or select it and press To shelf.',
    anchor: 'storage',
    side: 'above',
    when: (s, f) => ranOnce(s) && !f.busy && s.backroom.length > 0,
    done: (s) => stocked(s) || opened(s),
  },
  {
    id: 'rare-hidden',
    screen: 'Shop',
    lesson: 'rare',
    text: 'Rare, epic and legendary items have no set price: you find out what they are worth. Put one on a shelf and try different prices.',
    anchor: 'item',
    side: 'above',
    ok: true,
    when: (_s, f) => !f.busy && f.selected?.hidden === true,
  },
  {
    id: 'rare-price',
    screen: 'Shop',
    lesson: 'rare',
    text: 'Watch what customers say: "What a steal!" means raise the price, "Way too pricey!" means lower it. Their answers are remembered.',
    anchor: 'item',
    side: 'above',
    ok: true,
    when: (_s, f) => !f.busy && f.selected?.hidden === true,
  },
  {
    id: 'rare-skill',
    screen: 'Shop',
    lesson: 'rare',
    text: "Want help? The Appraisal skill shows a price range for these items. Or, while it's in storage, pay an expert to tell you its exact value.",
    anchor: 'skills',
    side: 'below',
    ok: true,
    when: (_s, f) => !f.busy && f.selected?.hidden === true,
  },
  {
    id: 'damaged',
    screen: 'Shop',
    text: "This item is damaged, so it's worth less. The fewer misses when you dig, the better its condition and its price.",
    anchor: 'item',
    side: 'above',
    ok: true,
    when: (_s, f) => !f.busy && f.selected?.damaged === true,
  },
  {
    id: 'set-price',
    screen: 'Shop',
    text: 'You choose the price. Bargain sells fast, High may not sell. Fair is a good start.',
    anchor: 'item',
    side: 'above',
    ok: true,
    when: (_s, f) =>
      !f.busy && f.selected?.onShelf === true && !f.selected.hidden,
    done: (s) =>
      opened(s) ||
      Object.values(s.priceBook).some((notes) => notes.lastPrice !== undefined),
  },
  {
    id: 'open-shop',
    screen: 'Shop',
    text: 'Stock more shelves if you can, then open the shop to let customers in.',
    anchor: 'open',
    side: 'above',
    when: (s, f) => !f.busy && pricedSlots(s as GameState).length > 0,
    done: opened,
  },
  {
    id: 'restock',
    screen: 'Shop',
    text: 'You can restock while customers are in: drag an item from storage onto a free shelf.',
    autoMs: 12_000,
    anchor: 'storage',
    side: 'above',
    ok: true,
    when: (s, f) =>
      f.open === true && s.backroom.length > 0 && s.displaySlots.includes(null),
  },
  {
    id: 'no-sale',
    screen: 'Shop',
    text: "It didn't sell. Lower its price, then try again after the next run.",
    anchor: 'item',
    side: 'above',
    ok: true,
    when: (s, f) => afterHours(s, f) && stocked(s) && s.stats.totalEarned === 0,
    done: (s) => s.stats.totalEarned > 0,
  },
  // --- Spending it ---
  {
    id: 'skill-tree',
    screen: 'Shop',
    text: 'You can afford an upgrade! Buy it in the Skill tree.',
    anchor: 'skills',
    side: 'below',
    ok: true,
    when: (s, f) => !f.busy && canBuyUpgrade(s),
    done: (s, f) => boughtUpgrade(s) || f.screen === 'Upgrades',
  },
  {
    id: 'tree-buy',
    screen: 'Upgrades',
    text: 'Point at an upgrade to see what it does. Click a bright one to buy it.',
    when: canBuyUpgrade,
    done: boughtUpgrade,
    ok: true,
  },
  // --- The rest of the game, one thing at a time ---
  {
    id: 'collections',
    screen: 'Shop',
    text: 'This book keeps every kind of item you find. Complete a set for a lasting bonus.',
    anchor: 'book',
    ok: true,
    when: (s, f) => afterHours(s, f) && s.stats.totalEarned > 0,
    done: (_s, f) => f.screen === 'Book',
  },
  {
    id: 'map-unlocks',
    screen: 'LocationSelect',
    text: 'New places hide better finds. They cost money, and some need a better detector. Click one to see.',
    ok: true,
    when: ranOnce,
  },
  {
    id: 'calendar',
    screen: 'Shop',
    text: "Some days are special, like a festival or low tide. Click the calendar to see what's coming and plan for it. Today's event shows under the day.",
    anchor: 'calendar',
    side: 'below', // clear of today's event, next to it
    ok: true,
    when: (s, f) => !f.busy && s.stats.runs >= 2,
    done: (_s, f) => f.calendar === true,
  },
  {
    id: 'detectors',
    screen: 'Shop',
    text: 'Save up for a better detector: hear further, reach deeper, ignore junk.',
    anchor: 'detector',
    side: 'below',
    ok: true,
    when: (s, f) => afterHours(s, f) && s.stats.runs >= 2,
    done: (_s, f) => f.screen === 'Detectors',
  },
];

/** The first day's tasks, ticked off on a ticket: done once this is true. */
export const FIRST_DAY_TASKS: readonly {
  text: string;
  done: (state: Readonly<GameState>, facts: HintFacts) => boolean;
}[] = [
  {
    text: 'Find something',
    done: (s, f) =>
      ranOnce(s) ||
      f.screen === 'Dig' ||
      f.canDig === true ||
      (f.bagItems ?? 0) > 0,
  },
  { text: 'Dig it up', done: (s, f) => ranOnce(s) || (f.bagItems ?? 0) > 0 },
  { text: 'Go back to the shop', done: ranOnce },
  { text: 'Put it on a shelf', done: (s) => stocked(s) || opened(s) },
  { text: 'Open the shop', done: opened },
  { text: 'Sell it', done: (s) => s.stats.totalEarned > 0 },
];
