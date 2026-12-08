import type { CustomerType } from '../systems/customers';
import type { HintFacts, HintScreen } from '../systems/onboarding';
import { junkSale } from '../systems/dealer';
import { canOpenShop, pricedSlots } from '../systems/shop';
import { offeredGoal } from '../systems/shopGoals';
import type { GameState } from '../systems/state';
import { nodeState } from '../systems/upgrades';
import { UPGRADES } from './upgrades';

/** One tutorial hint (R2): a bubble that shows once. */
export interface HintDef {
  id: string;
  screen: HintScreen;
  text: string;
  /** The text when playing by touch, if `text` names a key, a click or hover (M3). */
  touchText?: string;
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
  /** What's drawn in the run or dig besides the text. */
  run?: 'keys' | 'signal' | 'space' | 'target';
  /** More places that stay bright and clickable while guided. */
  also?: readonly string[];
  /** A ghost hand keeps dragging from one place to another, instead of the arrow. */
  drag?: { from: string; to: string };
  /** The ticket covers this place, instead of going beside the anchor. */
  over?: string;
  /** A narrow ticket, as wide as the shop's Today panel. */
  narrow?: boolean;
  /** In the middle of the screen, everything dark. */
  centre?: boolean;
  /** The keyboard works while guided (typing a price). */
  keyboard?: boolean;
  /** The shop's customers wait while it's up. */
  pauses?: boolean;
  /** Not part of the first day: at most one of these lessons per shop visit. */
  later?: boolean;
  /** Lists the five rarities in their colours under the text. */
  rarities?: boolean;
  /** Lists the customer types with their portraits under the text. */
  customers?: boolean;
  when: (state: Readonly<GameState>, facts: HintFacts) => boolean;
  /** The player did it, so it's never shown (again). */
  done?: (state: Readonly<GameState>, facts: HintFacts) => boolean;
}

/** How many customers have come in before the tutorial explains their kinds. */
const CUSTOMERS_LESSON_AFTER = 3;

/** What each kind of customer likes (CUSTOMER_TYPES in balance.ts), in the tutorial's words. */
export const CUSTOMER_LESSON: Record<CustomerType, string> = {
  tourist:
    'Come most often. Pay a bit more for common and uncommon finds, and tip. Shy away from epic and legendary ones.',
  collector:
    'Pay the most for rare, epic and legendary finds. Not into common ones.',
  bargainHunter: 'Like any find, but only at a low price.',
};

const stocked = (state: Readonly<GameState>) =>
  state.displaySlots.some((shelf) => shelf !== null);
const opened = (state: Readonly<GameState>) => state.lastShopDay > 0;
const ranOnce = (state: Readonly<GameState>) => state.stats.runs > 0;
const boughtUpgrade = (state: Readonly<GameState>) =>
  state.purchasedUpgradeIds.length > 0;
const canBuyUpgrade = (state: Readonly<GameState>) =>
  UPGRADES.some((def) => nodeState(state, def.id) === 'affordable');
/** A customer bought something. Money from the dealer (e.g. junk) doesn't count. */
export const madeSale = (state: Readonly<GameState>) =>
  Object.values(state.priceBook).some((page) => (page.sold ?? 0) > 0);
const sawBook = (state: Readonly<GameState>) =>
  state.onboarding.seen.includes('collections');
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
    touchText:
      'Walk with the stick: put your thumb on the left side of the screen and slide it.',
    run: 'keys',
    when: () => true,
    done: (_s, f) => f.moved === true,
  },
  {
    id: 'run-signal',
    screen: 'Run',
    text: 'This is your signal bar. The closer you are to something buried, the more it fills. When it turns gold, you can dig!',
    anchor: 'meter',
    side: 'above',
    guided: true,
    ok: true,
    // First run only: the clock is held then, and old saves don't get it.
    when: (s, f) => !ranOnce(s) && f.moved === true,
    done: (s, f) => ranOnce(s) || f.screen === 'Dig',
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
    touchText: "You're right on top of it! Tap Dig to dig.",
    run: 'space',
    when: (_s, f) => f.canDig === true,
    done: (_s, f) => f.screen === 'Dig',
  },
  {
    id: 'dig-miss',
    screen: 'Dig',
    text: 'Missed! The item got damaged, so it will sell for less. Wait until the needle is on the gold.',
    run: 'target',
    autoMs: 4_000,
    when: (_s, f) => (f.misses ?? 0) > 0,
    done: (_s, f) => f.screen === 'Run' && (f.bagItems ?? 0) > 0,
  },
  {
    id: 'dig-needle',
    screen: 'Dig',
    text: 'Press Space when the needle is on the gold. Each miss damages the item.',
    touchText:
      'Tap when the needle is on the gold. Each miss damages the item.',
    run: 'target',
    when: () => true,
    done: (_s, f) => (f.hits ?? 0) > 0,
  },
  {
    id: 'run-head-back',
    screen: 'Run',
    text: 'Nice find! Keep looking until time runs out, or press End run to take it home.',
    anchor: 'end',
    side: 'below',
    ok: true,
    when: (_s, f) => (f.bagItems ?? 0) > 0,
    done: (s) => ranOnce(s),
  },
  // --- The first shop day ---
  {
    id: 'rarity',
    screen: 'Shop',
    text: 'Your finds are in storage. Their colour is their rarity: the rarer, the more they sell for.',
    anchor: 'storage',
    over: 'item',
    guided: true,
    ok: true,
    rarities: true,
    when: (s, f) => ranOnce(s) && !f.busy && s.backroom.length > 0,
  },
  {
    id: 'junk',
    screen: 'Shop',
    text: "Bottle caps, nails and other trash are junk: worth only a dollar or so, so don't waste a shelf on them. Press Sell junk and the dealer buys all of it at once.",
    anchor: 'junk',
    side: 'above',
    guided: true,
    ok: true,
    // Before the first shelf is filled, so none is wasted on it.
    when: (s, f) => ranOnce(s) && !f.busy && junkSale(s.backroom).count > 0,
    done: (_s, f) => f.soldJunk === true,
  },
  {
    id: 'place-item',
    screen: 'Shop',
    text: 'Drag it onto a shelf to put it up for sale.',
    touchText: 'Hold it, then drag it onto a shelf to put it up for sale.',
    anchor: 'storage',
    also: ['shelves', 'item'],
    drag: { from: 'item-icon', to: 'free-shelf' },
    over: 'today',
    narrow: true,
    guided: true,
    when: (s, f) => ranOnce(s) && !f.busy && s.backroom.length > 0,
    done: (s) => stocked(s) || opened(s),
  },
  // --- The rest of the shop: before the "later" lessons, so none can push them out ---
  {
    id: 'collections',
    screen: 'Shop',
    text: 'This is your collections book. It keeps every kind of item you find. Complete a set for a lasting bonus, like a bigger bag. Click it to look inside.',
    touchText:
      'This is your collections book. It keeps every kind of item you find. Complete a set for a lasting bonus, like a bigger bag. Tap it to look inside.',
    anchor: 'book',
    guided: true,
    ok: true,
    when: afterHours,
    done: (_s, f) => f.screen === 'Book',
  },
  {
    id: 'calendar',
    screen: 'Shop',
    text: "Some days are special, like a festival or low tide. Click the calendar to see what's coming and plan for it. Today's event shows under the day.",
    touchText:
      "Some days are special, like a festival or low tide. Tap the calendar to see what's coming and plan for it. Today's event shows under the day.",
    anchor: 'calendar',
    side: 'below', // clear of today's event, next to it
    guided: true,
    ok: true,
    // Right after the book. Opening it before then doesn't count as seen.
    when: (s, f) => !f.busy && sawBook(s),
    done: (s, f) => sawBook(s) && f.calendar === true,
  },
  {
    id: 'board',
    screen: 'Shop',
    later: true,
    text: 'This is the notice board. Each day it offers a goal: reach it for a point toward a perk that lasts forever. Its Perks page shows what your goals have earned. Click it to see.',
    touchText:
      'This is the notice board. Each day it offers a goal: reach it for a point toward a perk that lasts forever. Its Perks page shows what your goals have earned. Tap it to see.',
    anchor: 'board',
    side: 'below',
    guided: true,
    // Once the first day's lessons are over, while a goal waits on it (E9).
    when: (s, f) => !f.busy && madeSale(s) && offeredGoal(s) !== null,
    done: (_s, f) => f.board === true,
  },
  {
    id: 'rare-hidden',
    screen: 'Shop',
    later: true,
    lesson: 'rare',
    text: "You can't see this item's value: you find out what it's worth. Put it on a shelf and try different prices.",
    anchor: 'item',
    side: 'above',
    ok: true,
    when: (_s, f) => !f.busy && f.selected?.hidden === true,
  },
  {
    id: 'rare-price',
    screen: 'Shop',
    later: true,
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
    later: true,
    lesson: 'rare',
    text: "Want help? The Price Guide skills teach each rarity's values. Its Call an Expert skill lets you pay an expert to tell you an item's exact value while it's in storage.",
    anchor: 'skills',
    side: 'below',
    ok: true,
    when: (_s, f) => !f.busy && f.selected?.hidden === true,
  },
  {
    id: 'damaged',
    screen: 'Shop',
    later: true,
    text: "This item is damaged, so it's worth less. The fewer misses when you dig, the better its condition and its price.",
    anchor: 'item',
    side: 'above',
    ok: true,
    when: (s, f) => !f.busy && f.selected?.damaged === true && madeSale(s),
  },
  {
    id: 'set-price',
    screen: 'Shop',
    text: 'You choose the price. Bargain sells fast, Fair is a good start, High may not sell. Or type your own.',
    touchText:
      'You choose the price. Bargain sells fast, Fair is a good start, High may not sell. Or tap the price to type your own.',
    anchor: 'item',
    over: 'today',
    narrow: true,
    guided: true,
    keyboard: true,
    ok: true,
    when: (_s, f) =>
      !f.busy && f.selected?.onShelf === true && !f.selected.hidden,
    done: opened,
  },
  {
    id: 'open-shop',
    screen: 'Shop',
    text: 'Add more items, or open the shop!',
    anchor: 'open',
    also: ['storage', 'shelves', 'item'],
    guided: true,
    side: 'above',
    keyboard: true,
    when: (s, f) => !f.busy && pricedSlots(s as GameState).length > 0,
    done: opened,
  },
  {
    id: 'reaction',
    screen: 'Shop',
    text: 'Customers look at the price and say what they think. Happy with it? They may buy. Too pricey? Lower it, also while they are in.',
    anchor: 'reactions',
    side: 'below',
    guided: true,
    pauses: true,
    ok: true,
    when: (_s, f) => f.open === true && f.reacted === true,
    done: (s, f) => afterHours(s, f),
  },
  {
    id: 'first-sale',
    screen: 'Shop',
    text: "You did it: your first sale! That's the whole job: find, price, sell, and buy better gear. We'll show you new things as they come up.",
    centre: true,
    guided: true,
    pauses: true,
    ok: true,
    when: (s, f) => (!f.busy || f.open === true) && madeSale(s),
    done: (s, f) => s.stats.runs > 1 && f.screen === 'Run',
  },
  {
    id: 'customers',
    screen: 'Shop',
    text: 'Three kinds of customers come in, and they like different things:',
    centre: true,
    guided: true,
    pauses: true,
    ok: true,
    customers: true,
    when: (_s, f) =>
      f.open === true && (f.visitors ?? 0) >= CUSTOMERS_LESSON_AFTER,
  },
  {
    id: 'restock',
    screen: 'Shop',
    text: 'You can restock while customers are in: drag an item from storage onto a free shelf.',
    touchText:
      'You can restock while customers are in: hold an item in storage, then drag it onto a free shelf.',
    autoMs: 12_000,
    anchor: 'storage',
    side: 'above',
    ok: true,
    when: (s, f) =>
      f.open === true &&
      f.reacted === true &&
      s.backroom.length > 0 &&
      s.displaySlots.includes(null),
  },
  {
    id: 'no-sale',
    screen: 'Shop',
    text: "It didn't sell. Lower its price, then try again after the next run.",
    anchor: 'shelves',
    side: 'below',
    ok: true,
    when: (s, f) => afterHours(s, f) && stocked(s) && !madeSale(s),
    done: (s) => madeSale(s),
  },
  // --- Spending it ---
  {
    id: 'skill-tree',
    screen: 'Shop',
    later: true,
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
    touchText:
      'Tap an upgrade to see what it does. Tap a bright one again to buy it.',
    when: canBuyUpgrade,
    done: boughtUpgrade,
    ok: true,
  },
  // --- The rest of the game, one thing at a time ---
  {
    id: 'map-unlocks',
    screen: 'LocationSelect',
    text: 'New places hide better finds. They cost money, and some need a better detector. Click one to see.',
    touchText:
      'New places hide better finds. They cost money, and some need a better detector. Tap one to see.',
    ok: true,
    when: ranOnce,
  },
  {
    id: 'detectors',
    screen: 'Shop',
    later: true,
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
  /** Looks up its Spanish text (src/i18n/content/hints.es.ts). */
  id: string;
  text: string;
  done: (state: Readonly<GameState>, facts: HintFacts) => boolean;
}[] = [
  {
    id: 'find',
    text: 'Find something',
    done: (s, f) =>
      ranOnce(s) ||
      f.screen === 'Dig' ||
      f.canDig === true ||
      (f.bagItems ?? 0) > 0,
  },
  {
    id: 'dig',
    text: 'Dig it up',
    done: (s, f) => ranOnce(s) || (f.bagItems ?? 0) > 0,
  },
  { id: 'back', text: 'Go back to the shop', done: ranOnce },
  {
    id: 'shelf',
    text: 'Put it on a shelf',
    done: (s) => stocked(s) || opened(s),
  },
  { id: 'open', text: 'Open the shop', done: opened },
  { id: 'sell', text: 'Sell it', done: (s) => madeSale(s) },
];
