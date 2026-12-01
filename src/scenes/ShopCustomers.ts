import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { SHOP_DAY_MS } from '../data/balance';
import { gameStore } from '../systems/gameStore';
import {
  decisionLine,
  pickCustomerType,
  type CustomerType,
} from '../systems/customers';
import {
  createDayReport,
  recordHaggle,
  recordLook,
  recordVisitor,
  type DayReport,
} from '../systems/dayReport';
import {
  haggleLine,
  settleHaggle,
  visitFactors,
  type Haggle,
} from '../systems/haggle';
import type { Reaction } from '../systems/pricing';
import { createRng, type Rng } from '../systems/rng';
import {
  customerArrivals,
  customerVisit,
  openShop,
  pricedSlots,
  type Visit,
} from '../systems/shop';
import { COLORS } from '../ui/colors';
import { PIXEL_FONT, PIXEL_FONT_SIZE, TEXT_HEIGHT } from '../ui/pixelFont';
import { fontSize, MIN_WIDTH, px } from './layout';

/**
 * Where customers walk, in game pixels inside the content container (set by
 * ShopScene, already scaled by `k`).
 */
export interface ShopFloor {
  /** The container everything is drawn in (placed on the safe area). */
  content: Phaser.GameObjects.Container;
  /** The UI scale (see uiScale in layout.ts) the shop was built at. */
  k: number;
  /** The x of shelf `slot`'s centre. */
  shelfX: (slot: number) => number;
  /** Where customers come in and leave. */
  doorX: number;
  /** The y of customers' feet. */
  feetY: number;
  /** The y of speech bubbles. */
  bubbleY: number;
}

/**
 * Opens the haggle UI for `haggle`; call `done` with the finished haggle
 * (sold, declined or angry) when the player closes it.
 */
export type HaggleHandler = (
  haggle: Haggle,
  done: (final: Haggle) => void,
) => void;

/** Design pixels (960x540) per second; scaled by k like every length. */
const WALK_SPEED = 140;
const LOOK_MS = 900;
const BUBBLE_MS = 1_600;
/** Bubbles stay at least this far from the safe area's edges (design px). */
const BUBBLE_MARGIN = 24;
/** The customer's size in design pixels. */
const CUSTOMER = { width: 20, height: 32 };
/** Placeholder colour per customer type (A6 brings real sprites). */
export const CUSTOMER_COLORS: Record<CustomerType, number> = {
  tourist: 0xd08c5a,
  collector: 0xc77dba,
  bargainHunter: 0x6f9fd8,
};

export const REACTION_COLORS: Record<Reaction, number> = {
  steal: COLORS.barFull,
  fair: COLORS.text,
  pricey: COLORS.gold,
  tooPricey: COLORS.danger,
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
  private readonly onHaggle: HaggleHandler;
  private rng: Rng = createRng(1);
  private arrivals: number[] = [];
  private elapsed = 0;
  private speed = 1;
  private state: 'before' | 'open' | 'closing' | 'closed' = 'before';
  /** True while a haggle is open: the day's clock and everyone else wait. */
  private haggling = false;
  /** Customers in the shop right now. */
  private inside = 0;
  /** Today's report, filled as customers come and go. */
  report: DayReport = createDayReport();
  /** The generated customer texture for this UI scale. */
  private readonly texture: string;

  constructor(
    scene: Phaser.Scene,
    floor: ShopFloor,
    onVisit: (visit: Visit | null) => void,
    onHaggle: HaggleHandler,
  ) {
    this.scene = scene;
    this.floor = floor;
    this.onVisit = onVisit;
    this.onHaggle = onHaggle;
    const p = (length: number) => px(length, floor.k);
    const width = p(CUSTOMER.width);
    const height = p(CUSTOMER.height);
    // One texture per size, so a different UI scale doesn't reuse a wrong one.
    this.texture = `customer-${width}x${height}`;
    if (!scene.textures.exists(this.texture)) {
      // A white 20x32 body with a skin-coloured head, tinted per customer.
      const g = scene.make.graphics({}, false);
      g.fillStyle(0xffffff).fillRect(0, p(10), width, height - p(10));
      g.fillStyle(0xe8d0b0).fillRect(p(4), 0, width - 2 * p(4), p(10));
      g.generateTexture(this.texture, width, height);
      g.destroy();
    }
  }

  /** A design length (960x540 pixels) at the shop's UI scale. */
  private p(length: number): number {
    return px(length, this.floor.k);
  }

  /** True from opening until the last customer has left. */
  get isOpen(): boolean {
    return this.state === 'open' || this.state === 'closing';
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
    this.arrivals = customerArrivals(this.rng, SHOP_DAY_MS);
    this.elapsed = 0;
    this.inside = 0;
    this.report = createDayReport();
    this.state = 'open';
    return true;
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
    if (this.haggling) return false;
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
    const { content, doorX, feetY } = this.floor;
    // Each customer picks a priced shelf as they walk in.
    const priced = pricedSlots(gameStore.get());
    const slot = priced.length > 0 ? this.rng.pick(priced) : null;
    const targetX =
      this.floor.shelfX(slot ?? 0) + this.rng.int(-this.p(12), this.p(12));
    const type = pickCustomerType(this.rng, visitFactors(gameStore.get()));
    recordVisitor(this.report, type);
    this.inside++;

    const customer = this.scene.add
      .image(doorX, feetY, this.texture)
      .setOrigin(0.5, 1)
      .setTint(CUSTOMER_COLORS[type]);
    content.add(customer);

    // After their bubble, they walk back out.
    const leave = () =>
      this.scene.time.delayedCall(BUBBLE_MS, () =>
        this.walk(customer, doorX, () => {
          customer.destroy();
          this.inside--;
        }),
      );
    this.walk(customer, targetX, () => {
      this.scene.time.delayedCall(LOOK_MS, () => {
        if (slot === null) {
          this.bubble(targetX, 'Nothing for sale?', COLORS.textDim);
          leave();
        } else {
          this.look(slot, type, leave);
        }
      });
    });
  }

  /**
   * The customer judges the shelf's price now (it may have changed on the
   * way), then `leave` sends them out: at once, or after a haggle.
   */
  private look(slot: number, type: CustomerType, leave: () => void): void {
    let visit: Visit | null = null;
    gameStore.update((state) => {
      visit = customerVisit(state, slot, type, this.rng, { canHaggle: true });
    });
    const result = visit as Visit | null;
    const x = this.floor.shelfX(slot);
    if (!result) {
      this.bubble(x, "Oh, it's gone.", COLORS.textDim);
    } else if (result.haggle) {
      recordLook(this.report, result);
      this.haggle(slot, result.haggle, leave);
      this.onVisit(result);
      return;
    } else {
      recordLook(this.report, result);
      this.bubble(
        x,
        decisionLine(result.reaction, result.reason),
        REACTION_COLORS[result.reaction],
      );
      if (result.buys) {
        this.moneyPop(x, result.price);
        playSfx('cashRegister');
      } else if (result.reaction === 'tooPricey') {
        playSfx('customerAngry');
      }
    }
    this.onVisit(result);
    leave();
  }

  /**
   * E4: the day pauses while the shop haggles over shelf `slot`. When the
   * haggle ends, it's written into the save, the customer says their last
   * line (and pays, or grumbles) and leaves.
   */
  private haggle(slot: number, haggle: Haggle, leave: () => void): void {
    this.setPaused(true);
    this.onHaggle(haggle, (final) => {
      this.setPaused(false);
      let settled = false;
      gameStore.update((state) => {
        settled = settleHaggle(state, slot, final);
      });
      const x = this.floor.shelfX(slot);
      if (!settled) {
        this.bubble(x, "Oh, it's gone.", COLORS.textDim);
      } else {
        recordHaggle(this.report, final);
        const tint =
          final.status === 'sold'
            ? COLORS.barFull
            : final.status === 'angry'
              ? COLORS.danger
              : COLORS.textDim;
        this.bubble(x, haggleLine(final), tint);
        if (final.status === 'sold' && final.price !== null) {
          this.moneyPop(x, final.price);
          playSfx('cashRegister');
        } else if (final.status === 'angry') {
          playSfx('customerAngry');
        }
      }
      leave();
    });
  }

  /** Freezes (or unfreezes) every walk, look and bubble, and the day clock. */
  private setPaused(paused: boolean): void {
    this.haggling = paused;
    this.scene.time.paused = paused;
    if (paused) this.scene.tweens.pauseAll();
    else this.scene.tweens.resumeAll();
  }

  private walk(
    customer: Phaser.GameObjects.Image,
    x: number,
    onDone: () => void,
  ): void {
    this.scene.tweens.add({
      targets: customer,
      x,
      duration: (Math.abs(customer.x - x) / this.p(WALK_SPEED)) * 1000,
      onComplete: onDone,
    });
  }

  /** A speech bubble over a shelf: dark box, coloured text, gone after a moment. */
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
    const box = this.scene.add
      .rectangle(
        label.x - padX,
        label.y - Math.floor((height - textHeight) / 2),
        label.width + 2 * padX,
        height,
        0x111518,
      )
      .setOrigin(0)
      .setStrokeStyle(1, tint);
    this.floor.content.add([box, label]);
    this.scene.time.delayedCall(BUBBLE_MS, () => {
      box.destroy();
      label.destroy();
    });
  }

  /** "+$X" rising from the shelf after a sale. */
  private moneyPop(x: number, price: number): void {
    const pop = this.scene.add
      .bitmapText(
        0,
        this.floor.bubbleY + this.p(28),
        PIXEL_FONT,
        `+$${price}`,
        fontSize(PIXEL_FONT_SIZE, this.floor.k),
      )
      .setTint(COLORS.gold);
    pop.x = Math.round(x - pop.width / 2);
    this.floor.content.add(pop);
    this.scene.tweens.add({
      targets: pop,
      y: pop.y - this.p(24),
      alpha: 0,
      duration: 1_200,
      onComplete: () => pop.destroy(),
    });
  }
}
