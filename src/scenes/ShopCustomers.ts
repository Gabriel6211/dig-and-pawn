import Phaser from 'phaser';
import { t } from '../i18n';
import { playSfx } from '../audio/audio';
import { SHOP_DAY_MS } from '../data/balance';
import type { SpriteSheetKey } from '../data/spriteSheets';
import { SALE_COINS } from '../data/juice';
import { gameStore } from '../systems/gameStore';
import {
  decisionLine,
  pickCustomerType,
  type CustomerType,
} from '../systems/customers';
import {
  createDayReport,
  recordLook,
  recordVisitor,
  type DayReport,
} from '../systems/dayReport';
import type { Reaction } from '../systems/pricing';
import { createRng, type Rng } from '../systems/rng';
import {
  customerArrivals,
  customerVisit,
  openShop,
  pricedSlots,
  type Visit,
} from '../systems/shop';
import { todaysEvent, withoutEvent } from '../systems/dailyEvents';
import { perkLevelLines } from '../systems/shopGoals';
import { withoutPerks } from '../systems/shopPerks';
import { getModifiers, type Modifiers } from '../systems/upgrades';
import { COLORS, paletteColor } from '../ui/colors';
import { drawTicket, PAPER, TIP_WEIGHT } from '../ui/menuStyle';
import { PIXEL_FONT, PIXEL_FONT_SIZE, TEXT_HEIGHT } from '../ui/pixelFont';
import { fontSize, MIN_WIDTH, px, shopSpriteScale } from './layout';
import { addAsepriteSprite } from './sprites';
import { burst } from './effects';

/**
 * Where customers walk, in game pixels inside the content container (set by
 * ShopScene, already scaled by `k`).
 */
export interface ShopFloor {
  /** The container everything is drawn in (placed on the safe area). */
  content: Phaser.GameObjects.Container;
  /** Above the customers: speech bubbles and money pop-ups, never covered. */
  overlay: Phaser.GameObjects.Container;
  /** The UI scale (see uiScale in layout.ts) the shop was built at. */
  k: number;
  /** The x of shelf `slot`'s centre. */
  shelfX: (slot: number) => number;
  /** Where customers come in and leave: the door's middle... */
  doorX: number;
  /** ...and its threshold, where the back wall meets the floor. */
  doorY: number;
  /** The y of customers' feet. */
  feetY: number;
  /** The y of speech bubbles. */
  bubbleY: number;
}

/** Design pixels (960x540) per second; scaled by k like every length. */
const WALK_SPEED = 140;
const LOOK_MS = 900;
const BUBBLE_MS = 1_600;
/** Bubbles stay at least this far from the safe area's edges (design px). */
const BUBBLE_MARGIN = 24;
/**
 * Each customer type's sprite sheet (A6): made by the owner with an image AI
 * and converted by scripts/convert-customers.mjs, like the player. Tags:
 * idle-right, walk-right (mirrored to walk left), idle-up / walk-up (from
 * behind, e.g. looking into a case) and idle-down / walk-down (facing you).
 */
export const CUSTOMER_SHEETS: Record<CustomerType, SpriteSheetKey> = {
  tourist: 'char-tourist',
  collector: 'char-collector',
  bargainHunter: 'char-bargain-hunter',
};
/** Each customer type's colour, behind their portrait. */
export const CUSTOMER_COLORS: Record<CustomerType, number> = {
  tourist: 0xd08c5a,
  collector: 0xc77dba,
  bargainHunter: 0x6f9fd8,
};

/** The "+$X tip" popup (E7): light teal, apart from the sale's gold. */
const TIP_COLOR = 0x7fd8d0;
/** How long after the sale's "+$X" the tip pops up (day-clock ms). */
const TIP_DELAY_MS = 450;

export const REACTION_COLORS: Record<Reaction, number> = {
  steal: COLORS.barFull,
  fair: COLORS.text,
  pricey: COLORS.gold,
  tooPricey: COLORS.danger,
};

/** The same, dark enough to read on paper (speech bubbles, the day report). */
export const REACTION_INK: Record<Reaction, number> = {
  steal: paletteColor('F'),
  fair: PAPER.value,
  pricey: paletteColor('r'),
  tooPricey: PAPER.red,
};

/**
 * One shop day (C8, E2): a minute of customers who walk to a shelf, react to
 * its price, maybe buy, and leave. The rules (customer types, buying, the
 * notebook, the day report) live in systems/; this only schedules and
 * animates them. When the clock runs out the door closes, the customers
 * still inside finish their visit, and then the day is over.
 *
 * Time: `update(delta)` advances the day's clock at the current speed, and
 * the scene's tweens and timers run at the same speed, so fast-forward
 * speeds everything up together.
 */
export class ShopCustomers {
  private readonly scene: Phaser.Scene;
  private readonly floor: ShopFloor;
  private readonly onVisit: (visit: Visit | null) => void;
  private rng: Rng = createRng(1);
  /** The upgrades' and today's event's bonuses, read when the shop opens. */
  private modifiers: Modifiers = getModifiers(gameStore.get());
  private arrivals: number[] = [];
  private elapsed = 0;
  private speed = 1;
  private paused = false;
  private state: 'before' | 'open' | 'closing' | 'closed' = 'before';
  /** Customers in the shop right now. */
  private inside = 0;
  /** Today's report, filled as customers come and go. */
  report: DayReport = createDayReport();

  constructor(
    scene: Phaser.Scene,
    floor: ShopFloor,
    onVisit: (visit: Visit | null) => void,
  ) {
    this.scene = scene;
    this.floor = floor;
    this.onVisit = onVisit;
  }

  /** A design length (960x540 pixels) at the shop's UI scale. */
  private p(length: number): number {
    return px(length, this.floor.k);
  }

  /** True from opening until the last customer has left. */
  get isOpen(): boolean {
    return this.state === 'open' || this.state === 'closing';
  }

  /** The door is shut and the last customers are finishing. */
  get isClosing(): boolean {
    return this.state === 'closing';
  }

  /** Day-clock ms left (the clock runs faster on fast-forward). */
  get remainingMs(): number {
    return Math.max(0, SHOP_DAY_MS - this.elapsed);
  }

  get currentSpeed(): number {
    return this.speed;
  }

  /**
   * Opens the shop for today (marks the day as used in the save) and plans
   * the customers. Returns false if today's shop day was already used.
   */
  open(): boolean {
    let opened = false;
    gameStore.update((state) => {
      opened = openShop(state);
    });
    if (!opened) return false;
    this.rng = createRng(Date.now() >>> 0);
    // Bright Lights (P3) bring more customers; the Glass Cabinet (a set reward,
    // P10) more collectors;
    // a festival (P8) more customers, mostly tourists.
    this.modifiers = getModifiers(gameStore.get());
    this.arrivals = customerArrivals(
      this.rng,
      SHOP_DAY_MS,
      this.modifiers.customersPerDay,
    );
    this.elapsed = 0;
    this.inside = 0;
    // The upgrades' bonuses, told apart from today's event and the perks (E9).
    const state = gameStore.get();
    this.report = createDayReport(
      getModifiers(withoutPerks(withoutEvent(state))),
      todaysEvent(state),
      perkLevelLines(state),
    );
    this.state = 'open';
    return true;
  }

  /** Closes early: nobody else comes in, and those inside finish their visit. */
  closeEarly(): void {
    if (this.state !== 'open') return;
    this.arrivals = [];
    this.elapsed = SHOP_DAY_MS;
    this.state = 'closing';
  }

  /** Stops and restarts everyone (R2: while the tutorial explains something). */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.scene.time.paused = paused;
    if (paused) {
      this.scene.tweens.pauseAll();
      this.scene.anims.pauseAll();
    } else {
      this.scene.tweens.resumeAll();
      this.scene.anims.resumeAll();
    }
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.scene.time.timeScale = speed;
    this.scene.tweens.timeScale = speed;
  }

  /**
   * Call every frame with Phaser's delta (ms). Returns true when the day just
   * ended: the clock ran out and the last customer has left.
   */
  update(delta: number): boolean {
    if (this.paused) return false;
    if (this.state === 'open') {
      this.elapsed += delta * this.speed;
      while (this.arrivals.length > 0 && this.arrivals[0] <= this.elapsed) {
        this.arrivals.shift();
        this.spawn();
      }
      if (this.elapsed >= SHOP_DAY_MS) this.state = 'closing';
    }
    if (this.state === 'closing' && this.inside === 0) {
      this.state = 'closed';
      return true;
    }
    return false;
  }

  private spawn(): void {
    const { content, doorX, doorY, feetY } = this.floor;
    // Each customer picks a priced shelf as they walk in.
    const priced = pricedSlots(gameStore.get());
    const slot = priced.length > 0 ? this.rng.pick(priced) : null;
    const targetX =
      this.floor.shelfX(slot ?? 0) + this.rng.int(-this.p(12), this.p(12));
    const type = pickCustomerType(this.rng, this.modifiers);
    recordVisitor(this.report, type);
    this.inside++;

    // Big and close up, like you behind the counter (shop redesign).
    const customer = addAsepriteSprite(
      this.scene,
      doorX,
      doorY,
      CUSTOMER_SHEETS[type],
      'idle-down',
    ).setScale(shopSpriteScale(this.floor.k));
    content.add(customer);

    // In through the door: step out of the doorway onto the floor, then
    // over to the shelf. Leaving is the same the other way round.
    customer.setAlpha(0);
    this.scene.tweens.add({ targets: customer, alpha: 1, duration: 200 });
    this.step(customer, feetY, 'walk-down', () =>
      this.walk(customer, targetX, () => {
        // Turned to the case, looking at the item.
        customer.setFlipX(false).play('idle-up');
        this.scene.time.delayedCall(LOOK_MS, () => {
          if (slot === null) {
            this.bubble(targetX, t('customer.nothing'), PAPER.label);
          } else {
            this.look(slot, type);
          }
          this.scene.time.delayedCall(BUBBLE_MS, () =>
            this.walk(customer, doorX, () =>
              this.step(customer, doorY, 'walk-up', () => {
                this.scene.tweens.add({
                  targets: customer,
                  alpha: 0,
                  duration: 200,
                  onComplete: () => {
                    customer.destroy();
                    this.inside--;
                  },
                });
              }),
            ),
          );
        });
      }),
    );
  }

  /** The customer judges the shelf's price now (it may have changed on the way). */
  private look(slot: number, type: CustomerType): void {
    let visit: Visit | null = null;
    gameStore.update((state) => {
      visit = customerVisit(state, slot, type, this.rng);
    });
    const result = visit as Visit | null;
    const x = this.floor.shelfX(slot);
    if (!result) {
      this.bubble(x, t('customer.gone'), PAPER.label);
    } else {
      recordLook(this.report, result);
      this.bubble(
        x,
        decisionLine(result.reaction, result.reason),
        REACTION_INK[result.reaction],
      );
      if (result.buys) {
        this.moneyPop(x, `+$${result.price}`, COLORS.gold);
        this.coins(x);
        playSfx('cashRegister');
        const { tip } = result;
        if (tip > 0) {
          // A moment later, so it reads as something extra.
          this.scene.time.delayedCall(TIP_DELAY_MS, () => {
            this.moneyPop(x, t('customer.tip', { tip }), TIP_COLOR);
            playSfx('tipCoin');
          });
        }
      } else if (result.reaction === 'tooPricey') {
        playSfx('customerAngry');
      }
    }
    this.onVisit(result);
  }

  private walk(
    customer: Phaser.GameObjects.Sprite,
    x: number,
    onDone: () => void,
  ): void {
    // The art faces right; mirror it to walk left.
    customer.setFlipX(x < customer.x);
    customer.play({ key: 'walk-right', repeat: -1 });
    this.scene.tweens.add({
      targets: customer,
      x,
      duration: (Math.abs(customer.x - x) / this.p(WALK_SPEED)) * 1000,
      onComplete: onDone,
    });
  }

  /** Walks the customer straight up or down the floor to `y`, facing that way. */
  private step(
    customer: Phaser.GameObjects.Sprite,
    y: number,
    facing: 'walk-up' | 'walk-down',
    onDone: () => void,
  ): void {
    customer.setFlipX(false).play({ key: facing, repeat: -1 });
    this.scene.tweens.add({
      targets: customer,
      y,
      duration: (Math.abs(customer.y - y) / this.p(WALK_SPEED)) * 1000,
      onComplete: onDone,
    });
  }

  /** A speech bubble over a shelf: a paper ticket, coloured ink, gone after a moment. */
  private bubble(x: number, text: string, tint: number): void {
    const size = fontSize(PIXEL_FONT_SIZE, this.floor.k);
    const textHeight = (TEXT_HEIGHT * size) / PIXEL_FONT_SIZE;
    const label = this.scene.add
      .bitmapText(0, this.floor.bubbleY, PIXEL_FONT, text, size)
      .setTint(tint);
    // Centred over the shelf, but kept inside the safe area.
    label.x = Phaser.Math.Clamp(
      Math.round(x - label.width / 2),
      this.p(BUBBLE_MARGIN),
      this.p(MIN_WIDTH - BUBBLE_MARGIN) - label.width,
    );
    // Text grows in whole steps, so make sure the box still fits it.
    const height = Math.max(this.p(24), textHeight + 8);
    const padX = this.p(6);
    const box = this.scene.add.graphics();
    drawTicket(
      box,
      label.x - padX,
      label.y - Math.floor((height - textHeight) / 2),
      label.width + 2 * padX,
      height,
      this.floor.k,
      TIP_WEIGHT,
    );
    this.floor.overlay.add([box, label]);
    this.scene.time.delayedCall(BUBBLE_MS, () => {
      box.destroy();
      label.destroy();
    });
  }

  /** A little fountain of gold coins from the shelf on a sale (A10). */
  private coins(x: number): void {
    const { content, k, bubbleY } = this.floor;
    // The particles aren't in the container, so find its place on screen.
    const at = content
      .getWorldTransformMatrix()
      .transformPoint(x, bubbleY + this.p(36));
    burst(this.scene, at.x, at.y, {
      count: SALE_COINS,
      colors: ['Y', 'y', 'O'],
      size: Math.max(2, Math.round(3 * k)),
      speed: [this.p(120), this.p(220)],
      angle: [240, 300],
      gravity: this.p(700),
      lifespanMs: 700,
    });
  }

  /** Text like "+$X" rising from the shelf after a sale (or a tip). */
  private moneyPop(x: number, text: string, tint: number): void {
    const pop = this.scene.add
      .bitmapText(
        0,
        this.floor.bubbleY + this.p(28),
        PIXEL_FONT,
        text,
        fontSize(PIXEL_FONT_SIZE, this.floor.k),
      )
      .setTint(tint);
    pop.x = Math.round(x - pop.width / 2);
    this.floor.overlay.add(pop);
    this.scene.tweens.add({
      targets: pop,
      y: pop.y - this.p(24),
      alpha: 0,
      duration: 1_200,
      onComplete: () => pop.destroy(),
    });
  }
}
