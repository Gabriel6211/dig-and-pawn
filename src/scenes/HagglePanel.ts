import Phaser from 'phaser';
import { HAGGLE_SLIDER_TOP } from '../data/balance';
import { CUSTOMER_TYPE_NAMES } from '../systems/customers';
import {
  acceptOffer,
  counterOffer,
  declineHaggle,
  haggleLine,
  haggleMood,
  type Haggle,
  type Mood,
} from '../systems/haggle';
import { Button } from '../ui/Button';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { itemDefOf } from '../ui/itemCard';
import { PIXEL_FONT, PIXEL_FONT_SIZE } from '../ui/pixelFont';
import { fontSize, MIN_HEIGHT, MIN_WIDTH, px } from './layout';
import { CUSTOMER_COLORS } from './ShopCustomers';

// Sizes in design pixels of the 960x540 safe area, scaled by k with px().
const WIDTH = 640;
const HEIGHT = 320;
const PADDING = 20;
const PORTRAIT = { width: 96, height: 128, head: 40 };
/** The right-hand column starts this far in from the panel's left edge. */
const COLUMN_X = PADDING + PORTRAIT.width + 24;
/** Each row's y, from the top padding. */
const ROW = {
  item: 0,
  value: 26,
  mood: 58,
  offer: 92,
  patience: 122,
  price: 156,
  slider: 186,
};
const PATIENCE_BAR = { x: 110, width: 200, height: 12 };
const SLIDER = { height: 6, knobWidth: 10, knobHeight: 22 };
const BUTTON = { width: 196, height: 32, gap: 12 };

const MOOD_COLORS: Record<Mood, number> = {
  happy: COLORS.barFull,
  calm: COLORS.text,
  impatient: COLORS.gold,
  cross: COLORS.danger,
  angry: COLORS.danger,
};

/**
 * The haggle (E4): a client wants a rare-or-better shelf item and makes an
 * offer. You pick a price on the slider and counter, take their offer, or
 * decline. Their patience bar and mood line show how far you can push.
 * When it ends, the result shows with an OK button; closing hands the final
 * Haggle back to the shop, which settles it and lets the client leave.
 *
 * The rules live in systems/haggle.ts; this only draws and takes input.
 * Keys (sent by ShopScene.handleKey while it's open): Left/Right move the
 * price (Shift: $10 steps), Enter counters, A takes their offer, Esc
 * declines. Once it's over, Enter, Space or Esc closes it.
 */
export class HagglePanel {
  private readonly root: Phaser.GameObjects.Container;
  private readonly onClose: (haggle: Haggle) => void;
  private readonly k: number;
  private haggle: Haggle;
  /** The price on the slider. */
  private price: number;
  /** The slider's highest price. */
  private readonly top: number;
  private closed = false;
  private dragging = false;

  private readonly moodText: Phaser.GameObjects.BitmapText;
  private readonly offerText: Phaser.GameObjects.BitmapText;
  private readonly priceText: Phaser.GameObjects.BitmapText;
  private readonly patienceFill: Phaser.GameObjects.Rectangle;
  private readonly knob: Phaser.GameObjects.Rectangle;
  private readonly track: Phaser.GameObjects.Rectangle;
  private readonly counterButton: Button;
  private readonly acceptButton: Button;
  private readonly declineButton: Button;
  private readonly okButton: Button;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    haggle: Haggle,
    /** What the player knows of the item's value, e.g. "Est. $40-$95". */
    valueText: string,
    onClose: (haggle: Haggle) => void,
    /** The shop's UI scale (see uiScale in layout.ts). */
    k = 1,
  ) {
    this.haggle = haggle;
    this.onClose = onClose;
    this.k = k;
    this.top = Math.round(
      Math.max(haggle.asking, haggle.offer) * HAGGLE_SLIDER_TOP,
    );
    this.price = haggle.asking;
    this.root = scene.add.container();
    parent.add(this.root);

    const p = (length: number) => this.p(length);
    const size = fontSize(PIXEL_FONT_SIZE, k);
    const x = Math.floor((p(MIN_WIDTH) - p(WIDTH)) / 2);
    const y = Math.round((p(MIN_HEIGHT) - p(HEIGHT)) / 2);
    const top = y + p(PADDING);
    const colX = x + p(COLUMN_X);
    const text = (tx: number, ty: number, s: string, tint: number) => {
      const t = scene.add.bitmapText(tx, ty, PIXEL_FONT, s, size).setTint(tint);
      this.root.add(t);
      return t;
    };

    // A dark layer bigger than any screen, which eats clicks.
    const shade = scene.add
      .rectangle(
        -5000,
        -5000,
        10000 + p(MIN_WIDTH),
        10000 + p(MIN_HEIGHT),
        0,
        0.6,
      )
      .setOrigin(0)
      .setInteractive();
    const box = scene.add
      .rectangle(x, y, p(WIDTH), p(HEIGHT), 0x111518)
      .setOrigin(0)
      .setStrokeStyle(1, COLORS.gold);
    this.root.add([shade, box]);

    // Portrait placeholder: the customer's body and head, big (A6 draws them).
    const color = CUSTOMER_COLORS[haggle.customer];
    const portraitX = x + p(PADDING);
    this.root.add([
      scene.add
        .rectangle(
          portraitX,
          top + p(PORTRAIT.head),
          p(PORTRAIT.width),
          p(PORTRAIT.height - PORTRAIT.head),
          color,
        )
        .setOrigin(0),
      scene.add
        .rectangle(
          portraitX + p(20),
          top,
          p(PORTRAIT.width - 40),
          p(PORTRAIT.head),
          0xe8d0b0,
        )
        .setOrigin(0),
    ]);
    const name = CUSTOMER_TYPE_NAMES[haggle.customer].one;
    // One word per line, centred under the portrait ("Bargain hunter" is wider
    // than the portrait and would run into the right-hand column).
    capitalise(name)
      .split(' ')
      .forEach((word, i) => {
        const caption = text(
          0,
          top + p(PORTRAIT.height + 8 + i * 20),
          word,
          color,
        );
        caption.x =
          portraitX + Math.floor((p(PORTRAIT.width) - caption.width) / 2);
      });

    const def = itemDefOf(haggle.item);
    const itemText = text(
      colX,
      top + p(ROW.item),
      def.name,
      RARITY_COLORS[def.rarity],
    );
    text(
      itemText.x + itemText.width + p(16),
      top + p(ROW.item),
      `asking $${haggle.asking}`,
      COLORS.textDim,
    );
    text(colX, top + p(ROW.value), valueText, COLORS.textDim);
    this.moodText = text(colX, top + p(ROW.mood), '', COLORS.text);
    this.offerText = text(colX, top + p(ROW.offer), '', COLORS.gold);

    text(colX, top + p(ROW.patience), 'Patience', COLORS.text);
    const barX = colX + p(PATIENCE_BAR.x);
    const barY = top + p(ROW.patience);
    this.root.add(
      scene.add
        .rectangle(
          barX,
          barY,
          p(PATIENCE_BAR.width),
          p(PATIENCE_BAR.height),
          COLORS.barEmpty,
        )
        .setOrigin(0),
    );
    this.patienceFill = scene.add
      .rectangle(barX, barY, 1, p(PATIENCE_BAR.height), COLORS.barFull)
      .setOrigin(0);
    this.root.add(this.patienceFill);

    this.priceText = text(colX, top + p(ROW.price), '', COLORS.text);

    // The slider: a track you click or drag along, and a knob.
    const trackWidth = x + p(WIDTH) - p(PADDING) - colX;
    const trackY = top + p(ROW.slider) + Math.floor(p(SLIDER.knobHeight) / 2);
    this.track = scene.add
      .rectangle(colX, trackY, trackWidth, p(SLIDER.height), COLORS.barEmpty)
      .setOrigin(0, 0.5);
    // A taller see-through strip makes the track easy to grab.
    const grab = scene.add
      .rectangle(colX, trackY, trackWidth, p(SLIDER.knobHeight + 8), 0, 0)
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true });
    this.knob = scene.add
      .rectangle(
        colX,
        trackY,
        p(SLIDER.knobWidth),
        p(SLIDER.knobHeight),
        COLORS.gold,
      )
      .setOrigin(0.5);
    this.root.add([this.track, grab, this.knob]);
    grab.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.dragging = true;
      this.slideTo(pointer);
    });
    const onMove = (pointer: Phaser.Input.Pointer) => {
      if (this.dragging && pointer.isDown) this.slideTo(pointer);
    };
    const onUp = () => (this.dragging = false);
    scene.input.on('pointermove', onMove);
    scene.input.on('pointerup', onUp);
    this.root.once(Phaser.GameObjects.Events.DESTROY, () => {
      scene.input.off('pointermove', onMove);
      scene.input.off('pointerup', onUp);
    });

    // Buttons along the bottom.
    const buttonY =
      y + p(HEIGHT) - p(PADDING) - Math.floor(p(BUTTON.height) / 2);
    const centre = Math.floor(p(MIN_WIDTH) / 2);
    const step = p(BUTTON.width + BUTTON.gap);
    const button = (bx: number, label: string, onClick: () => void) => {
      const b = new Button(scene, bx, buttonY, {
        label,
        width: p(BUTTON.width),
        height: p(BUTTON.height),
        fontSize: size,
        onClick,
      });
      this.root.add(b);
      return b;
    };
    this.counterButton = button(centre - step, '', () => this.counter());
    this.acceptButton = button(centre, '', () => this.accept());
    this.declineButton = button(centre + step, 'No deal (Esc)', () =>
      this.decline(),
    );
    this.okButton = button(centre, 'OK', () => this.close());

    this.redraw();
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  /** ShopScene sends every key here while the panel is open. */
  handleKey(event: KeyboardEvent): void {
    if (this.haggle.status !== 'open') {
      if (
        event.key === 'Enter' ||
        event.key === ' ' ||
        event.key === 'Escape'
      ) {
        this.close();
      }
      return;
    }
    const step = event.shiftKey ? 10 : 1;
    switch (event.key) {
      case 'ArrowLeft':
        this.setPrice(this.price - step);
        break;
      case 'ArrowRight':
        this.setPrice(this.price + step);
        break;
      case 'Enter':
        this.counter();
        break;
      case 'a':
      case 'A':
        this.accept();
        break;
      case 'Escape':
        this.decline();
        break;
      default:
        break;
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.root.destroy();
    this.onClose(this.haggle);
  }

  private p(length: number): number {
    return px(length, this.k);
  }

  /** The lowest price worth asking: a dollar over their offer. */
  private get bottom(): number {
    return Math.min(this.haggle.offer + 1, this.top);
  }

  private setPrice(price: number): void {
    this.price = Phaser.Math.Clamp(Math.round(price), this.bottom, this.top);
    this.redraw();
  }

  private slideTo(pointer: Phaser.Input.Pointer): void {
    if (this.haggle.status !== 'open') return;
    // The pointer in the panel's own coordinates (the shop content is offset).
    const local = this.root
      .getWorldTransformMatrix()
      .applyInverse(pointer.x, pointer.y);
    const t = Phaser.Math.Clamp(
      (local.x - this.track.x) / this.track.width,
      0,
      1,
    );
    this.setPrice(this.bottom + t * (this.top - this.bottom));
  }

  private counter(): void {
    this.apply(counterOffer(this.haggle, this.price));
  }

  private accept(): void {
    this.apply(acceptOffer(this.haggle));
  }

  private decline(): void {
    this.apply(declineHaggle(this.haggle));
  }

  private apply(next: Haggle): void {
    this.haggle = next;
    // Their offer may have risen past the slider.
    this.price = Phaser.Math.Clamp(this.price, this.bottom, this.top);
    this.redraw();
  }

  private redraw(): void {
    const h = this.haggle;
    this.moodText
      .setText(`"${haggleLine(h)}"`)
      .setTint(MOOD_COLORS[haggleMood(h)]);
    this.offerText.setText(
      h.status === 'sold' && h.price !== null
        ? `Sold for $${h.price}`
        : `Their offer: $${h.offer}`,
    );
    this.patienceFill.setSize(
      Math.max(1, Math.round(this.p(PATIENCE_BAR.width) * h.patience)),
      this.p(PATIENCE_BAR.height),
    );
    this.patienceFill.setVisible(h.patience > 0);
    this.patienceFill.fillColor =
      h.patience > 0.6
        ? COLORS.barFull
        : h.patience > 0.3
          ? COLORS.gold
          : COLORS.danger;
    this.priceText.setText(`Your price: $${this.price}`);
    const range = this.top - this.bottom;
    const t = range > 0 ? (this.price - this.bottom) / range : 0;
    this.knob.x = Math.round(this.track.x + t * this.track.width);

    const open = h.status === 'open';
    this.counterButton.setLabel(`Ask $${this.price} (Enter)`).setVisible(open);
    this.acceptButton.setLabel(`Take $${h.offer} (A)`).setVisible(open);
    this.declineButton.setVisible(open);
    this.okButton.setVisible(!open);
    this.knob.setVisible(open);
  }
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
