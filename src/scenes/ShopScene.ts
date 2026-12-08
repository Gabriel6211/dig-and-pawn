import Phaser from 'phaser';
import { itemName } from '../i18n/content';
import { t, type PlainKey } from '../i18n';
import { eventEffect, eventName } from '../i18n/content';
import { playMusic, playSfx } from '../audio/audio';
import { SHOP_FAST_FORWARD } from '../data/balance';
import { SHOP_MUSIC } from '../data/sounds';
import {
  canCallExpert,
  estimateFor,
  expertAppraise,
  expertFee,
} from '../systems/appraisal';
import {
  dealerPrice,
  junkSale,
  sellAllJunk,
  sellToDealer,
} from '../systems/dealer';
import { calendarDays, todaysEvent } from '../systems/dailyEvents';
import { gameStore } from '../systems/gameStore';
import { createRng } from '../systems/rng';
import {
  acceptedGoal,
  answerGoal,
  ensureTodaysGoal,
  GOAL_PERK,
  goalProgressText,
  goalResult,
  goalText,
  isGoalDone,
  offeredGoal,
  perkName,
} from '../systems/shopGoals';
import { moneyChangeText } from '../systems/juice';
import type { DisplayedItem } from '../systems/state';
import { totalVisitors } from '../systems/dayReport';
import type { HintFacts } from '../systems/onboarding';
import {
  isValueKnown,
  priceGuide,
  notebookLines,
  notebookVerdict,
  quickPrices,
  type Reaction,
  verdictText,
  type QuickPrice,
} from '../systems/pricing';
import { backroomOrder } from '../systems/shop';
import {
  canOpenShop,
  moveShelfItem,
  placeOnShelf,
  pricedSlots,
  removeFromShelf,
  setShelfPrice,
  shelfCountersLine,
  swapOntoShelf,
  type Visit,
} from '../systems/shop';
import { bestFinds, hasShopDecor } from '../systems/collection';
import { iconCentre } from '../art/iconBounds';
import { getModifiers } from '../systems/upgrades';
import { RARITIES, type ItemInstance, type Rarity } from '../types/items';
import { formatTime } from '../systems/run';
import { makeClickable } from '../ui/clickable';
import { HOLD_MS, swipeRow, touchDragKind } from '../ui/gestures';
import { openNumberPad } from '../ui/numberPad';
import { TapPeek } from '../ui/tapPeek';
import { Button, drawPixelIcon } from '../ui/Button';
import { DAILY_EVENT_ICONS } from '../ui/dailyEventIcons';
import {
  type PixelIcon,
  pixelFrame,
  SHOP_ICONS,
  SHOP_THEME,
} from '../ui/shopTheme';
import { CASE_H, CASE_W, DisplayCase } from './DisplayCase';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { conditionText } from '../ui/conditionText';
import { ITEM_SLOT_SIZE, ItemSlot, itemSlotScale } from '../ui/itemArt';
import { itemDefOf } from '../ui/itemCard';
import { claimKey, Menu } from '../ui/Menu';
import { drawTicket, PAPER, TIP_WEIGHT } from '../ui/menuStyle';
import {
  mockupFontScale,
  bodyFontFor,
  PIXEL_FONT_BOLD,
  PIXEL_FONT_SIZE,
  pixelFontSize,
  PIXEL_FONT,
  TEXT_HEIGHT,
} from '../ui/pixelFont';
import {
  type Edges,
  MIN_HEIGHT,
  MIN_WIDTH,
  px,
  safeArea,
  shopSpriteScale,
  uiScale,
} from './layout';
import { onLayout } from './resize';
import { ShopTabs } from './shopTabs';
import {
  rowAtThumb,
  scrollThumb,
  type StorageGridLayout,
  storageGridLayout,
} from './storageGrid';
import { captureBackdrop } from './backdrop';
import { CalendarPanel } from './CalendarPanel';
import { Lectern } from './Lectern';
import { CALENDAR_HEIGHT, WallCalendar } from './WallCalendar';
import { BOARD_HEIGHT, GoalBoard } from './GoalBoard';
import { type ShopProp, wallPropScale } from './ShopProp';
import { GoalPanel } from './GoalPanel';
import { type FromBook, SceneKey } from './sceneKeys';
import { createPauseButton } from '../ui/pauseButton';
import { usingTouch } from '../ui/touch';
import { togglePause } from './PauseScene';
import { DayReportPanel } from './DayReportPanel';
import { floatAway } from './effects';
import { REACTION_COLORS, REACTION_INK, ShopCustomers } from './ShopCustomers';
import { ShopRoom } from './ShopRoom';
import { GlassCabinet } from './GlassCabinet';
import { drawShopUpgrades } from './shopUpgradeDecor';
import { fadeIn, fadeTo } from './transition';

/**
 * The price bonus (Velvet Displays and other set rewards, P10): the price notebook's dollars, its verdicts
 * and the quick prices all follow what customers feel an item is worth.
 */
function priceTolerance(): number {
  return getModifiers(gameStore.get()).priceTolerance;
}

// Everything is in design pixels of the 960x540 safe area. The scene scales
// them by its UI scale k with this.p() (see uiScale in layout.ts), so the shop
// fills big windows. 1-2 px lines and borders are not scaled.

// The shop floor (art and layout in ShopRoom.ts): the counter on the left, a
// display case per shelf along the back wall, customers come in at the door.
/** The shelf tooltip's row, on the floor in front of the cases. */
const TIP_Y = 252;
const FEET_Y = 274;
/** Under the PAWN SHOP sign, which is drawn over it. */
const BUBBLE_Y = 66;
/** The lectern, against the wall left of the counter: its base's middle. */
const LECTERN = { x: 31, y: 232 };
/**
 * Calendar (P8), clock and goal board (E9) in one row on the wall, centred on
 * y (owner's layout: calendar left, clock middle, board right). Below the
 * day's event strip, which ends at y 69 and grows with its text; the board
 * ends before the first case even with all six built (x 214).
 */
const WALL_ROW = { y: 104, calendarX: 58, boardX: 170 };
/** The cases' top (brief §3: y 164 at 1600 wide). */
const CASES_TOP = 98.4;
/** Case centres are this far apart, centred on the screen (brief: 4 cases). */
const CASE_SPACING = 114;
const CASES_CENTRE_X = 480;
/** Cases stay between the counter and the door. */
const CASES_LEFT = 214;
const CASES_RIGHT = 790;
/** The floor hint ribbon (brief §3), centred on the shop. */
const RIBBON = { y: 248, height: 23 };
// HUD (brief §2), the mockup's numbers x 0.6: money/day plaque top left,
// PAWN SHOP sign top centre, Skill tree / Detector / pause top right.
/** Plaque: left 20, top 18, height 60; money box 40 tall. Sizes (…Size) are the mockup's CSS px. */
const PLAQUE = {
  x: 12,
  y: 10.8,
  height: 36,
  padLeft: 8.4,
  coinPixel: 2.4,
  coinGap: 7.2,
  moneyBoxHeight: 24,
  moneyPadX: 7.2,
  moneySize: 32,
  padRight: 10.8,
  sunPixel: 1.8,
  sunGap: 6,
  daySize: 24,
  // Today's event (P8), a strip hanging under the plaque.
  eventGap: 4,
  eventHeight: 18,
};
/** Sign: 300x60 at left 650 top 32, chains from the top edge; text 34 bold, 3 spacing. */
const SIGN = {
  x: 390,
  y: 19.2,
  width: 180,
  height: 36,
  // Far above the safe area, so tall windows still reach the screen's edge.
  chainTop: -4 * MIN_HEIGHT,
  size: 34,
  spacing: 1.8,
};
/** Buttons: 52 tall at top 20, 14 apart, 20 from the right; padding 16, icon 24 + 10, text 20. */
const HUD_BUTTON = {
  y: 12,
  height: 31.2,
  gap: 8.4,
  right: 12,
  padX: 9.6,
  iconPixel: 1.8,
  iconGap: 6,
  size: 20,
};
/** Extra Shelf can take the shop to this many shelves (3 + 3 levels). */
const MAX_SHELVES = 6;
/** The shelf tooltip stays this far from the safe area's edges (design px). */
const TIP_MARGIN = 24;

// The tray under the shop (redesign brief §1, at 0.6 of its 1600x900): the
// scene ends at y 282 with a dark and a gold line, then three framed panels,
// 12 px from the edges and each other: Storage, Item, Today.
const SCENE_BOTTOM = 282;
const TRAY_Y = 298;
const TRAY_HEIGHT = 230;
const STORAGE_PANEL = { x: 12, y: TRAY_Y, width: 336, height: TRAY_HEIGHT };
const ITEM_PANEL = { x: 360, y: TRAY_Y, width: 336, height: TRAY_HEIGHT };
const TODAY_PANEL = { x: 708, y: TRAY_Y, width: 240, height: TRAY_HEIGHT };
/** Space between a panel's frame and what's inside it. */
const PANEL_PAD = 12;

// The backroom grid: up to 7 x 3 slots in this area, fewer where the icons
// need bigger slots to be drawn at 2x or 3x (storageGridLayout).
const GRID_X = STORAGE_PANEL.x + PANEL_PAD;
const GRID_Y = TRAY_Y + 64;
const GRID_AREA = { width: STORAGE_PANEL.width - 2 * PANEL_PAD, height: 134 };
/** The scroll bar, in the panel's padding right of the grid (design px). */
const SCROLL_BAR = { x: GRID_X + GRID_AREA.width + 3, width: 4, hit: 10 };
/** The rarity filter chips' row, above the grid. */
const CHIPS_Y = TRAY_Y + 36;
/**
 * The footer under the grid: hint and Sell junk. Its 18 px row ends ~10 px
 * above the panel's bottom (the mockup's 16 px padding x 0.6).
 */
const FOOTER_Y = TRAY_Y + 202;
/** The row of text at the top of each panel ("STORAGE", the item's name). */
const HEADER_Y = TRAY_Y + 10;

// The selected item's panel.
const PANEL_X = ITEM_PANEL.x + PANEL_PAD;
const PANEL_WIDTH = ITEM_PANEL.width - 2 * PANEL_PAD;
const QUICK_LABELS = {
  bargain: 'shop.quick.bargain',
  fair: 'shop.quick.fair',
  high: 'shop.quick.high',
} as const satisfies Record<QuickPrice, PlainKey>;
/** Digits the price box takes (MAX_PRICE has 5). */
const MAX_DIGITS = 5;

/** The Today panel's two big buttons (brief §4c): centre x, width, height. */
const TODAY_X = TODAY_PANEL.x + TODAY_PANEL.width / 2;
const TODAY_WIDTH = TODAY_PANEL.width - 2 * PANEL_PAD;
const TODAY_BUTTON_HEIGHT = 82;
const OPEN_Y = TRAY_Y + 34 + TODAY_BUTTON_HEIGHT / 2;
/** Close shop: the red of the Sell now button's family. */
const CLOSE_FILL = 0xa22633;
/** How long Close shop waits for the second press. */
const CLOSE_ASK_MS = 4_000;
const GO_Y = OPEN_Y + TODAY_BUTTON_HEIGHT + 8;

// The item inspector (brief §4b), inside the Item panel.
const INSPECT = {
  frame: { x: PANEL_X, y: TRAY_Y + 11, size: 96 },
  /** The column right of the frame: name, rarity, condition, value. */
  infoX: PANEL_X + 108,
  infoWidth: PANEL_WIDTH - 108,
  /** The two boxes at the bottom: Display in shop, Sell to dealer. */
  boxY: TRAY_Y + 117,
  boxHeight: 102,
  boxWidth: (PANEL_WIDTH - 6) / 2,
};

/**
 * Key events this scene already acted on. Phaser can deliver the same event
 * more than once when keys arrive within one frame (see ui/Menu.ts); without
 * this, typing "105" quickly gave "$11010".
 */
const handledEvents = new WeakSet<KeyboardEvent>();

/**
 * The storage rarity filter (brief §4a). Kept outside the scene so the choice
 * is remembered every time you come back to the shop (until the page is
 * reloaded). The sort is in GameState.settings, so it survives a reload.
 */
let rarityFilter: Rarity | null = null;

type Selection =
  { kind: 'backroom'; index: number } | { kind: 'shelf'; slot: number };

/** What survives a restart to rebuild the shop at a new window size. */
interface KeptState {
  selection: Selection;
  scrollRow: number;
  status: string;
}

/**
 * The pawn shop (C8). Up top, the shop floor: shelves with your prices, where
 * customers walk in during the shop day. Below, the backroom (run finds) and
 * the selected item's panel: put it on a shelf, sell it to the dealer, or
 * set a shelf item's price.
 *
 * You never see an item's real value. Customers react to your price ("What a
 * steal!", "Way too pricey!") and the notebook remembers it; see
 * systems/pricing.ts. Rules live in systems/shop.ts and systems/dealer.ts.
 *
 * Keys: arrows move the selection (Up from the backroom's top row reaches the
 * shelves), digits type a shelf item's price, Enter sets it and Esc cancels;
 * Tab moves between the buttons and Enter/Space presses one.
 */
export class ShopScene extends Phaser.Scene {
  /** UI scale (see uiScale in layout.ts), fixed until the scene restarts. */
  private k = 1;
  /** The window changed size while customers were in; rebuild when they leave. */
  private relayoutPending = false;
  private selection: Selection = { kind: 'backroom', index: 0 };
  /** The first backroom row shown, when there are more rows than fit. */
  private scrollRow = 0;
  /** The price being typed for the selected shelf, or null when not typing. */
  private draft: string | null = null;
  /** The last thing that happened, shown under the backroom. */
  private status = '';
  /** The end-of-day report, while it's on screen. */
  private reportPanel: DayReportPanel | null = null;
  /** A customer has reacted to a price since the shop opened (R2). */
  private reacted = false;
  /** The tutorial holds the customers (R2). */
  private hintPaused = false;
  /** The calendar (P8), while it's open. */
  private calendarPanel: CalendarPanel | null = null;
  /** Today's goal from the notice board (E9), while it's open. */
  private goalPanel: GoalPanel | null = null;
  /** The backroom, newest finds first: what the grid shows. */
  private items: ItemInstance[] = [];

  private content!: Phaser.GameObjects.Container;
  /** Drawing layers on the floor: customers, then every floor text on top. */
  private actors!: Phaser.GameObjects.Container;
  private floorText!: Phaser.GameObjects.Container;
  private room!: ShopRoom;
  /** One display case per shelf, plus a locked one while more can be bought. */
  private cases: DisplayCase[] = [];
  /** How many shelves the cases were built for (see redraw). */
  private builtShelves = 0;
  /** A restart is queued; nothing more to draw until it happens. */
  private restarting = false;
  private backroomIcons: Phaser.GameObjects.Image[] = [];
  /** Storage slot backgrounds, rarity borders and bars (brief §4a). */
  private slotGraphics!: Phaser.GameObjects.Graphics;
  /** How many storage slots fit, and how big, at this UI scale. */
  private gridLayout!: StorageGridLayout;
  /** The storage scroll bar, shown when there are more rows than fit. */
  private scrollBar!: Phaser.GameObjects.Graphics;
  private storageCount!: Phaser.GameObjects.BitmapText;
  private emptyText!: Phaser.GameObjects.BitmapText;
  private filterChips: { rarity: Rarity | null; button: Button }[] = [];
  // HUD (brief §2).
  private hud!: Phaser.GameObjects.Graphics;
  private moneyText!: Phaser.GameObjects.BitmapText;
  /** The money the plaque last showed; undefined until it first draws (A10). */
  private shownMoney: number | undefined;
  private dayText!: Phaser.GameObjects.BitmapText;
  private eventText!: Phaser.GameObjects.BitmapText;
  private hudButtons: Button[] = [];
  /** Opened by the closing book: no fade in. */
  private underBook = false;
  /** Opens the collections book (P6). */
  private lectern!: Lectern;
  /** Opens the calendar (P8). */
  private wallCalendar!: WallCalendar;
  private goalBoard!: GoalBoard;
  private goButton!: Button;
  /** In its place while customers are in. */
  private closeButton!: Button;
  /** Close shop was pressed once with things still to sell. */
  private closeAsked = false;
  /** Sell junk was pressed on this visit (R2). */
  private soldJunk = false;
  private shelvesStocked!: Phaser.GameObjects.BitmapText;
  // The floor hint ribbon (brief §3).
  private ribbon!: Phaser.GameObjects.Graphics;
  private ribbonText!: Phaser.GameObjects.BitmapText;
  // The item inspector (brief §4b).
  private inspector!: Phaser.GameObjects.Graphics;
  private inspectImage!: Phaser.GameObjects.Image;
  private nameText!: Phaser.GameObjects.BitmapText;
  private rarityText!: Phaser.GameObjects.BitmapText;
  /** "Last sold $42", right of the rarity chip, once that kind has sold (E11). */
  private lastSoldText!: Phaser.GameObjects.BitmapText;
  private conditionText!: Phaser.GameObjects.BitmapText;
  private valueText!: Phaser.GameObjects.BitmapText;
  private inspectLabels: Phaser.GameObjects.BitmapText[] = [];
  private displayLabel!: Phaser.GameObjects.BitmapText;
  private sellLabel!: Phaser.GameObjects.BitmapText;
  private noteText!: Phaser.GameObjects.BitmapText;
  private dealerText!: Phaser.GameObjects.BitmapText;
  private dealerSub!: Phaser.GameObjects.BitmapText;
  private nothingText!: Phaser.GameObjects.BitmapText;
  private priceText!: Phaser.GameObjects.BitmapText;
  private shelfButtons: Button[] = [];
  private quickButtons: Record<QuickPrice, Button> | null = null;
  /** The item being dragged towards a shelf, if any. */
  private dragging: ItemInstance | null = null;
  /** The shelf it was picked up from, or null when it comes from storage. */
  private dragFromShelf: number | null = null;
  private dragGhost!: ItemSlot;
  private backroomButtons: Button[] = [];
  private dealerButton!: Button;
  /** "Appraise: $X" (E5): shown for a backroom item whose value is hidden. */
  private appraiseButton!: Button;
  private junkButton!: Button;
  private openButton!: Button;
  private sortButton!: Button;
  private toShelfButton!: Button;
  private priceZone!: Phaser.GameObjects.Zone;
  /** One line on the shop floor saying what's going on (open, closed, what to do). */
  /** The shelf under the mouse, for the looks/passes tooltip (E3). */
  private hoveredShelf: number | null = null;
  /** Touch: a tap on a shelf shows its looks and passes, like hover (M3). */
  private shelfPeek!: TapPeek<number>;
  /** Touch: a swipe on storage scrolls it (M3); where it started. */
  private swipe: { startRow: number; startY: number } | null = null;
  /** performance.now() when storage was last pressed, to tell a hold. */
  private pressedAt = 0;
  /** Touch: picks a held storage item up (window.setTimeout id). */
  private holdTimer = 0;
  /** Closes the phone's number pad, while it's open for a price (M3). */
  private closePad: (() => void) | null = null;
  private shelfTip!: Phaser.GameObjects.BitmapText;
  private shelfTipBox!: Phaser.GameObjects.Graphics;
  private customers!: ShopCustomers;
  /** Phone tabs (M4): Floor, Storage, Today; inactive on desktop. */
  private tabs!: ShopTabs;

  constructor() {
    super(SceneKey.Shop);
  }

  /**
   * Phaser reuses this object every time the shop opens, so reset here.
   * `kept` is passed when the scene restarts to fit a new window size.
   */
  init(kept?: Partial<KeptState & FromBook>): void {
    this.underBook = kept?.fromBook ?? false;
    this.shownMoney = undefined;
    this.selection = kept?.selection ?? { kind: 'backroom', index: 0 };
    this.scrollRow = kept?.scrollRow ?? 0;
    this.draft = null;
    this.status = kept?.status ?? '';
    this.relayoutPending = false;
    this.reacted = false;
    this.soldJunk = false;
    this.closeAsked = false;
    this.hintPaused = false;
    this.reportPanel = null;
    this.calendarPanel = null;
    this.goalPanel = null;
    this.hoveredShelf = null;
    this.swipe = null;
    this.closePad = null;
    this.cases = [];
    this.builtShelves = 0;
    this.restarting = false;
    this.backroomIcons = [];
    this.filterChips = [];
    this.hudButtons = [];
    this.inspectLabels = [];
    this.shelfButtons = [];
    this.quickButtons = null;
    this.dragging = null;
    this.dragFromShelf = null;
    this.backroomButtons = [];
  }

  create(): void {
    this.k = uiScale(this.scale.width, this.scale.height);
    // The HUD overlay starts the first time we reach the shop and then stays
    // running on top of every scene that follows.
    if (!this.scene.isActive(SceneKey.UI)) this.scene.launch(SceneKey.UI);
    if (!this.scene.isActive(SceneKey.Hint)) this.scene.launch(SceneKey.Hint);
    playMusic(SHOP_MUSIC);
    // Fast-forward changes these; a new visit starts at normal speed.
    this.time.timeScale = 1;
    this.tweens.timeScale = 1;

    this.cameras.main.setBackgroundColor(SHOP_THEME.tray);
    this.content = this.add.container();
    this.shelfPeek = new TapPeek(this, (slot) => {
      this.hoveredShelf = slot;
      this.drawShelfTip();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.clearTimeout(this.holdTimer);
      this.closePad?.();
    });
    this.gridLayout = storageGridLayout(
      this.k,
      this.p(GRID_AREA.width),
      this.p(GRID_AREA.height),
    );
    this.createFloor();
    this.createTray();
    this.createBackroom();
    this.createPanel();
    // A drag starts only after the mouse moves a few pixels, so a plain
    // click still just selects. The ghost is the item following the mouse.
    this.input.dragDistanceThreshold = this.p(8);
    this.dragGhost = this.itemSlot(0, 0);
    this.content.add(this.dragGhost);

    // The scene's own keys first, so a typed price's Enter can be claimed
    // before the Menu would press a button with it.
    this.createControls();
    // Today's shop goal (E9), picked once a day from what's in stock.
    gameStore.update((state) => {
      ensureTodaysGoal(state, createRng(Date.now() >>> 0));
    });
    this.createToday();
    this.createHud();
    new Menu(
      this,
      [
        ...this.hudButtons,
        this.wallCalendar,
        this.goalBoard,
        this.lectern,
        this.sortButton,
        ...this.filterChips.map((chip) => chip.button),
        this.appraiseButton,
        ...this.backroomButtons,
        ...this.shelfButtons,
        ...Object.values(this.quickButtons ?? {}),
        this.junkButton,
        this.openButton,
        this.goButton,
        this.closeButton,
      ],
      { arrowKeys: false },
    );

    this.customers = new ShopCustomers(
      this,
      {
        content: this.actors,
        overlay: this.floorText,
        k: this.k,
        shelfX: (slot) => this.shelfX(slot),
        doorX: this.room.doorX,
        doorY: this.room.doorY,
        feetY: this.p(FEET_Y),
        bubbleY: this.p(BUBBLE_Y),
      },
      (visit) => this.onVisit(visit),
    );
    // Left while the tutorial held them (Quit): nothing stays stopped.
    this.customers.setPaused(false);

    // Redraw on every change: sales, customers, and the F9 debug panel.
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    onLayout(this, (width, height) => {
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        // A new UI scale needs every box rebuilt at the new size. Not while
        // customers are in, though: that would cut their visits short.
        this.relayoutPending = true;
        if (this.restartIfIdle()) return;
      }
      // Usually 1. While customers are in (no rebuild), the shop is stretched
      // to the new window instead, so nothing is cut off until it closes.
      const k = uiScale(width, height);
      const fit = k / this.k;
      const safe = safeArea(width, height, k);
      this.content.setPosition(safe.x, safe.y).setScale(fit);
      this.room.layout(width / fit, safe.x / fit, safe.y / fit);
    });
    // After the layout above, so the phone tabs (M4) see where it put things.
    this.tabs = new ShopTabs(this, {
      origin: () => ({ x: this.content.x, y: this.content.y, k: this.k }),
      blocked: () => this.reportPanel !== null || this.calendarPanel !== null,
    });
    this.redraw();
    // A camera still black from an earlier fade out would stay black.
    if (this.underBook) this.cameras.main.resetFX();
    else fadeIn(this);
  }

  update(_time: number, delta: number): void {
    if (this.relayoutPending && this.restartIfIdle()) return;
    this.tabs.update();
    if (this.customers.update(delta)) {
      this.customers.setSpeed(1);
      const { report } = this.customers;
      const sold = { count: report.sales.length, earned: report.earned };
      this.status =
        report.tips > 0
          ? t('shop.status.closedTips', { ...sold, tips: report.tips })
          : t('shop.status.closed', sold);
      this.redraw();
      this.calendarPanel?.close();
      this.goalPanel?.close();
      report.goal = goalResult(gameStore.get());
      this.reportPanel = new DayReportPanel(
        this,
        this.content,
        gameStore.get().day,
        report,
        () => (this.reportPanel = null),
        this.k,
      );
    } else if (this.customers.isOpen) {
      this.updateOpenButton();
    }
  }

  /** For the tutorial's hints (R2). */
  hintFacts(): HintFacts {
    const item = this.selectedBackroomItem() ?? this.selectedShelfItem();
    return {
      screen: 'Shop',
      busy:
        this.customers.isOpen ||
        this.reportPanel !== null ||
        this.calendarPanel !== null ||
        this.goalPanel !== null,
      open:
        this.customers.isOpen &&
        this.calendarPanel === null &&
        this.goalPanel === null,
      reacted: this.reacted,
      soldJunk: this.soldJunk,
      visitors: totalVisitors(this.customers.report),
      calendar: this.calendarPanel !== null,
      board: this.goalPanel !== null,
      selected: item
        ? {
            onShelf: this.selection.kind === 'shelf',
            hidden: !isValueKnown(item, priceGuide(gameStore.get())),
            damaged: item.condition < 100,
          }
        : null,
    };
  }

  /** The tutorial (R2) holds the customers while it explains something. */
  hintPause(paused: boolean): void {
    if (paused === this.hintPaused) return;
    this.hintPaused = paused;
    this.customers.setPaused(paused);
  }

  /** Where a part of the shop is on screen, for hints to point at (R2). */
  hintAnchor(name: string): Edges | null {
    const at = (x: number, y: number, width: number, height: number) => ({
      left: this.content.x + x,
      top: this.content.y + y,
      right: this.content.x + x + width,
      bottom: this.content.y + y + height,
    });
    const panel = (r: typeof ITEM_PANEL) =>
      at(this.p(r.x), this.p(r.y), this.p(r.width), this.p(r.height));
    const button = (b: Button) =>
      at(b.x - b.width / 2, b.y - b.height / 2, b.width, b.height);
    // x/y is the middle of a prop's base.
    const prop = (o: ShopProp) =>
      at(o.x - o.width / 2, o.y - o.height, o.width, o.height);
    const [skills, detector, pause] = this.hudButtons;
    switch (name) {
      case 'storage':
        return panel(STORAGE_PANEL);
      case 'today':
        return panel(TODAY_PANEL);
      case 'item-icon': {
        // The first find, or anything whose price shows.
        const guide = priceGuide(gameStore.get());
        const at0 = this.items.findIndex((item) => isValueKnown(item, guide));
        const i = Math.max(0, at0) - this.scrollRow * this.columns;
        if (i < 0 || i >= this.visibleSlots) return null;
        const { x, y } = this.slotPosition(i);
        return at(x, y, this.gridSlot, this.gridSlot);
      }
      case 'reactions': {
        // The shelves and what customers say over them.
        const shelves = this.hintAnchor('shelves');
        const top = this.content.y + this.p(BUBBLE_Y - 14);
        return shelves && { ...shelves, top };
      }
      case 'free-shelf':
      case 'shelves': {
        const shelves = gameStore.get().displaySlots;
        const free = Math.max(0, shelves.indexOf(null));
        const [from, to] =
          name === 'shelves' ? [0, shelves.length - 1] : [free, free];
        const width = this.p(CASE_W * 0.6);
        const left = this.shelfX(from) - width / 2;
        const right = this.shelfX(to) + width / 2;
        return at(left, this.p(CASES_TOP), right - left, this.p(CASE_H * 0.6));
      }
      case 'item':
        return panel(ITEM_PANEL);
      case 'open':
        return button(this.openButton);
      case 'go':
        return button(this.goButton);
      case 'skills':
        return button(skills);
      case 'detector':
        return button(detector);
      case 'pause':
        return button(pause);
      case 'junk':
        return button(this.junkButton);
      case 'book':
        return prop(this.lectern);
      case 'calendar':
        return prop(this.wallCalendar);
      case 'board':
        return prop(this.goalBoard);
      default:
        return null;
    }
  }

  /** True while customers are in (R1: quitting warns). */
  get isOpen(): boolean {
    return this.customers.isOpen;
  }

  /**
   * Restarts the scene at the window's new UI scale, keeping the selection
   * and status, unless the shop day is on (customers still in) or its report
   * is up. Returns true if it restarted.
   */
  private restartIfIdle(): boolean {
    if (
      this.customers.isOpen ||
      this.reportPanel ||
      this.calendarPanel ||
      this.goalPanel
    ) {
      return false;
    }
    this.scene.restart(this.kept());
    return true;
  }

  private kept(): KeptState {
    return {
      selection: this.selection,
      scrollRow: this.scrollRow,
      status: this.status,
    };
  }

  // --- Building the screen ---------------------------------------------------

  /** A design length (960x540 pixels) at this scene's UI scale. */
  private p(length: number): number {
    return px(length, this.k);
  }

  /**
   * A text size whose capitals are `cap` design px tall (the mockup's sizes,
   * at 0.6), at this UI scale. The shop fonts are drawn smoothed, so any size
   * becomes m5x7 at the nearest whole-number scale (7 px capitals at 1x),
   * so every font pixel is the same size and strokes stay even.
   */
  private capSize(cap: number): number {
    return pixelFontSize(Math.max(1, Math.round((cap * this.k) / 7)));
  }

  /**
   * m5x7 bold for big text (2x and up: titles, prices, big buttons), like
   * the mockup's font-weight 700; regular for everything smaller.
   */
  private fontFor(size: number): string {
    return size >= pixelFontSize(2) ? PIXEL_FONT_BOLD : PIXEL_FONT;
  }

  /** Titles and big numbers: the item's name, money, big buttons. */
  private get fontPx(): number {
    return this.capSize(12);
  }

  /** Small capital labels ("CONDITION", "SELL TO DEALER"). */
  private get label(): { font: string; size: number; height: number } {
    return bodyFontFor(5.6 * this.k);
  }

  /** The same on the case plates and the door card, bold where it can be. */
  private get plateLabel(): { font: string; size: number; height: number } {
    const label = this.label;
    return label.font === PIXEL_FONT
      ? { ...label, font: PIXEL_FONT_BOLD }
      : label;
  }

  private get labelFont(): number {
    return this.label.size;
  }

  /** Panel headers ("STORAGE", "TODAY"), in bold. */
  private get headerFont(): number {
    const size = this.capSize(7.5);
    // Never smaller than the body text beside it (k 1.22 to 1.4).
    const height = (TEXT_HEIGHT * size) / PIXEL_FONT_SIZE;
    return height < this.body.height ? pixelFontSize(2) : size;
  }

  /**
   * Text on the shop floor (price tags, the sign) sits on the interior art,
   * so it grows with the art's whole-number scale, not k: at k 1.33 the art
   * is 1x and the text 2x, like at 1080p, so it still fits the plates.
   */
  private get floorFontPx(): number {
    return this.capSize(8.3);
  }

  /** How tall a line of text is, in game pixels. */
  private get textHeight(): number {
    return (TEXT_HEIGHT * this.fontPx) / PIXEL_FONT_SIZE;
  }

  /** Text at already-scaled game pixels. */
  private text(
    x: number,
    y: number,
    value = '',
    tint: number = COLORS.text,
    size = this.fontPx,
    font: string = this.fontFor(size),
  ): Phaser.GameObjects.BitmapText {
    const t = this.add.bitmapText(x, y, font, value, size).setTint(tint);
    this.content.add(t);
    return t;
  }

  /** An item slot's size in game pixels: the rarity frame at a whole-number scale. */
  private get slotSize(): number {
    return ITEM_SLOT_SIZE * itemSlotScale(this.k);
  }

  /** A storage slot's size in game pixels. */
  private get gridSlot(): number {
    return this.gridLayout.slot;
  }

  /** How big an item icon (24x24 art) is drawn in a storage slot: whole steps. */
  private get gridIconScale(): number {
    return this.gridLayout.iconScale;
  }

  /** Storage slots across and down. */
  private get columns(): number {
    return this.gridLayout.columns;
  }

  private get rows(): number {
    return this.gridLayout.rows;
  }

  /** Slots shown at once. */
  private get visibleSlots(): number {
    return this.columns * this.rows;
  }

  /** The storage grid in game pixels, centred across its area of the Storage panel. */
  private grid(): {
    x: number;
    y: number;
    gap: number;
    width: number;
    height: number;
  } {
    const { gap, width, height } = this.gridLayout;
    return {
      x: this.p(GRID_X) + Math.floor((this.p(GRID_AREA.width) - width) / 2),
      // Top-aligned under the chips: spare height goes below the grid.
      y: this.p(GRID_Y),
      gap,
      width,
      height,
    };
  }

  /** Top-left of visible backroom slot `i`, in game pixels. */
  private slotPosition(i: number): { x: number; y: number } {
    const { x, y, gap } = this.grid();
    const step = this.gridSlot + gap;
    return {
      x: x + (i % this.columns) * step,
      y: y + Math.floor(i / this.columns) * step,
    };
  }

  /** A framed item icon (A5) with its top-left at (x, y), at a whole-number scale. */
  private itemSlot(x: number, y: number): ItemSlot {
    const slot = new ItemSlot(this, x, y).setScale(itemSlotScale(this.k));
    this.content.add(slot);
    return slot;
  }

  /** The x of shelf `slot`'s centre, in game pixels. */
  private shelfX(slot: number): number {
    const count = this.caseCount;
    const width = CASE_W * 0.6;
    // 5 or 6 cases are packed closer so they fit between counter and door.
    const spacing = Math.min(
      CASE_SPACING,
      (CASES_RIGHT - CASES_LEFT - width) / Math.max(1, count - 1),
    );
    const span = (count - 1) * spacing + width;
    const centre = Math.min(
      CASES_RIGHT - span / 2,
      Math.max(CASES_LEFT + span / 2, CASES_CENTRE_X),
    );
    return this.p(centre + (slot - (count - 1) / 2) * spacing);
  }

  /** The cases on the floor: every shelf, plus a locked one if more can be bought. */
  private get caseCount(): number {
    const shelves = gameStore.get().displaySlots.length;
    return shelves < MAX_SHELVES ? shelves + 1 : shelves;
  }

  /** Small labels (brief §5): the font at 1x, in whole steps with the art. */
  private get smallFont(): number {
    // Body text: buttons, chips, notes (the mockup's 15-19 px).
    return this.capSize(6.6);
  }

  private get smallTextHeight(): number {
    return (TEXT_HEIGHT * this.smallFont) / PIXEL_FONT_SIZE;
  }

  /**
   * Sentences and button text in the tray and on the floor ribbon. The owner
   * found m5x7 at 1x too small at 1440x778 (k 1.44) and 2x too big, so this
   * also uses the in-between m5x7-mid there. Short labels, chips and the
   * floor plates keep the smaller sizes.
   */
  private get body(): { font: string; size: number; height: number } {
    return bodyFontFor(7 * this.k);
  }

  /** The y for body text beside a label, so their capitals end on one line. */
  private bodyBeside(y: number, labelSize: number): number {
    const labelHeight = (TEXT_HEIGHT * labelSize) / PIXEL_FONT_SIZE;
    return this.p(y) + labelHeight - this.body.height;
  }

  private createFloor(): void {
    const shelves = gameStore.get().displaySlots.length;
    this.builtShelves = shelves;
    // The wall, floor and furniture (A6); onLayout stretches the wall and floor.
    this.room = new ShopRoom(this, this.content, this.k, this.plateLabel);

    // The display cases (brief §3), at the mockup's size and place.
    const s = this.k;
    const itemScale = Math.max(1, Math.round((36 * s) / 24));
    for (let slot = 0; slot < this.caseCount; slot++) {
      const centre = this.shelfX(slot);
      const width = Math.round(CASE_W * 0.6 * s);
      const height = Math.round(CASE_H * 0.6 * s);
      const left = Math.round(centre - width / 2);
      const top = this.p(CASES_TOP);
      const box = new DisplayCase(
        this,
        left,
        top,
        s,
        this.plateLabel,
        this.floorFontPx,
        itemScale,
        this.shelfX(1) - this.shelfX(0) - this.p(4),
      );
      this.content.add(box);
      this.cases.push(box);
      const zone = this.add
        .zone(left, top, width, height)
        .setOrigin(0)
        .setInteractive({ dropZone: slot < shelves, draggable: slot < shelves })
        .setData('slot', slot);
      if (slot >= shelves) {
        // The locked case: more shelves come from the skill tree.
        makeClickable(zone, { onClick: () => this.openSkillTree() });
        box.setCase({ kind: 'locked' });
        this.content.add(zone);
        continue;
      }
      makeClickable(zone, {
        onClick: (pointer) => {
          // With a storage item selected, clicking an empty shelf puts it there.
          const empty = gameStore.get().displaySlots[slot] === null;
          if (empty && this.selectedBackroomItem()) this.toShelf(slot);
          else this.select({ kind: 'shelf', slot });
          // Touch: the same tap shows what hover shows (M3).
          this.shelfPeek.tap(pointer, slot);
        },
      });
      // Drag a shelf item onto another shelf to move it, or swap the two (E1).
      zone.on('dragstart', () => {
        const shelf = gameStore.get().displaySlots[slot];
        this.dragging = shelf?.item ?? null;
        this.dragFromShelf = shelf ? slot : null;
      });
      zone.on('drag', (pointer: Phaser.Input.Pointer) =>
        this.moveDragGhost(pointer),
      );
      zone.on(
        'drop',
        (_p: Phaser.Input.Pointer, target: Phaser.GameObjects.Zone) => {
          const to = target.getData('slot') as number | undefined;
          if (this.dragFromShelf !== null && to !== undefined) {
            this.moveShelf(this.dragFromShelf, to);
          }
        },
      );
      zone.on('dragend', () => {
        this.dragging = null;
        this.dragFromShelf = null;
        this.dragGhost.setItem(null);
      });
      zone.on('pointerover', (pointer: Phaser.Input.Pointer) => {
        if (!this.shelfPeek.hovers(pointer)) return;
        this.hoveredShelf = slot;
        this.drawShelfTip();
      });
      zone.on('pointerout', (pointer: Phaser.Input.Pointer) => {
        if (!this.shelfPeek.hovers(pointer)) return;
        if (this.hoveredShelf === slot) this.hoveredShelf = null;
        this.drawShelfTip();
      });
      this.content.add(this.shelfPeek.zone(zone));
    }

    // Shop upgrades (P3) over the cases and under the customers. Drawn once:
    // upgrades are bought on another screen, which rebuilds this one.
    const decor = this.add.graphics();
    this.content.add(decor);
    drawShopUpgrades(decor, gameStore.get(), {
      p: (length) => this.p(length),
      unit: shopSpriteScale(this.k),
      shelfXs: Array.from({ length: shelves }, (_, slot) => this.shelfX(slot)),
      caseTop: CASES_TOP,
      caseWidth: CASE_W * 0.6,
    });
    if (hasShopDecor(gameStore.get(), 'cabinet')) {
      const finds = bestFinds(gameStore.get());
      this.content.add(new GlassCabinet(this, this.k, finds));
    }

    // Layers above the cases: customers, then the floor's texts, so nothing
    // walks over a text or covers it.
    this.actors = this.add.container();
    this.floorText = this.add.container();
    this.lectern = new Lectern(this, this.p(LECTERN.x), this.p(LECTERN.y), {
      k: this.k,
      body: this.body,
      overlay: this.floorText,
      onOpen: () => this.openBook(),
    });
    // Props stand on their bottom middle: half their height below the row.
    const wallY = (artHeight: number) =>
      this.p(WALL_ROW.y) + Math.round((artHeight * wallPropScale(this.k)) / 2);
    this.wallCalendar = new WallCalendar(
      this,
      this.p(WALL_ROW.calendarX),
      wallY(CALENDAR_HEIGHT),
      {
        k: this.k,
        body: this.body,
        overlay: this.floorText,
        onOpen: () => this.openCalendar(),
      },
    );
    this.goalBoard = new GoalBoard(
      this,
      this.p(WALL_ROW.boardX),
      wallY(BOARD_HEIGHT),
      {
        k: this.k,
        body: this.body,
        overlay: this.floorText,
        onOpen: () => this.openGoal(),
      },
    );
    this.room.behindCounter.add([
      this.wallCalendar,
      this.goalBoard,
      this.lectern,
    ]);
    this.content.add([this.actors, this.floorText]);
    // The floor hint ribbon (brief §3): what's going on, on a dark bar.
    this.ribbon = this.add.graphics();
    this.ribbonText = this.add
      .bitmapText(0, 0, this.body.font, '', this.body.size)
      .setTint(SHOP_THEME.text);
    // The looks/passes tooltip (E3) uses the ribbon's row, below the cases,
    // and hides the ribbon while it's up.
    this.shelfTipBox = this.add.graphics().setVisible(false);
    this.shelfTip = this.add
      .bitmapText(0, this.p(TIP_Y), this.body.font, '', this.body.size)
      .setVisible(false);
    this.floorText.add([
      this.ribbon,
      this.ribbonText,
      this.shelfTipBox,
      this.shelfTip,
    ]);
  }

  /**
   * The HUD in the shop (brief §2): a wooden plaque with money and the day
   * (top left), the hanging PAWN SHOP sign (top centre), and Skill tree,
   * Detector and pause (top right), at the mockup's positions. Text is m5x7
   * at the whole-number scale nearest the mockup's size, bold where it's bold.
   * UIScene hides its own money and pause while the shop is up.
   */
  private createHud(): void {
    this.hud = this.add.graphics();
    this.content.add(this.hud);
    this.moneyText = this.text(
      0,
      0,
      '',
      SHOP_THEME.gold,
      pixelFontSize(mockupFontScale(PLAQUE.moneySize, this.k)),
      PIXEL_FONT_BOLD,
    );
    this.dayText = this.text(
      0,
      0,
      '',
      SHOP_THEME.text,
      pixelFontSize(mockupFontScale(PLAQUE.daySize, this.k)),
      PIXEL_FONT_BOLD,
    );

    const eventFont = this.body;
    this.eventText = this.text(
      0,
      0,
      '',
      SHOP_THEME.gold,
      eventFont.size,
      eventFont.font,
    );

    // The sign: wood on two gold chains from the top of the screen,
    // gold letters with a dark shadow (text-shadow 3px 3px 0 #2a120c).
    const g = this.add.graphics();
    const line = Math.max(2, this.p(2));
    const signTop = this.p(SIGN.y);
    const signH = this.p(SIGN.height);
    const chain = Math.max(2, this.p(2.4));
    const chainTop = this.p(SIGN.chainTop);
    g.fillStyle(0xc9a24a)
      .fillRect(this.p(SIGN.x + 36), chainTop, chain, signTop - chainTop)
      .fillRect(this.p(SIGN.x + 141.6), chainTop, chain, signTop - chainTop);
    pixelFrame(
      g,
      this.p(SIGN.x),
      signTop,
      this.p(SIGN.width),
      signH,
      SHOP_THEME.wood,
      line,
    );
    this.content.add(g);
    const signScale = mockupFontScale(SIGN.size, this.k);
    const signSize = pixelFontSize(signScale);
    const spacing = Math.round(this.p(SIGN.spacing));
    const shadow = this.text(
      0,
      0,
      t('shop.sign'),
      0x2a120c,
      signSize,
      PIXEL_FONT_BOLD,
    ).setLetterSpacing(spacing);
    const title = this.text(
      0,
      0,
      t('shop.sign'),
      SHOP_THEME.gold,
      signSize,
      PIXEL_FONT_BOLD,
    ).setLetterSpacing(spacing);
    title.setPosition(
      Math.round(this.p(SIGN.x + SIGN.width / 2) - title.width / 2),
      capCentred(signTop + signH / 2, signScale),
    );
    // The shadow is one font pixel down and right (mockup: 3px 3px 0).
    shadow.setPosition(title.x + signScale, title.y + signScale);

    // Top right, from the safe area's right edge: pause, Detector, Skill tree.
    // Each button is as wide as its icon and label plus the padding.
    const h = this.p(HUD_BUTTON.height);
    const centreY = this.p(HUD_BUTTON.y) + Math.floor(h / 2);
    // m5x7 at 1x is too small between k 1.15 and 1.4: use the mid font there.
    const hudScale = mockupFontScale(HUD_BUTTON.size, this.k);
    const hudFont =
      hudScale > 1
        ? { font: PIXEL_FONT, size: pixelFontSize(hudScale) }
        : bodyFontFor(HUD_BUTTON.size * 0.6 * 0.63 * this.k);
    const add = (
      label: string,
      icon: PixelIcon,
      fill: number,
      onClick: () => void,
    ) => {
      const b = new Button(this, 0, centreY, {
        label,
        height: h,
        k: this.k,
        fontSize: hudFont.size,
        font: hudFont.font,
        onClick,
        flat: {
          fill,
          text: SHOP_THEME.text,
          pixelIcon: icon,
          iconPixel: Math.max(1, this.p(HUD_BUTTON.iconPixel)),
          padX: this.p(HUD_BUTTON.padX),
          iconGap: this.p(HUD_BUTTON.iconGap),
        },
      });
      this.content.add(b);
      return b;
    };
    const pause = createPauseButton(this, h, this.k, () => togglePause(this));
    pause.y = centreY;
    this.content.add(pause);
    const detector = add(
      t('shop.detector'),
      SHOP_ICONS.detector,
      SHOP_THEME.wood,
      () => this.openDetectors(),
    );
    const skills = add(
      t('shop.skillTree'),
      SHOP_ICONS.skillTree,
      SHOP_THEME.wood,
      () => this.openSkillTree(),
    );
    let right = this.p(MIN_WIDTH - HUD_BUTTON.right);
    for (const b of [pause, detector, skills]) {
      b.x = right - Math.ceil(b.width / 2);
      right -= b.width + this.p(HUD_BUTTON.gap);
    }
    this.hudButtons = [skills, detector, pause];
  }

  /** The plaque's money and day, redrawn when they change. */
  private drawHud(): void {
    const state = gameStore.get();
    const g = this.hud.clear();
    const line = Math.max(2, this.p(2));
    const x = this.p(PLAQUE.x);
    const y = this.p(PLAQUE.y);
    const h = this.p(PLAQUE.height);
    const midY = y + h / 2;
    this.moneyText.setText(`$${state.money}`);
    this.dayText.setText(t('shop.day', { day: state.day }));
    // A10: "+$X" / "-$X" floats out of the plaque when the money changes.
    const change = state.money - (this.shownMoney ?? state.money);
    this.shownMoney = state.money;
    if (change !== 0) {
      const pop = this.text(
        this.p(PLAQUE.x + PLAQUE.padLeft),
        this.p(
          PLAQUE.y + PLAQUE.height + PLAQUE.eventGap + PLAQUE.eventHeight + 6,
        ),
        moneyChangeText(change),
        change > 0 ? COLORS.gold : COLORS.danger,
      );
      floatAway(this, pop, this.p(16), 1_200, 200);
    }
    const coinUnit = Math.max(1, this.p(PLAQUE.coinPixel));
    const coins = SHOP_ICONS.coins.size * coinUnit;
    const moneyW = this.moneyText.width;
    const inset = {
      x: x + this.p(PLAQUE.padLeft) + coins + this.p(PLAQUE.coinGap),
      w: moneyW + 2 * this.p(PLAQUE.moneyPadX),
      h: this.p(PLAQUE.moneyBoxHeight),
    };
    const divider = inset.x + inset.w + this.p(PLAQUE.padRight);
    const sunUnit = Math.max(1, this.p(PLAQUE.sunPixel));
    // Today's event (P8): its icon next to the day, and what it does below.
    const event = todaysEvent(state);
    const dayIcon = event ? DAILY_EVENT_ICONS[event.id] : SHOP_ICONS.sun;
    const sun = dayIcon.size * sunUnit;
    const sunX = divider + line + this.p(PLAQUE.padRight);
    const dayX = sunX + sun + this.p(PLAQUE.sunGap);
    const w =
      dayX + Math.ceil(this.dayText.width) + this.p(PLAQUE.padRight) - x;
    pixelFrame(g, x, y, w, h, SHOP_THEME.wood, line);
    drawPixelIcon(
      g,
      SHOP_ICONS.coins,
      x + this.p(PLAQUE.padLeft),
      Math.round(midY - coins / 2),
      coinUnit,
    );
    const insetY = Math.round(midY - inset.h / 2);
    g.fillStyle(SHOP_THEME.ink).fillRect(inset.x, insetY, inset.w, inset.h);
    // box-shadow: inset 0 3px 0 rgba(0, 0, 0, 0.5)
    g.fillStyle(0x000000, 0.5).fillRect(inset.x, insetY, inset.w, line);
    g.fillStyle(SHOP_THEME.woodDark).fillRect(divider, y, line, h);
    drawPixelIcon(g, dayIcon, sunX, Math.round(midY - sun / 2), sunUnit);
    this.eventText.setText(
      event ? `${eventName(event)}: ${eventEffect(event)}` : '',
    );
    if (event) {
      const stripY = y + h + this.p(PLAQUE.eventGap);
      const stripH = this.p(PLAQUE.eventHeight);
      pixelFrame(
        g,
        x,
        stripY,
        Math.ceil(this.eventText.width) + 2 * this.p(PLAQUE.moneyPadX),
        stripH,
        SHOP_THEME.woodDark,
        line,
      );
      this.eventText.setPosition(
        x + this.p(PLAQUE.moneyPadX),
        Math.round(stripY + stripH / 2 - this.body.height / 2),
      );
    }
    this.moneyText.setPosition(
      inset.x + this.p(PLAQUE.moneyPadX),
      capCentred(midY, mockupFontScale(PLAQUE.moneySize, this.k)),
    );
    this.dayText.setPosition(
      dayX,
      capCentred(midY, mockupFontScale(PLAQUE.daySize, this.k)),
    );
  }

  /** The Today panel (brief §4c): header, shelves stocked, two big buttons. */
  private createToday(): void {
    const x = this.p(TODAY_PANEL.x + PANEL_PAD);
    this.text(
      x,
      this.p(HEADER_Y),
      t('shop.today'),
      SHOP_THEME.text,
      this.headerFont,
      PIXEL_FONT_BOLD,
    );
    this.shelvesStocked = this.text(
      0,
      this.bodyBeside(HEADER_Y, this.headerFont),
      '',
      SHOP_THEME.label,
      this.body.size,
      this.body.font,
    );
    const big = (
      y: number,
      fill: number,
      text: number,
      icon: PixelIcon,
      label: string,
      subtitle: string,
      subtitleColor: number,
      onClick: () => void,
    ) => {
      const b = new Button(this, this.p(TODAY_X), this.p(y), {
        label,
        width: this.p(TODAY_WIDTH),
        height: this.p(TODAY_BUTTON_HEIGHT),
        fontSize: this.fontPx,
        k: this.k,
        font: this.fontFor(this.fontPx),
        onClick,
        flat: {
          fill,
          text,
          pixelIcon: icon,
          iconPixel: this.p(4),
          subtitle,
          subtitleColor,
          subtitleSize: this.body.size,
          subtitleFont: this.body.font,
        },
      });
      this.content.add(b);
      return b;
    };
    this.openButton = big(
      OPEN_Y,
      SHOP_THEME.primary,
      SHOP_THEME.primaryText,
      SHOP_ICONS.door,
      t('shop.open'),
      t('shop.openSub'),
      0x5a3410,
      () => this.pressOpen(),
    );
    this.goButton = big(
      GO_Y,
      SHOP_THEME.blue,
      0xf3f7ff,
      SHOP_ICONS.goDetecting,
      t('shop.go'),
      t('shop.goSub'),
      0xcfe2f7,
      () => this.leaveTo(SceneKey.LocationSelect),
    );
    this.closeButton = big(
      GO_Y,
      CLOSE_FILL,
      0xf3f7ff,
      SHOP_ICONS.door,
      t('shop.close'),
      t('shop.closeSub'),
      0xf7d2c4,
      () => this.pressClose(),
    ).setVisible(false);
  }

  /**
   * The tray under the shop (redesign brief §1): the dark and gold line under
   * the scene, then the three framed panels. Across the whole window width,
   * like the room's wall and floor.
   */
  private createTray(): void {
    const g = this.add.graphics();
    const line = Math.max(2, this.p(2));
    g.fillStyle(SHOP_THEME.trimDark)
      .fillRect(
        -this.p(MIN_WIDTH),
        this.p(SCENE_BOTTOM),
        this.p(3 * MIN_WIDTH),
        this.p(4),
      )
      .fillStyle(SHOP_THEME.trimGold)
      .fillRect(
        -this.p(MIN_WIDTH),
        this.p(SCENE_BOTTOM + 4),
        this.p(3 * MIN_WIDTH),
        this.p(2),
      );
    for (const panel of [STORAGE_PANEL, ITEM_PANEL, TODAY_PANEL]) {
      pixelFrame(
        g,
        this.p(panel.x),
        this.p(panel.y),
        this.p(panel.width),
        this.p(panel.height),
        SHOP_THEME.panel,
        line,
      );
    }
    this.content.add(g);
  }

  private createBackroom(): void {
    const grid = this.grid();
    const right = this.p(STORAGE_PANEL.x + STORAGE_PANEL.width - PANEL_PAD);
    const title = this.text(
      this.p(GRID_X),
      this.p(HEADER_Y),
      t('shop.storage'),
      SHOP_THEME.text,
      this.headerFont,
      PIXEL_FONT_BOLD,
    );
    this.storageCount = this.text(
      title.x + title.width + this.p(8),
      this.bodyBeside(HEADER_Y, this.headerFont),
      '',
      SHOP_THEME.label,
      this.body.size,
      this.body.font,
    );
    const chip = (
      x: number,
      y: number,
      width: number,
      label: string,
      onClick: () => void,
      fill: number = SHOP_THEME.chip,
      text: number = SHOP_THEME.text,
      pixelIcon?: PixelIcon,
      style: { font: string; size: number } = this.body,
    ) => {
      const b = new Button(this, x + Math.floor(width / 2), y, {
        label,
        width,
        height: this.p(18),
        fontSize: style.size,
        k: this.k,
        font: style.font,
        onClick,
        flat: { fill, text, pixelIcon, iconPixel: this.p(6) },
      });
      this.content.add(b);
      return b;
    };
    this.sortButton = chip(
      right - this.p(116),
      this.p(HEADER_Y + 7),
      this.p(116),
      '',
      () => this.toggleSort(),
    );

    // Rarity filter chips (brief §4a): All, then one per rarity with its count.
    let cx = this.p(GRID_X);
    const filters: (Rarity | null)[] = [null, ...RARITIES]
      .reverse()
      .sort((a, b) => (a === null ? -1 : b === null ? 1 : 0));
    for (const rarity of filters) {
      const width = this.p(rarity === null ? 56 : 42);
      const button = chip(
        cx,
        this.p(CHIPS_Y + 9),
        width,
        '',
        () => this.setFilter(rarity),
        SHOP_THEME.chip,
        SHOP_THEME.text,
        rarity === null
          ? undefined
          : { size: 1, rects: [[0, 0, 1, 1, RARITY_COLORS[rarity]]] },
        // Body text, like the rest of the tray: the owner found the small
        // pixel font too small next to it. Counts are short enough to fit.
      );
      this.filterChips.push({ rarity, button });
      cx += width + this.p(5);
    }

    this.slotGraphics = this.add.graphics();
    this.content.add(this.slotGraphics);
    this.emptyText = this.text(0, 0, t('shop.empty'), SHOP_THEME.label);
    this.emptyText.setPosition(
      grid.x + Math.floor((grid.width - this.emptyText.width) / 2),
      grid.y + Math.floor((grid.height - this.textHeight) / 2),
    );

    const size = this.gridSlot;
    for (let i = 0; i < this.visibleSlots; i++) {
      const { x, y } = this.slotPosition(i);
      const icon = this.add
        .image(
          x + Math.floor(size / 2),
          y + Math.floor(size / 2) - this.p(1),
          '__DEFAULT',
        )
        .setScale(this.gridIconScale)
        .setVisible(false);
      this.content.add(icon);
      this.backroomIcons.push(icon);
      const zone = this.add
        .zone(x, y, size, size)
        .setOrigin(0)
        .setInteractive({ draggable: true });
      const itemIndex = () => this.scrollRow * this.columns + i;
      const hasItem = () => itemIndex() < this.items.length;
      makeClickable(zone, {
        when: hasItem,
        onClick: () => {
          if (hasItem()) this.select({ kind: 'backroom', index: itemIndex() });
        },
      });
      // Drag and drop (E1): drag a storage item onto a shelf. Touch (M3):
      // hold the item still to pick it up, as a quick swipe scrolls.
      zone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        this.pressedAt = performance.now();
        if (pointer.wasTouch && hasItem()) this.holdToPickUp(pointer, i);
      });
      zone.on('dragstart', (pointer: Phaser.Input.Pointer) => {
        const held = performance.now() - this.pressedAt;
        if (pointer.wasTouch && touchDragKind(held) === 'scroll') {
          window.clearTimeout(this.holdTimer);
          this.swipe = { startRow: this.scrollRow, startY: pointer.y };
          return;
        }
        this.dragging = this.items[this.scrollRow * this.columns + i] ?? null;
      });
      zone.on('drag', (pointer: Phaser.Input.Pointer) => {
        if (this.swipe) this.swipeTo(pointer);
        else this.moveDragGhost(pointer);
      });
      zone.on(
        'drop',
        (_p: Phaser.Input.Pointer, target: Phaser.GameObjects.Zone) => {
          const slot = target.getData('slot') as number | undefined;
          if (this.dragging && slot !== undefined) {
            this.dropOnShelf(slot, this.dragging);
          }
        },
      );
      zone.on('dragend', () => {
        this.swipe = null;
        this.dragging = null;
        this.dragGhost.setItem(null);
      });
      this.content.add(zone);
    }
    // A held item let go without moving was never dragged, so no dragend
    // (which comes before this) put it back.
    this.input.on(Phaser.Input.Events.POINTER_UP, () => {
      window.clearTimeout(this.holdTimer);
      if (!this.dragging) return;
      this.dragging = null;
      this.dragGhost.setItem(null);
    });
    this.content.bringToTop(this.emptyText);
    this.createScrollBar();

    // Footer (brief §4a): a hint, and Sell junk as a small outlined button,
    // both centred on one line (the mockup's align-items: center).
    const footerMid = this.p(FOOTER_Y + 9);
    this.text(
      this.p(GRID_X),
      Math.round(footerMid - this.body.height / 2),
      // Short, so it fits beside Sell junk at body size.
      t(usingTouch() ? 'shop.dragHint.touch' : 'shop.dragHint'),
      SHOP_THEME.label,
      this.body.size,
      this.body.font,
    );
    this.junkButton = chip(
      right - this.p(120),
      footerMid,
      this.p(120),
      '',
      () => this.sellJunk(),
      SHOP_THEME.panel,
      SHOP_THEME.label,
    );
  }

  /**
   * A thin scroll bar right of the storage grid, shown when more rows exist
   * than fit: drag the thumb or click the track (the mouse wheel scrolls too,
   * see createControls). Drawn in drawScrollBar.
   */
  private createScrollBar(): void {
    this.scrollBar = this.add.graphics();
    this.content.add(this.scrollBar);
    const grid = this.grid();
    const hit = this.p(SCROLL_BAR.hit);
    const zone = this.add
      .zone(
        this.p(SCROLL_BAR.x + SCROLL_BAR.width / 2) - Math.floor(hit / 2),
        grid.y,
        hit,
        grid.height,
      )
      .setOrigin(0)
      .setInteractive({ draggable: true });
    const scrollToPointer = (pointer: Phaser.Input.Pointer) => {
      const y = (pointer.worldY - this.content.y) / this.content.scale;
      const row = rowAtThumb(
        this.rows,
        this.totalRows,
        y - grid.y,
        grid.height,
        this.scrollThumbMin,
      );
      if (row === this.scrollRow) return;
      this.scrollRow = row;
      this.redraw();
    };
    makeClickable(zone, {
      when: () => this.totalRows > this.rows,
      onClick: scrollToPointer,
    });
    zone.on('drag', scrollToPointer);
    this.content.add(zone);
  }

  /** Rows of storage items (with the filter on). */
  private get totalRows(): number {
    return Math.ceil(this.items.length / this.columns);
  }

  /** The thumb is never shorter than this, so it stays easy to grab. */
  private get scrollThumbMin(): number {
    return this.p(12);
  }

  /** The scroll bar: a dark track along the grid and a cream thumb. */
  private drawScrollBar(): void {
    const g = this.scrollBar.clear();
    const grid = this.grid();
    const thumb = scrollThumb(
      this.rows,
      this.totalRows,
      this.scrollRow,
      grid.height,
      this.scrollThumbMin,
    );
    if (!thumb) return;
    const x = this.p(SCROLL_BAR.x);
    const w = Math.max(2, this.p(SCROLL_BAR.width));
    g.fillStyle(SHOP_THEME.chip).fillRect(x, grid.y, w, grid.height);
    g.fillStyle(SHOP_THEME.text).fillRect(
      x,
      grid.y + thumb.offset,
      w,
      thumb.length,
    );
  }

  /** Shows only one rarity in storage, or all of them (null). */
  private setFilter(rarity: Rarity | null): void {
    rarityFilter = rarity;
    this.scrollRow = 0;
    this.selection = { kind: 'backroom', index: 0 };
    this.redraw();
  }

  private createPanel(): void {
    const I = INSPECT;
    this.inspector = this.add.graphics();
    this.content.add(this.inspector);
    this.inspectImage = this.add.image(0, 0, '__DEFAULT').setVisible(false);
    this.content.add(this.inspectImage);
    const small = this.smallFont;
    const body = this.body;
    this.nameText = this.text(this.p(I.infoX), this.p(I.frame.y), '', 0xfff1d6);
    this.rarityText = this.text(0, 0, '', 0x23140a, small);
    this.lastSoldText = this.text(
      0,
      0,
      '',
      SHOP_THEME.gold,
      body.size,
      body.font,
    );
    this.inspectLabels = [
      this.text(
        this.p(I.infoX),
        this.p(I.frame.y + 42),
        t('shop.condition'),
        SHOP_THEME.label,
        this.label.size,
        this.label.font,
      ),
      this.text(
        this.p(I.infoX + 6),
        this.p(I.frame.y + 67),
        t('shop.estValue'),
        SHOP_THEME.label,
        this.label.size,
        this.label.font,
      ),
    ];
    this.conditionText = this.text(
      0,
      this.bodyBeside(I.frame.y + 42, this.labelFont),
      '',
      SHOP_THEME.text,
      body.size,
      body.font,
    );
    this.valueText = this.text(
      this.p(I.infoX + 6),
      this.p(I.frame.y + 78),
      '',
      SHOP_THEME.gold,
    );
    const boxX = [this.p(PANEL_X), this.p(PANEL_X + I.boxWidth + 6)];
    this.displayLabel = this.text(
      boxX[0] + this.p(6),
      this.p(I.boxY + 6),
      t('shop.display'),
      SHOP_THEME.label,
      this.label.size,
      this.label.font,
    );
    this.sellLabel = this.text(
      boxX[1] + this.p(6),
      this.p(I.boxY + 6),
      t('shop.sellDealer'),
      SHOP_THEME.label,
      this.label.size,
      this.label.font,
    );
    this.noteText = this.text(
      boxX[0] + this.p(6),
      this.p(I.boxY + 50),
      '',
      SHOP_THEME.gold,
      body.size,
      body.font,
    ).setMaxWidth(this.p(I.boxWidth - 12));
    this.dealerText = this.text(
      boxX[1] + this.p(6),
      this.p(I.boxY + 22),
      '',
      SHOP_THEME.text,
    );
    this.dealerSub = this.text(
      0,
      this.p(I.boxY + 28),
      t('shop.instantCash'),
      SHOP_THEME.label,
      body.size,
      body.font,
    );
    this.nothingText = this.text(
      0,
      0,
      '',
      SHOP_THEME.label,
      body.size,
      body.font,
    );
    this.nothingText.y = this.p(ITEM_PANEL.y + ITEM_PANEL.height / 2);

    const flat = (
      x: number,
      y: number,
      width: number,
      height: number,
      label: string,
      fill: number,
      text: number,
      onClick: () => void,
      opts: { style?: { font: string; size: number }; icon?: PixelIcon } = {},
    ) => {
      const b = new Button(this, x, y, {
        label,
        width,
        height,
        fontSize: opts.style?.size ?? this.fontPx,
        k: this.k,
        font: opts.style?.font ?? this.fontFor(this.fontPx),
        onClick,
        flat: { fill, text, pixelIcon: opts.icon, iconPixel: this.p(2) },
      });
      this.content.add(b);
      return b;
    };
    const boxW = this.p(I.boxWidth - 12);
    const bottomY = this.p(I.boxY + I.boxHeight - 18);
    const centre = (i: number) => boxX[i] + Math.round(this.p(I.boxWidth) / 2);
    const tall = this.p(26);
    // Button hierarchy (brief §4b): To shelf primary (gold), Sell now
    // secondary (wood), Appraise tertiary (small, blue-grey).
    this.toShelfButton = flat(
      centre(0),
      bottomY,
      boxW,
      tall,
      t('shop.toShelf'),
      SHOP_THEME.primary,
      SHOP_THEME.primaryText,
      () => this.toShelf(),
      { style: body },
    );
    this.dealerButton = flat(
      centre(1),
      bottomY,
      boxW,
      tall,
      t('shop.sellNow'),
      SHOP_THEME.wood,
      SHOP_THEME.text,
      () => this.sellToDealer(),
      { style: body },
    );
    this.backroomButtons = [this.toShelfButton, this.dealerButton];
    this.appraiseButton = flat(
      this.p(PANEL_X + PANEL_WIDTH - 4) - this.p(62),
      this.p(I.frame.y + 79),
      this.p(124),
      this.p(22),
      '',
      SHOP_THEME.chip,
      SHOP_THEME.text,
      () => this.appraise(),
      { style: body },
    );
    makeClickable(this.appraiseButton, {
      when: () => {
        const item = this.selectedBackroomItem();
        const state = gameStore.get();
        const fee = item ? expertFee(item, priceGuide(state)) : null;
        return fee !== null && canCallExpert(state) && state.money >= fee;
      },
    });

    // A shelf item: - [price] + (typing works too), and back to storage.
    const rowY = this.p(I.boxY + 30);
    const step = this.p(22);
    const priceLeft = boxX[0] + this.p(6) + step;
    const priceWidth = this.p(I.boxWidth - 12) - 2 * step;
    this.priceText = this.text(
      0,
      rowY - Math.floor(this.textHeight / 2),
      '',
      SHOP_THEME.gold,
    );
    this.priceZone = this.add
      .zone(priceLeft, rowY - this.p(10), priceWidth, this.p(20))
      .setOrigin(0);
    makeClickable(this.priceZone, {
      when: () => this.selectedShelfItem() !== undefined,
      onClick: () => {
        if (this.selectedShelfItem()) {
          this.draft = '';
          this.redraw();
        }
      },
    });
    // Touch has no keys: the finger lifting opens the phone's number pad (M3).
    this.priceZone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch && this.draft !== null) this.openPad();
    });
    this.content.add(this.priceZone);
    this.shelfButtons = [
      flat(
        boxX[0] + this.p(6) + Math.floor(step / 2) - 1,
        rowY,
        step - this.p(2),
        this.p(20),
        '-',
        SHOP_THEME.chip,
        SHOP_THEME.text,
        () => this.nudgePrice(-5),
        { style: body },
      ),
      flat(
        priceLeft + priceWidth + Math.floor(step / 2) + 1,
        rowY,
        step - this.p(2),
        this.p(20),
        '+',
        SHOP_THEME.chip,
        SHOP_THEME.text,
        () => this.nudgePrice(5),
        { style: body },
      ),
      flat(
        centre(0),
        bottomY,
        boxW,
        tall,
        t('shop.backToStorage'),
        SHOP_THEME.wood,
        SHOP_THEME.text,
        () => this.toBackroom(),
        { style: body },
      ),
    ];
    // Bargain / Fair / High: one click sets a ready-made price.
    const quick = (index: number, kind: QuickPrice) =>
      flat(
        centre(1),
        this.p(I.boxY + 30) + index * this.p(24),
        boxW,
        this.p(20),
        t(QUICK_LABELS[kind]),
        SHOP_THEME.chip,
        SHOP_THEME.text,
        () => this.setQuickPrice(kind),
        { style: body },
      );
    this.quickButtons = {
      bargain: quick(0, 'bargain'),
      fair: quick(1, 'fair'),
      high: quick(2, 'high'),
    };
  }

  // --- Input -----------------------------------------------------------------

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.addCapture([
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
        Phaser.Input.Keyboard.KeyCodes.BACKSPACE,
      ]);
      const onKey = (event: KeyboardEvent) => this.handleKey(event);
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }
    // The mouse wheel scrolls the backroom without changing the selection.
    this.input.on(
      'wheel',
      (_p: unknown, _o: unknown, _dx: number, dy: number) => {
        if (this.calendarPanel || this.goalPanel) return;
        this.scrollTo(this.scrollRow + Math.sign(dy));
        this.redraw();
      },
    );
  }

  private handleKey(event: KeyboardEvent): void {
    if (handledEvents.has(event)) return;
    handledEvents.add(event);
    if (this.calendarPanel) {
      claimKey(event);
      this.calendarPanel.handleKey(event);
      return;
    }
    if (this.goalPanel) {
      claimKey(event);
      this.goalPanel.handleKey(event);
      return;
    }
    // The day report takes every key while it's open; these close it.
    if (this.reportPanel) {
      claimKey(event);
      if (
        event.key === 'Enter' ||
        event.key === 'Escape' ||
        event.key === ' '
      ) {
        this.reportPanel.close();
      }
      return;
    }
    if (/^[0-9]$/.test(event.key)) {
      this.typeDigit(event.key);
      return;
    }
    switch (event.key) {
      case 'Backspace':
        if (this.draft !== null) {
          this.draft = this.draft.slice(0, -1);
          this.redraw();
        }
        return;
      case 'Enter':
        if (this.draft !== null) {
          claimKey(event); // don't also press the focused button
          this.commitDraft();
        }
        return;
      case 'Escape':
        if (this.draft !== null) {
          claimKey(event);
          this.draft = null;
          this.redraw();
        }
        return;
      case 's':
      case 'S':
        return this.toggleSort();
      case 'ArrowLeft':
        return this.moveSelection(-1, 0);
      case 'ArrowRight':
        return this.moveSelection(1, 0);
      case 'ArrowUp':
        return this.moveSelection(0, -1);
      case 'ArrowDown':
        return this.moveSelection(0, 1);
    }
  }

  private moveSelection(dx: number, dy: number): void {
    const shelfCount = gameStore.get().displaySlots.length;
    const last = this.items.length - 1;
    const sel = this.selection;
    if (sel.kind === 'shelf') {
      if (dx !== 0) {
        const slot = Phaser.Math.Clamp(sel.slot + dx, 0, shelfCount - 1);
        this.select({ kind: 'shelf', slot });
      } else if (dy > 0 && last >= 0) {
        // Down from the shelves: the backroom's first visible row.
        const column = Math.min(sel.slot, this.columns - 1);
        const index = Math.min(last, this.scrollRow * this.columns + column);
        this.select({ kind: 'backroom', index });
      }
      return;
    }
    if (last < 0) {
      if (dy < 0) this.select({ kind: 'shelf', slot: 0 });
      return;
    }
    if (dx !== 0) {
      const index = Phaser.Math.Clamp(sel.index + dx, 0, last);
      this.select({ kind: 'backroom', index });
    } else if (dy < 0) {
      if (sel.index - this.columns >= 0) {
        this.select({ kind: 'backroom', index: sel.index - this.columns });
      } else {
        // Up from the top row: the shelves.
        const slot = Math.min(shelfCount - 1, sel.index % this.columns);
        this.select({ kind: 'shelf', slot });
      }
    } else if (dy > 0) {
      this.select({
        kind: 'backroom',
        index: Math.min(last, sel.index + this.columns),
      });
    }
  }

  /** Switches storage between newest-first and rarest-first, keeping the selected item selected. */
  private toggleSort(): void {
    const selected =
      this.selection.kind === 'backroom'
        ? this.items[this.selection.index]?.uid
        : undefined;
    gameStore.update((state) => {
      const { settings } = state;
      settings.storageSort =
        settings.storageSort === 'newest' ? 'rarity' : 'newest';
    }); // the shop redraws on every change (subscribe in create)
    const index = this.items.findIndex((item) => item.uid === selected);
    if (index >= 0) this.select({ kind: 'backroom', index });
  }

  private select(selection: Selection): void {
    // On a phone, a case tapped on the floor opens its price beside storage.
    if (selection.kind === 'shelf' && this.tabs?.tab === 'floor') {
      this.tabs.show('storage');
    }
    this.selection = selection;
    this.draft = null;
    if (selection.kind === 'backroom') {
      const row = Math.floor(selection.index / this.columns);
      if (row < this.scrollRow) this.scrollTo(row);
      else if (row >= this.scrollRow + this.rows)
        this.scrollTo(row - this.rows + 1);
    }
    this.redraw();
  }

  private scrollTo(row: number): void {
    const maxRow = Math.max(
      0,
      Math.ceil(this.items.length / this.columns) - this.rows,
    );
    this.scrollRow = Phaser.Math.Clamp(row, 0, maxRow);
  }

  // --- Actions ---------------------------------------------------------------

  private selectedBackroomItem(): ItemInstance | undefined {
    return this.selection.kind === 'backroom'
      ? this.items[this.selection.index]
      : undefined;
  }

  private selectedShelfItem(): ItemInstance | undefined {
    return this.selection.kind === 'shelf'
      ? gameStore.get().displaySlots[this.selection.slot]?.item
      : undefined;
  }

  /**
   * Puts a storage item on shelf `target` (a click or drop on that shelf), or
   * on the first free shelf ("To shelf").
   */
  private toShelf(target?: number, item = this.selectedBackroomItem()): void {
    if (!item) return;
    let slot: number | null = null;
    gameStore.update((state) => {
      slot = placeOnShelf(state, item.uid, target);
    });
    const placed = slot as number | null;
    if (placed === null) {
      this.status =
        target === undefined
          ? t('shop.status.shelvesFull')
          : t('shop.status.shelfTaken', { number: target + 1 });
      this.redraw();
      return;
    }
    // Select it so its price can be typed straight away.
    this.status = '';
    this.select({ kind: 'shelf', slot: placed });
  }

  /**
   * A storage item dropped on a shelf: it goes there, and whatever the shelf
   * held goes back to storage (owner's request: an easy way to change it).
   */
  private dropOnShelf(slot: number, item: ItemInstance): void {
    let out: ItemInstance | null | undefined;
    gameStore.update((state) => {
      out = swapOntoShelf(state, item.uid, slot);
    });
    const swapped = out as ItemInstance | null | undefined;
    if (swapped === undefined) return;
    this.status = swapped
      ? t('shop.status.backToStorage', { name: itemName(itemDefOf(swapped)) })
      : '';
    this.select({ kind: 'shelf', slot });
  }

  /** A shelf item dropped on another shelf: moved there, or the two swap. */
  private moveShelf(from: number, to: number): void {
    let moved = false;
    gameStore.update((state) => {
      moved = moveShelfItem(state, from, to);
    });
    if (!moved) return;
    this.status = '';
    this.select({ kind: 'shelf', slot: to });
  }

  private toBackroom(): void {
    if (this.selection.kind !== 'shelf') return;
    const { slot } = this.selection;
    this.status = ''; // e.g. "The shelves are full." no longer applies
    gameStore.update((state) => {
      removeFromShelf(state, slot);
    });
  }

  private sellToDealer(): void {
    const item = this.selectedBackroomItem();
    if (!item) return;
    const name = itemName(itemDefOf(item));
    gameStore.update((state) => {
      const price = sellToDealer(state, item.uid);
      if (price !== null) {
        this.status = t('shop.status.dealerTook', { name, price });
        playSfx('cashRegister');
      }
    });
  }

  private appraise(): void {
    const item = this.selectedBackroomItem();
    if (!item) return;
    const name = itemName(itemDefOf(item));
    const fee = expertFee(item, priceGuide(gameStore.get()));
    gameStore.update((state) => {
      const problem = expertAppraise(state, item.uid);
      if (problem === null) {
        this.status = t('shop.status.appraised', { name, fee: fee ?? 0 });
        playSfx('upgradeBought');
      } else if (problem === 'not-enough-money') {
        this.status = t('shop.status.appraisalCosts', { fee: fee ?? 0 });
      }
    });
  }

  private sellJunk(): void {
    gameStore.update((state) => {
      const { count, earned } = sellAllJunk(state);
      if (count > 0) {
        this.soldJunk = true;
        this.status = t('shop.status.dealerJunk', { count, earned });
        playSfx('cashRegister');
      }
    });
  }

  private typeDigit(digit: string): void {
    if (!this.selectedShelfItem()) return;
    const draft = this.draft ?? '';
    if (draft.length >= MAX_DIGITS || (draft === '' && digit === '0')) return;
    this.draft = draft + digit;
    this.redraw();
  }

  /** The phone's number pad types the price, as digit keys do (M3). */
  private openPad(): void {
    this.closePad?.();
    this.closePad = openNumberPad({
      maxDigits: MAX_DIGITS,
      onInput: (digits) => {
        this.draft = digits;
        this.redraw();
      },
      onDone: () => {
        this.closePad = null;
        if (this.draft !== null) this.commitDraft();
      },
    });
  }

  private commitDraft(): void {
    const draft = this.draft;
    this.draft = null;
    if (draft && this.selection.kind === 'shelf') {
      const { slot } = this.selection;
      gameStore.update((state) => {
        setShelfPrice(state, slot, Number(draft));
      });
    }
    this.redraw();
  }

  /** Bargain / Fair / High. Rarer items need the notebook to know the price first. */
  private setQuickPrice(kind: QuickPrice): void {
    if (this.selection.kind !== 'shelf') return;
    const { slot } = this.selection;
    const shelf = gameStore.get().displaySlots[slot];
    if (!shelf) return;
    const price = quickPrices(
      shelf.item,
      gameStore.get().priceBook[shelf.item.defId],
      priceTolerance(),
      priceGuide(gameStore.get()),
    )[kind];
    this.draft = null;
    if (price === null) {
      this.status = t('shop.status.noOpinion', {
        label: t(QUICK_LABELS[kind]),
      });
      this.redraw();
      return;
    }
    this.status = '';
    gameStore.update((state) => {
      setShelfPrice(state, slot, price);
    });
  }

  /** Moves the dragged item's ghost (its framed icon) under the mouse. */
  /**
   * Touch (M3): holding storage item `i` still for HOLD_MS picks it up, and
   * the ghost shows under the finger before it moves.
   */
  private holdToPickUp(pointer: Phaser.Input.Pointer, i: number): void {
    window.clearTimeout(this.holdTimer);
    this.holdTimer = window.setTimeout(() => {
      if (!pointer.isDown || this.swipe || this.dragging) return;
      this.dragging = this.items[this.scrollRow * this.columns + i] ?? null;
      this.moveDragGhost(pointer);
    }, HOLD_MS);
  }

  /** Touch (M3): the storage rows follow a swipe. */
  private swipeTo(pointer: Phaser.Input.Pointer): void {
    if (!this.swipe) return;
    const step = (this.gridSlot + this.grid().gap) * this.content.scale;
    const maxRow = Math.max(0, this.totalRows - this.rows);
    const dy = pointer.y - this.swipe.startY;
    const row = swipeRow(this.swipe.startRow, dy, step, maxRow);
    if (row === this.scrollRow) return;
    this.scrollRow = row;
    this.redraw();
  }

  private moveDragGhost(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    const half = Math.floor(this.slotSize / 2);
    this.dragGhost
      .setItem(itemDefOf(this.dragging))
      .setPosition(
        Math.round((pointer.worldX - this.content.x) / this.content.scale) -
          half,
        Math.round((pointer.worldY - this.content.y) / this.content.scale) -
          half,
      );
  }

  /** The -5/-1/+1/+5 buttons. An unpriced item starts from $0. */
  private nudgePrice(step: number): void {
    if (this.selection.kind !== 'shelf') return;
    const { slot } = this.selection;
    const shelf = gameStore.get().displaySlots[slot];
    if (!shelf) return;
    this.draft = null;
    gameStore.update((state) => {
      setShelfPrice(state, slot, shelf.price + step);
    });
  }

  private pressOpen(): void {
    if (this.customers.isOpen) {
      // While open, the button toggles fast-forward.
      const speed = this.customers.currentSpeed === 1 ? SHOP_FAST_FORWARD : 1;
      this.customers.setSpeed(speed);
      this.updateOpenButton();
      return;
    }
    if (!canOpenShop(gameStore.get())) {
      this.status = t('shop.status.alreadyOpened');
    } else if (pricedSlots(gameStore.get()).length === 0) {
      this.status = t('shop.status.needPriced');
    } else if (this.customers.open()) {
      this.status = t('shop.status.opened');
      this.tabs.show('floor'); // on a phone: watch the customers come in
    }
    this.redraw();
  }

  /**
   * Ends the shop day early. The day's customers can't be had back, so it
   * asks once more while there's still something to sell.
   */
  private pressClose(): void {
    if (!this.customers.isOpen || this.customers.isClosing) return;
    const state = gameStore.get();
    const toSell = pricedSlots(state).length > 0 || state.backroom.length > 0;
    if (toSell && !this.closeAsked) {
      this.closeAsked = true;
      // Not the scene's clock: that one runs at the customers' speed.
      window.setTimeout(() => (this.closeAsked = false), CLOSE_ASK_MS);
      this.updateOpenButton();
      return;
    }
    this.closeAsked = false;
    this.customers.closeEarly();
    this.updateOpenButton();
  }

  /** Go detecting or to the upgrades, but not while customers are in. */
  private leaveTo(scene: SceneKey): void {
    if (this.customers.isOpen) {
      this.status = t('shop.status.closeFirst');
      this.redraw();
      return;
    }
    fadeTo(this, scene);
  }

  /** The skill tree opens over a blurred picture of the shop. */
  private openSkillTree(): void {
    if (this.customers.isOpen) {
      this.leaveTo(SceneKey.Upgrades); // says to wait
      return;
    }
    gameStore.save();
    captureBackdrop(this, () => this.scene.start(SceneKey.Upgrades));
  }

  /** Detectors opens over a blurred picture of the shop. */
  private openDetectors(): void {
    if (this.customers.isOpen) {
      this.leaveTo(SceneKey.Detectors); // says to wait
      return;
    }
    gameStore.save();
    // Empty data, or Phaser reuses the map's (see fadeTo).
    captureBackdrop(this, () => this.scene.start(SceneKey.Detectors, {}));
  }

  /**
   * The book opens over a blurred picture of the shop. The shop waits paused
   * underneath until the book has slid in, and the book then stops it.
   */
  private openBook(): void {
    if (this.customers.isOpen) {
      this.leaveTo(SceneKey.Book); // says to wait
      return;
    }
    gameStore.save();
    captureBackdrop(this, () => {
      this.scene.launch(SceneKey.Book, { shop: this.kept() });
      this.scene.pause();
    });
  }

  /** The calendar (P8) opens over the shop, also while customers are in. */
  private openCalendar(): void {
    if (this.calendarPanel) return;
    this.calendarPanel = new CalendarPanel(this, this.content, {
      days: calendarDays(gameStore.get()),
      k: this.k,
      onClose: () => (this.calendarPanel = null),
    });
  }

  /** Today's goal (E9): offered (accept or decline), or how it's going. */
  private openGoal(): void {
    if (this.goalPanel || this.calendarPanel || this.reportPanel) return;
    this.goalPanel = new GoalPanel(this, this.content, {
      state: gameStore.get(),
      k: this.k,
      onAnswer: (accept) => {
        gameStore.update((state) => {
          answerGoal(state, accept);
        });
        gameStore.save();
        const goal = acceptedGoal(gameStore.get());
        this.status = goal
          ? t('goal.accepted', { goal: goalText(goal) })
          : t('goal.declined');
        this.redraw();
      },
      onClose: () => (this.goalPanel = null),
    });
  }

  private onVisit(visit: Visit | null): void {
    if (visit) this.reacted = true;
    if (visit?.buys) {
      this.status = t('shop.status.sold', {
        name: itemName(itemDefOf(visit.item)),
        price: visit.price,
      });
      // The sale that reaches today's goal (E9) says so instead.
      if (visit.goal?.justDone) {
        const perk = GOAL_PERK[visit.goal.goal.kind];
        this.status = t('goal.toast', { perk: perkName(perk) });
        playSfx('upgradeBought');
      }
      this.redraw();
    }
  }

  // --- Drawing ---------------------------------------------------------------

  private updateOpenButton(): void {
    const state = gameStore.get();
    const { isOpen, isClosing } = this.customers;
    this.room.setOpen(isOpen && !isClosing);
    this.goButton.setVisible(!isOpen);
    this.closeButton.setVisible(isOpen);
    if (isOpen) {
      if (this.closeButton.isEnabled === isClosing) {
        this.closeButton.setEnabled(!isClosing);
      }
      this.closeButton.setLabel(
        isClosing
          ? t('shop.closing')
          : this.closeAsked
            ? t('shop.sure')
            : t('shop.close'),
      );
      this.closeButton.setSubtitle(
        isClosing
          ? t('shop.lastCustomers')
          : this.closeAsked
            ? t('shop.pressAgain')
            : t('shop.closeSub'),
      );
    }
    if (this.customers.isOpen) {
      const speed = this.customers.currentSpeed;
      this.openButton.setLabel(t('shop.speed', { speed }));
      this.openButton.setSubtitle(
        this.customers.remainingMs > 0
          ? t('shop.timeLeft', {
              time: formatTime(this.customers.remainingMs),
            })
          : t('shop.closing'),
      );
    } else if (canOpenShop(state)) {
      this.openButton.setLabel(t('shop.open'));
      this.openButton.setSubtitle(t('shop.openSub'));
    } else {
      this.openButton.setLabel(t('shop.closedToday'));
      this.openButton.setSubtitle(t('shop.go'));
    }
    this.drawRibbon();
  }

  /**
   * The floor hint ribbon (brief §3): the last thing that happened, or what
   * to do next while the shop is closed. Hidden while customers are in.
   */
  private drawRibbon(): void {
    const state = gameStore.get();
    let text = this.status;
    let dot: number = SHOP_THEME.gold;
    if (!text) {
      if (this.customers.isOpen) text = '';
      else if (!canOpenShop(state)) {
        text = t('shop.ribbon.closedToday');
        dot = 0xe5484d;
      } else if (pricedSlots(state).length > 0) {
        text = t('shop.ribbon.ready');
        dot = 0x59c135;
      } else {
        text = t('shop.ribbon.stock');
        dot = 0xe5484d;
      }
    }
    const g = this.ribbon.clear();
    // The shelf tooltip hides the ribbon (drawShelfTip); its text goes too.
    this.ribbonText.setVisible(text !== '' && this.ribbon.visible);
    if (!text) return;
    this.ribbonText.setText(text);
    const pad = this.p(10);
    const dotSize = this.p(6);
    const h = Math.max(this.p(RIBBON.height), this.body.height + this.p(10));
    const w = pad * 2 + dotSize + this.p(6) + this.ribbonText.width;
    const x = Math.round(this.p(MIN_WIDTH / 2) - w / 2);
    const y = this.p(RIBBON.y);
    g.fillStyle(SHOP_THEME.outline, 0.9).fillRect(x, y, w, h);
    g.fillStyle(0x000000, 0.3).fillRect(x, y + h - this.p(2), w, this.p(2));
    g.fillStyle(dot).fillRect(
      x + pad,
      Math.round(y + (h - dotSize) / 2),
      dotSize,
      dotSize,
    );
    this.ribbonText.setPosition(
      x + pad + dotSize + this.p(6),
      Math.round(y + (h - this.body.height) / 2),
    );
  }

  /** Redraws everything that depends on the state and the selection. */
  private redraw(): void {
    if (this.restarting) return;
    const state = gameStore.get();
    // The number of shelves changed under the open shop (the F9 panel's
    // import or reset): the cases are built once, so build the shop again.
    if (state.displaySlots.length !== this.builtShelves) {
      this.restarting = true;
      const kept = this.kept();
      if (kept.selection.kind === 'shelf') {
        kept.selection = { kind: 'shelf', slot: 0 };
      }
      this.scene.restart(kept);
      return;
    }
    const { storageSort } = state.settings;
    const all = backroomOrder(state.backroom, storageSort);
    this.items =
      rarityFilter === null
        ? all
        : all.filter((item) => itemDefOf(item).rarity === rarityFilter);
    this.drawFilterChips(all);
    this.sortButton.setLabel(
      t(storageSort === 'newest' ? 'shop.sortNewest' : 'shop.sortRarity'),
    );
    const count = this.items.length;
    // Keep the selection valid after sales and moves.
    if (this.selection.kind === 'backroom') {
      if (count === 0) {
        this.selection = { kind: 'shelf', slot: 0 };
      } else if (this.selection.index >= count) {
        this.selection = { kind: 'backroom', index: count - 1 };
      }
    }
    this.scrollTo(this.scrollRow);

    this.drawHud();
    this.drawShelves();
    this.drawShelfTip();
    this.drawBackroom();
    this.drawPanel();
    this.updateOpenButton();
    const shelves = state.displaySlots;
    this.shelvesStocked.setText(
      t('shop.stocked', {
        stocked: shelves.filter(Boolean).length,
        total: shelves.length,
      }),
    );
    this.shelvesStocked.x =
      this.p(TODAY_PANEL.x + TODAY_PANEL.width - PANEL_PAD) -
      this.shelvesStocked.width;
    this.drawGoal();
  }

  /**
   * The goal card (E9): "Sell 2 as steals", "1/2", "Try Bargain", "Reward:
   * Word of mouth 0/1"; once done, what the perk does instead of the hint.
   * Without a goal (nothing in stock yet), what gets one.
   */
  /** The board's "!" while a goal is offered, its tag once accepted (E9). */
  private drawGoal(): void {
    const state = gameStore.get();
    const goal = acceptedGoal(state);
    const tag = goal
      ? isGoalDone(goal)
        ? t('goal.done')
        : goalProgressText(goal)
      : null;
    this.goalBoard.show(offeredGoal(state) !== null, tag);
  }

  private drawShelves(): void {
    gameStore.get().displaySlots.forEach((shelf, slot) => {
      const selected =
        this.selection.kind === 'shelf' && this.selection.slot === slot;
      this.cases[slot]
        .setCase(
          shelf
            ? {
                kind: 'stocked',
                def: itemDefOf(shelf.item),
                price: shelf.price,
                dot: this.priceTint(shelf),
              }
            : { kind: 'empty' },
        )
        .setSelected(selected);
    });
  }

  /** The filter chips' counts; the chosen one is cream with dark text. */
  private drawFilterChips(all: ItemInstance[]): void {
    for (const { rarity, button } of this.filterChips) {
      const count =
        rarity === null
          ? all.length
          : all.filter((item) => itemDefOf(item).rarity === rarity).length;
      button.setLabel(
        rarity === null ? t('shop.filterAll', { count }) : `${count}`,
      );
      button.setFill(
        rarity === rarityFilter ? SHOP_THEME.text : SHOP_THEME.chip,
        rarity === rarityFilter ? SHOP_THEME.panel : SHOP_THEME.text,
      );
    }
  }

  /**
   * The hovered shelf's look and pass counters at its current price (E3),
   * e.g. "4 looks, 3 passed", coloured like its price tag. It updates live as
   * customers look, and hides the floor sign while it's up.
   */
  private drawShelfTip(): void {
    const slot = this.hoveredShelf;
    const shelf = slot === null ? null : gameStore.get().displaySlots[slot];
    const line = shelfCountersLine(shelf);
    const show = slot !== null && shelf && line !== null;
    this.shelfTip.setVisible(Boolean(show));
    this.shelfTipBox.setVisible(Boolean(show));
    this.ribbon.setVisible(!show);
    this.ribbonText.setVisible(!show && this.ribbonText.text !== '');
    if (!show) return;

    // On paper, so the verdict's darker ink (REACTION_INK).
    const tip = this.shelfTip.setText(line).setTint(this.priceInk(shelf));
    const margin = this.p(TIP_MARGIN);
    tip.x = Phaser.Math.Clamp(
      Math.round(this.shelfX(slot) - tip.width / 2),
      margin,
      this.p(MIN_WIDTH) - margin - tip.width,
    );
    const padX = this.p(6);
    const height = Math.max(this.p(24), this.body.height + 8);
    drawTicket(
      this.shelfTipBox.clear(),
      tip.x - padX,
      tip.y - Math.floor((height - this.body.height) / 2),
      tip.width + 2 * padX,
      height,
      this.k,
      TIP_WEIGHT,
    );
  }

  /**
   * A shelf's price colour: the notebook's verdict on its price (red too
   * pricey, gold pricey, white fair, green steal), dim when unknown or unpriced.
   */
  private priceTint(shelf: DisplayedItem): number {
    const verdict = this.priceVerdict(shelf);
    return verdict ? REACTION_COLORS[verdict] : COLORS.textDim;
  }

  /** priceTint's colours, dark enough for paper (the shelf tooltip). */
  private priceInk(shelf: DisplayedItem): number {
    const verdict = this.priceVerdict(shelf);
    return verdict ? REACTION_INK[verdict] : PAPER.label;
  }

  /** What the notebook says about a shelf's price, if it's priced and known. */
  private priceVerdict(shelf: DisplayedItem): Reaction | null {
    return notebookVerdict(
      shelf.item,
      shelf.price,
      gameStore.get().priceBook[shelf.item.defId],
      priceTolerance(),
    );
  }

  private drawBackroom(): void {
    const count = this.items.length;
    const first = this.scrollRow * this.columns;
    const shownEnd = Math.min(count, first + this.visibleSlots);
    this.storageCount.setText(
      count > this.visibleSlots
        ? t('shop.range', { from: first + 1, to: shownEnd, total: count })
        : t('shop.count', { count }),
    );
    this.emptyText.setVisible(count === 0);
    this.drawScrollBar();
    const g = this.slotGraphics.clear();
    const size = this.gridSlot;
    const ring = Math.max(2, this.p(2));
    for (let i = 0; i < this.visibleSlots; i++) {
      const index = first + i;
      const item = this.items[index];
      const { x, y } = this.slotPosition(i);
      const icon = this.backroomIcons[i];
      if (!item) {
        // Empty slot: dark with a faint border.
        g.fillStyle(0x262e4e).fillRect(x, y, size, size);
        g.fillStyle(0x151a30).fillRect(
          x + ring,
          y + ring,
          size - 2 * ring,
          size - 2 * ring,
        );
        icon.setVisible(false);
        continue;
      }
      const def = itemDefOf(item);
      const color = RARITY_COLORS[def.rarity];
      const selected =
        this.selection.kind === 'backroom' && index === this.selection.index;
      if (selected) {
        // Soft glow, outer rarity border, cream inner border.
        g.fillStyle(color, 0.25).fillRect(
          x - 3 * ring,
          y - 3 * ring,
          size + 6 * ring,
          size + 6 * ring,
        );
        g.fillStyle(color).fillRect(
          x - ring,
          y - ring,
          size + 2 * ring,
          size + 2 * ring,
        );
        g.fillStyle(0xfff1d6).fillRect(x, y, size, size);
        g.fillStyle(0x3a3248).fillRect(
          x + ring,
          y + ring,
          size - 2 * ring,
          size - 2 * ring,
        );
      } else {
        g.fillStyle(color).fillRect(x, y, size, size);
        g.fillStyle(0x121729).fillRect(
          x + ring,
          y + ring,
          size - 2 * ring,
          size - 2 * ring,
        );
      }
      // The rarity bar along the bottom.
      g.fillStyle(color).fillRect(
        x + ring,
        y + size - ring - this.p(3),
        size - 2 * ring,
        this.p(3),
      );
      icon.setTexture(def.sprite).setScale(this.gridIconScale).setVisible(true);
    }
  }

  private drawPanel(): void {
    const state = gameStore.get();
    const I = INSPECT;
    const backroomItem = this.selectedBackroomItem();
    const shelf =
      this.selection.kind === 'shelf'
        ? state.displaySlots[this.selection.slot]
        : null;
    const item = backroomItem ?? shelf?.item;
    const onShelf = shelf !== null && shelf !== undefined;
    const g = this.inspector.clear();
    const show = (
      on: boolean,
      ...objects: { setVisible(v: boolean): unknown }[]
    ) => objects.forEach((o) => o.setVisible(on));

    show(
      Boolean(item),
      this.inspectImage,
      this.nameText,
      this.rarityText,
      this.lastSoldText,
      this.conditionText,
      this.valueText,
      ...this.inspectLabels,
      this.displayLabel,
      this.sellLabel,
      this.noteText,
    );
    this.nothingText.setVisible(!item);
    const fee = backroomItem
      ? expertFee(backroomItem, priceGuide(gameStore.get()))
      : null;
    // Hidden until the Call an Expert skill is bought.
    this.appraiseButton.setVisible(fee !== null && canCallExpert(state));
    this.backroomButtons.forEach((b) =>
      b.setVisible(backroomItem !== undefined),
    );
    show(Boolean(backroomItem), this.dealerText, this.dealerSub);
    this.shelfButtons.forEach((b) => b.setVisible(onShelf));
    this.priceText.setVisible(onShelf);
    if (this.priceZone.input) this.priceZone.input.enabled = onShelf;
    this.drawQuickButtons(onShelf ? shelf : null);
    const junk = junkSale(state.backroom);
    this.junkButton.setLabel(t('shop.sellJunk', { count: junk.count }));
    this.junkButton.setEnabled(junk.count > 0);
    if (!item) {
      this.nothingText.setText(
        this.selection.kind === 'shelf'
          ? t('shop.emptyShelf')
          : t('shop.selectItem'),
      );
      this.nothingText.x = Math.round(
        this.p(ITEM_PANEL.x + ITEM_PANEL.width / 2) -
          this.nothingText.width / 2,
      );
      return;
    }

    const def = itemDefOf(item);
    const color = RARITY_COLORS[def.rarity];
    // The item in a big rarity frame with a soft glow.
    const f = I.frame;
    const fx = this.p(f.x);
    const fy = this.p(f.y);
    const fs = this.p(f.size);
    const ring = Math.max(2, this.p(2));
    g.fillStyle(SHOP_THEME.outline).fillRect(
      fx - ring,
      fy - ring,
      fs + 2 * ring,
      fs + 2 * ring,
    );
    g.fillStyle(color).fillRect(fx, fy, fs, fs);
    g.fillStyle(0x0f1324).fillRect(
      fx + ring,
      fy + ring,
      fs - 2 * ring,
      fs - 2 * ring,
    );
    const scale = Math.max(1, Math.floor((fs * 0.75) / 24));
    // The glow is centred on the item's drawing, not its 24x24 square (A14).
    // iconCentre() measures from the square's bottom middle, and the image's
    // origin is its middle, 12 icon pixels higher.
    const drawn = iconCentre(def.sprite);
    const glowX = fx + fs / 2 + drawn.x * scale;
    const glowY = fy + fs / 2 + (drawn.y + 12) * scale;
    for (const [r, a] of [
      [0.42, 0.1],
      [0.3, 0.12],
      [0.18, 0.14],
    ]) {
      g.fillStyle(color, a).fillCircle(glowX, glowY, fs * r);
    }
    this.inspectImage
      .setTexture(def.sprite)
      .setScale(scale)
      .setPosition(Math.round(fx + fs / 2), Math.round(fy + fs / 2));

    // One line above the chip: the biggest text that fits, and a name too
    // long even for the smallest is shortened.
    let name = itemName(def);
    this.nameText.setText(name);
    for (const style of [
      { font: this.fontFor(this.fontPx), size: this.fontPx },
      bodyFontFor(10 * this.k),
      this.body,
    ]) {
      this.nameText.setFont(style.font, style.size);
      if (this.nameText.width <= this.p(I.infoWidth)) break;
    }
    while (this.nameText.width > this.p(I.infoWidth) && name.length > 4) {
      name = name.slice(0, -1);
      this.nameText.setText(`${name.trimEnd()}...`);
    }
    // The rarity chip: rarity colour with dark text.
    const chipY = this.p(f.y + 23);
    this.rarityText.setText(t(`rarity.${def.rarity}`).toUpperCase());
    const chipH = this.smallTextHeight + this.p(6);
    g.fillStyle(color).fillRect(
      this.p(I.infoX),
      chipY,
      this.rarityText.width + this.p(10),
      chipH,
    );
    this.rarityText.setPosition(this.p(I.infoX) + this.p(5), chipY + this.p(3));

    // What a customer last paid for this kind (E11), right of the chip.
    const lastSold = state.priceBook[item.defId]?.lastSold;
    this.lastSoldText
      .setText(
        lastSold === undefined ? '' : t('shop.lastSold', { price: lastSold }),
      )
      .setVisible(lastSold !== undefined);
    this.lastSoldText.setPosition(
      this.p(I.infoX + I.infoWidth) - this.lastSoldText.width,
      chipY + Math.floor((chipH - this.lastSoldText.height) / 2),
    );

    // Condition: label, "Good - 90%", and 10 segments.
    // "CONDITION ... Good 89%" as in the mockup; the label steps aside if
    // a long word ("Excellent 100%") needs the whole row.
    this.conditionText.setText(conditionText(item.condition));
    this.inspectLabels[0].setText(t('shop.condition'));
    const roomLeft = this.p(I.infoWidth) - this.conditionText.width - this.p(8);
    if (this.inspectLabels[0].width > roomLeft) {
      this.inspectLabels[0].setText('');
    }
    this.conditionText.x =
      this.p(I.infoX + I.infoWidth) - this.conditionText.width;
    const segY = this.p(f.y + 53);
    const segGap = this.p(2);
    const segW = Math.floor((this.p(I.infoWidth) - 9 * segGap) / 10);
    const filled = Math.round(item.condition / 10);
    for (let i = 0; i < 10; i++) {
      g.fillStyle(i < filled ? 0x8bd450 : SHOP_THEME.chip).fillRect(
        this.p(I.infoX) + i * (segW + segGap),
        segY,
        segW,
        this.p(7),
      );
    }

    // Estimated value, with Appraise (E5) when it's hidden.
    g.fillStyle(SHOP_THEME.well).fillRect(
      this.p(I.infoX),
      this.p(f.y + 63),
      this.p(I.infoWidth),
      this.p(33),
    );
    // Just the amount: the label above already says "VALUE".
    const estimate = estimateFor(state, item);
    const range = estimate.kind === 'range';
    this.valueText.setFont(
      range ? this.body.font : this.fontFor(this.fontPx),
      range ? this.body.size : this.fontPx,
    );
    this.valueText.setText(
      estimate.kind === 'exact'
        ? `$${estimate.value}`
        : estimate.kind === 'range'
          ? `$${estimate.low}-$${estimate.high}`
          : '? ? ?',
    );
    if (fee !== null) this.appraiseButton.setLabel(t('shop.appraise', { fee }));

    // The two boxes.
    const boxX = [this.p(PANEL_X), this.p(PANEL_X + I.boxWidth + 6)];
    for (const x of boxX) {
      g.fillStyle(SHOP_THEME.well).fillRect(
        x,
        this.p(I.boxY),
        this.p(I.boxWidth),
        this.p(I.boxHeight),
      );
    }
    const notes = state.priceBook[item.defId];
    if (onShelf) {
      this.displayLabel.setText(t('shop.onShelf'));
      this.sellLabel.setText(t('shop.quickPrice'));
      // The price box.
      const step = this.p(22);
      const left = boxX[0] + this.p(6) + step;
      const width = this.p(I.boxWidth - 12) - 2 * step;
      const rowY = this.p(I.boxY + 30);
      const typing = this.draft !== null;
      g.fillStyle(typing ? 0x2b3458 : 0x0b0f1e).fillRect(
        left,
        rowY - this.p(10),
        width,
        this.p(20),
      );
      const value = typing
        ? `$${this.draft}_`
        : shelf.price > 0
          ? `$${shelf.price}`
          : '$?';
      this.priceText
        .setText(value)
        .setTint(
          !typing && shelf.price === 0 ? SHOP_THEME.label : SHOP_THEME.gold,
        );
      this.priceText.x = Math.round(left + (width - this.priceText.width) / 2);
      // What customers think of the price (E3).
      let note = '';
      let tint: number = SHOP_THEME.label;
      if (shelf.price > 0) {
        const verdict = notebookVerdict(
          item,
          shelf.price,
          notes,
          priceTolerance(),
        );
        if (verdict) {
          note = verdictText(verdict);
          tint = REACTION_COLORS[verdict];
        } else note = t('shop.noReactions');
        const counters = shelfCountersLine(shelf);
        if (counters && (shelf.looks ?? 0) > 0) note += ` - ${counters}`;
      }
      this.noteText.setText(note).setTint(tint);
    } else {
      this.displayLabel.setText(t('shop.display'));
      this.sellLabel.setText(t('shop.sellDealer'));
      this.noteText
        .setText(notebookLines(item, notes, priceTolerance())[0] ?? '')
        .setTint(SHOP_THEME.gold);
      this.noteText.y = this.p(I.boxY + 22);
      this.dealerText.setText(`$${dealerPrice(item)}`);
      this.dealerSub.x = this.dealerText.x;
      this.dealerSub.y = this.dealerText.y + this.textHeight + this.p(4);
      const room = state.displaySlots.includes(null);
      this.toShelfButton.setLabel(
        room ? t('shop.toShelf') : t('shop.shelvesFull'),
      );
      this.toShelfButton.setEnabled(room);
    }
    if (onShelf) this.noteText.y = this.p(I.boxY + 44);
  }

  private drawQuickButtons(
    shelf: { item: ItemInstance; price: number } | null,
  ): void {
    if (!this.quickButtons) return;
    const prices = shelf
      ? quickPrices(
          shelf.item,
          gameStore.get().priceBook[shelf.item.defId],
          priceTolerance(),
          priceGuide(gameStore.get()),
        )
      : null;
    for (const [kind, button] of Object.entries(this.quickButtons) as [
      QuickPrice,
      Button,
    ][]) {
      button.setVisible(prices !== null);
      if (!prices || !shelf) continue;
      const price = prices[kind];
      button.setLabel(
        price === null
          ? t(QUICK_LABELS[kind])
          : `${t(QUICK_LABELS[kind])} $${price}`,
      );
      button.setLabelTint(
        price === null
          ? SHOP_THEME.label
          : price === shelf.price
            ? SHOP_THEME.gold
            : SHOP_THEME.text,
      );
    }
  }
}

/**
 * The y that centres m5x7 capitals drawn at `scale` (7 * scale tall) on
 * centreY, on a whole pixel (the mockup's align-items: center).
 */
function capCentred(centreY: number, scale: number): number {
  return Math.round(centreY - (7 * scale) / 2);
}
