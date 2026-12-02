import Phaser from 'phaser';
import { playSfx } from '../audio/audio';
import { LOCATIONS } from '../data/locations';
import {
  MAP_ANIMATIONS,
  MAP_BACKGROUND,
  MAP_CENTRE,
  MAP_PINS,
  MAP_PLACES,
  placeArt,
} from '../data/locationMap';
import { isDiscovered } from '../systems/collection';
import { gameStore } from '../systems/gameStore';
import { locationFinds, notableItems } from '../systems/locationFinds';
import {
  bestUnlockedLocation,
  isLocationUnlocked,
  locationAction,
  locationById,
  requiredDetectorName,
  unlockLocation,
} from '../systems/locations';
import type { ItemDef } from '../types/items';
import type { LocationDef } from '../types/locations';
import { Button } from '../ui/Button';
import { COLORS, paletteColor, RARITY_COLORS } from '../ui/colors';
import { HUD_BAND_HEIGHT, HUD_MARGIN, HUD_TEXT_SIZE } from '../ui/hud';
import {
  frameKey,
  ITEM_SLOT_SIZE,
  ItemSlot,
  itemSlotScale,
} from '../ui/itemArt';
import { claimKey, Menu } from '../ui/Menu';
import { bodyFontFor, PIXEL_FONT } from '../ui/pixelFont';
import { pixelFrame, SHOP_THEME } from '../ui/shopTheme';
import { burst } from './effects';
import { fontSize, px, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type MapData, type RunData } from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

// The details panel in the 960x540 design; px() scales it by the UI scale k.
// Its y numbers are from the panel's top.
const PANEL = { width: 300, pad: 16, margin: 16 };
const NAME_Y = 16;
const DESCRIPTION_Y = 42;
const WELL = { y: 78, height: 46 };
const FACTS_Y = 138;
const FACT_LINE = 18;
const NOTABLE_Y = 202;
const GRID = { y: 222, step: 66, columns: 4 };
const ITEM_NAME_Y = 358;
const ACTION = { height: 42, bottom: 16 };
/** A name plate's padding, and the space between its two lines. */
const PLATE = { x: 8, y: 6, gap: 6 };

/** One place's objects on the map. */
interface Place {
  location: LocationDef;
  landmark: Phaser.GameObjects.Image;
  pin: Phaser.GameObjects.Image;
  plate: Phaser.GameObjects.Graphics;
  name: Phaser.GameObjects.BitmapText;
  cost: Phaser.GameObjects.BitmapText;
  /** The plate's clickable area. */
  zone: Phaser.GameObjects.Zone;
}

/** A fact in the panel: a label on the left, a value on the right. */
interface Fact {
  label: string;
  value: string;
  color: number;
}

/**
 * Location select (P5): the island map with a pin per location. Select one to
 * see what's there, then go detecting, unlock it, or go and buy the detector
 * it needs. Rules: systems/locations.ts and systems/locationFinds.ts.
 *
 * The map is drawn at 1x whatever the window's size (a bigger window shows
 * more sea); only the panel and the text grow with the UI scale.
 *
 * Keys: arrows move between pins, Enter presses the main button, Tab moves
 * between the buttons, Esc goes back to the shop.
 */
export class LocationSelectScene extends Phaser.Scene {
  private k = 1;
  private selected: LocationDef = LOCATIONS[0];
  private places: Place[] = [];
  private animations: {
    sprite: Phaser.GameObjects.Sprite;
    locationId?: string;
  }[] = [];
  private map!: Phaser.GameObjects.Container;
  private panel!: Phaser.GameObjects.Container;
  /** What redraw() makes again inside the panel. The button stays. */
  private details!: Phaser.GameObjects.Container;
  private panelBox!: Phaser.GameObjects.Graphics;
  private itemName!: Phaser.GameObjects.BitmapText;
  private action!: Button;
  private moneyPlaque!: Phaser.GameObjects.Graphics;
  private menu!: Menu;
  /** Tab was used last, so Enter belongs to the Menu's focused button. */
  private tabbing = false;

  constructor() {
    super(SceneKey.LocationSelect);
  }

  /** Phaser reuses this object every time the map opens, so reset here. */
  init(data?: MapData): void {
    this.selected =
      locationById(data?.mapLocationId ?? '') ??
      bestUnlockedLocation(gameStore.get());
    this.places = [];
    this.animations = [];
    this.tabbing = false;
  }

  create(): void {
    this.k = uiScale(this.scale.width, this.scale.height);
    // The sea at the picture's edges goes on for ever.
    this.cameras.main.setBackgroundColor(paletteColor('B'));
    this.createMap();

    // The HUD's money (UIScene) is drawn on top of this plaque.
    this.moneyPlaque = this.add.graphics();

    this.panelBox = this.add.graphics();
    this.details = this.add.container();
    const inner = this.p(PANEL.width - 2 * PANEL.pad);
    this.itemName = this.text(
      this.p(PANEL.pad),
      this.p(ITEM_NAME_Y),
      '',
      COLORS.textDim,
    );
    this.action = new Button(this, this.p(PANEL.width / 2), 0, {
      label: '',
      width: inner,
      height: this.p(ACTION.height),
      k: this.k,
      fontSize: fontSize(8, this.k),
      flat: { fill: SHOP_THEME.primary, text: SHOP_THEME.primaryText },
      onClick: () => this.act(),
    });
    this.panel = this.add.container(0, 0, [
      this.panelBox,
      this.details,
      this.itemName,
      this.action,
    ]);

    const back = new Button(this, 0, 0, {
      label: 'Back to shop',
      width: this.p(136),
      height: this.p(32),
      k: this.k,
      font: this.body.font,
      fontSize: this.body.size,
      flat: { fill: SHOP_THEME.chip, text: SHOP_THEME.text },
      onClick: () => fadeTo(this, SceneKey.Shop),
    });

    // The scene's keys first, so it can claim them before the Menu.
    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => this.handleKey(event);
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }
    this.menu = new Menu(this, [this.action, back], { arrowKeys: false });

    // Money can change while this is open (F9 debug panel).
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);

    onLayout(this, (width, height) => {
      // A different UI scale means different sizes: rebuild the screen.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        const kept: MapData = { mapLocationId: this.selected.id };
        this.scene.restart(kept);
        return;
      }
      const margin = this.p(PANEL.margin);
      const panelX = width - this.p(PANEL.width) - margin;
      // Below the pause button, which is in the top right corner.
      const panelY = HUD_BAND_HEIGHT + 8;
      const panelHeight = height - panelY - margin;
      this.panel.setPosition(panelX, panelY);
      pixelFrame(
        this.panelBox.clear(),
        0,
        0,
        this.p(PANEL.width),
        panelHeight,
        SHOP_THEME.panel,
        this.line,
      );
      this.action.y = panelHeight - this.p(ACTION.bottom + ACTION.height / 2);
      this.map.setPosition(
        Math.floor(panelX / 2) - MAP_CENTRE.x,
        Math.floor(height / 2) - MAP_CENTRE.y,
      );
      back.setPosition(margin + this.p(68), height - margin - this.p(16));
    });
    this.redraw();
    fadeIn(this);
  }

  // --- The map ----------------------------------------------------------------

  private createMap(): void {
    this.map = this.add.container();
    this.map.add(this.add.image(0, 0, MAP_BACKGROUND.key).setOrigin(0));
    this.addAnimations((locationId) => locationId === undefined);

    // Every landmark first, so no pin or plate ends up under a neighbour's.
    const landmarks = LOCATIONS.map((location) => {
      const { landmark } = MAP_PLACES[location.id];
      const image = this.add
        .image(landmark.x, landmark.y, placeArt(location.id, false).key)
        .setOrigin(0);
      this.map.add(image);
      return this.clickable(image, location);
    });
    this.addAnimations((locationId) => locationId !== undefined);

    LOCATIONS.forEach((location, i) => {
      const spot = MAP_PLACES[location.id];
      const pin = this.add
        .image(spot.pin.x, spot.pin.y, MAP_PINS.open.key)
        // The tip is the middle of the bottom edge.
        .setOrigin(0.5, 1);
      const plate = this.add.graphics();
      const name = this.text(0, 0, location.name, SHOP_THEME.text);
      const cost = this.text(0, 0, costLine(location), SHOP_THEME.gold);
      const zone = this.add.zone(0, 0, 1, 1).setOrigin(0);
      this.map.add([pin, plate, name, cost, zone]);
      this.clickable(pin, location);
      this.clickable(zone, location);
      const landmark = landmarks[i];
      this.places.push({ location, landmark, pin, plate, name, cost, zone });
    });
  }

  private addAnimations(wanted: (locationId?: string) => boolean): void {
    for (const anim of MAP_ANIMATIONS) {
      if (!wanted(anim.locationId)) continue;
      if (!this.anims.exists(anim.key)) {
        this.anims.create({
          key: anim.key,
          frames: this.anims.generateFrameNumbers(anim.key),
          frameRate: anim.fps,
          repeat: -1,
        });
      }
      const sprite = this.add.sprite(anim.x, anim.y, anim.key).setOrigin(0);
      if (!gameStore.get().settings.reduceMotion) sprite.play(anim.key);
      this.map.add(sprite);
      this.animations.push({ sprite, locationId: anim.locationId });
    }
  }

  private clickable<T extends Phaser.GameObjects.GameObject>(
    object: T,
    location: LocationDef,
  ): T {
    object.setInteractive();
    object.on('pointerdown', () => {
      this.tabbing = false;
      this.select(location);
    });
    return object;
  }

  private drawPlace(place: Place): void {
    const { location, landmark, pin, plate, name, cost, zone } = place;
    const open = isLocationUnlocked(gameStore.get(), location);
    const selected = location === this.selected;
    landmark.setTexture(placeArt(location.id, !open).key);
    const look = selected ? 'selected' : open ? 'open' : 'locked';
    pin.setTexture(MAP_PINS[look].key);

    // The plate: the name, and under it what a locked place needs.
    const spot = MAP_PLACES[location.id].label;
    const padX = this.p(PLATE.x);
    const padY = this.p(PLATE.y);
    const lineHeight = this.body.height;
    const textWidth = Math.ceil(Math.max(name.width, open ? 0 : cost.width));
    const width = textWidth + 2 * padX;
    const height =
      lineHeight + 2 * padY + (open ? 0 : lineHeight + this.p(PLATE.gap));
    const x = spot.x - Math.floor(width / 2);
    const y = spot.y - Math.floor(lineHeight / 2) - padY;
    const fill = open ? SHOP_THEME.wood : SHOP_THEME.chip;
    plate.clear();
    if (selected) {
      const ring = 2 * this.line;
      plate
        .fillStyle(SHOP_THEME.gold)
        .fillRect(x - ring, y - ring, width + 2 * ring, height + 2 * ring);
    }
    pixelFrame(plate, x, y, width, height, fill, this.line);
    name
      .setPosition(spot.x - Math.floor(name.width / 2), y + padY)
      .setTint(open ? SHOP_THEME.text : SHOP_THEME.label);
    cost
      .setPosition(
        spot.x - Math.floor(cost.width / 2),
        y + padY + lineHeight + this.p(PLATE.gap),
      )
      .setVisible(!open);
    zone.setPosition(x, y).setSize(width, height);
    // setSize leaves the clickable area as it was, so size that too.
    (zone.input?.hitArea as Phaser.Geom.Rectangle).setSize(width, height);
  }

  // --- Input ------------------------------------------------------------------

  /** Key events already acted on (Phaser can repeat one; see ui/Menu.ts). */
  private readonly handled = new WeakSet<KeyboardEvent>();

  private handleKey(event: KeyboardEvent): void {
    if (this.handled.has(event)) return;
    this.handled.add(event);
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[
      event.key
    ];
    if (step !== undefined) {
      claimKey(event);
      this.tabbing = false;
      this.menu.blur();
      const next = LOCATIONS[LOCATIONS.indexOf(this.selected) + step];
      if (next) this.select(next);
    } else if (event.key === 'Tab') {
      this.tabbing = true;
    } else if ((event.key === 'Enter' || event.key === ' ') && !this.tabbing) {
      claimKey(event);
      if (!event.repeat) this.action.press();
    } else if (event.key === 'Escape') {
      fadeTo(this, SceneKey.Shop);
    }
  }

  private select(location: LocationDef): void {
    if (location === this.selected) return;
    this.selected = location;
    this.redraw();
  }

  /** The panel's main button. */
  private act(): void {
    const location = this.selected;
    switch (locationAction(gameStore.get(), location)) {
      case 'go': {
        const data: RunData = { locationId: location.id };
        fadeTo(this, SceneKey.Run, data);
        break;
      }
      case 'buy-detector': {
        const data: MapData = { mapLocationId: location.id };
        fadeTo(this, SceneKey.Detectors, data);
        break;
      }
      case 'unlock':
        gameStore.update((s) => {
          unlockLocation(s, location.id);
        });
        gameStore.save();
        playSfx('upgradeBought');
        this.celebrate(location);
        break;
    }
  }

  /** Gold sparks round a place that was just unlocked. */
  private celebrate(location: LocationDef): void {
    if (gameStore.get().settings.reduceMotion) return;
    const { pin } = MAP_PLACES[location.id];
    burst(this, this.map.x + pin.x, this.map.y + pin.y + 30, {
      count: 40,
      colors: ['Y', 'y', 'W'],
      size: 3,
      speed: [60, 180],
      gravity: 160,
      lifespanMs: 900,
    });
  }

  // --- Drawing ----------------------------------------------------------------

  private redraw(): void {
    const state = gameStore.get();
    this.places.forEach((place) => this.drawPlace(place));
    for (const { sprite, locationId } of this.animations) {
      const location = locationById(locationId ?? '');
      sprite.setVisible(!location || isLocationUnlocked(state, location));
    }
    this.drawMoneyPlaque(state.money);
    this.drawDetails();
  }

  /** A plaque behind the HUD's coin and money, which would get lost on the map. */
  private drawMoneyPlaque(money: number): void {
    const measure = this.make.bitmapText(
      { font: PIXEL_FONT, text: `${money}`, size: HUD_TEXT_SIZE },
      false,
    );
    const width = Math.ceil(measure.width) + 3 * HUD_MARGIN + 40;
    measure.destroy();
    pixelFrame(
      this.moneyPlaque.clear(),
      HUD_MARGIN / 2,
      8,
      width - HUD_MARGIN,
      HUD_BAND_HEIGHT - 16,
      SHOP_THEME.wood,
      this.line,
    );
  }

  private drawDetails(): void {
    const state = gameStore.get();
    const location = this.selected;
    const left = this.p(PANEL.pad);
    const right = this.p(PANEL.width - PANEL.pad);
    this.details.removeAll(true);
    this.itemName.setText('');

    const title = this.add
      .bitmapText(
        left,
        this.p(NAME_Y),
        PIXEL_FONT,
        location.name,
        fontSize(8, this.k),
      )
      .setTint(SHOP_THEME.text);
    const tier = this.text(
      0,
      this.p(NAME_Y),
      `TIER ${location.tier}`,
      SHOP_THEME.gold,
    );
    tier.x = right - Math.ceil(tier.width);
    const description = this.text(
      left,
      this.p(DESCRIPTION_Y),
      location.description,
      SHOP_THEME.label,
    ).setMaxWidth(right - left);
    const well = pixelFrame(
      this.add.graphics(),
      left,
      this.p(WELL.y),
      right - left,
      this.p(WELL.height),
      SHOP_THEME.well,
      this.line,
    );
    this.details.add([title, tier, description, well]);
    const inset = this.p(10);
    groundFacts(location).forEach((fact, i) =>
      this.drawFact(
        fact,
        left + inset,
        right - inset,
        this.p(WELL.y + 8 + i * FACT_LINE),
      ),
    );

    const open = isLocationUnlocked(state, location);
    const facts = open ? findFacts(location) : unlockFacts(location);
    facts.forEach((fact, i) =>
      this.drawFact(fact, left, right, this.p(FACTS_Y + i * FACT_LINE)),
    );
    this.details.add(
      this.text(left, this.p(NOTABLE_Y), 'Notable finds', SHOP_THEME.gold),
    );
    notableItems(location.id).forEach((item, i) =>
      this.drawSlot(
        item,
        left + (i % GRID.columns) * this.p(GRID.step),
        this.p(GRID.y + Math.floor(i / GRID.columns) * GRID.step),
      ),
    );
    this.updateAction();
  }

  private drawFact(fact: Fact, left: number, right: number, y: number): void {
    const label = this.text(left, y, fact.label, SHOP_THEME.label);
    const value = this.text(0, y, fact.value, fact.color);
    value.x = right - Math.ceil(value.width);
    this.details.add([label, value]);
  }

  /**
   * An item in its rarity frame. One never found is a silhouette in a faded
   * frame, so the player sees there's still an epic or a legendary to find.
   */
  private drawSlot(item: ItemDef, x: number, y: number): void {
    const scale = itemSlotScale(this.k);
    const size = ITEM_SLOT_SIZE * scale;
    const found = isDiscovered(gameStore.get(), item.id);
    const well = this.add.graphics().fillStyle(SHOP_THEME.well);
    well.fillRect(x, y, size, size);
    this.details.add(well);
    if (found) {
      this.details.add(new ItemSlot(this, x, y).setItem(item).setScale(scale));
    } else {
      const icon = this.add
        .image(x + size / 2, y + size / 2, item.sprite)
        .setScale(scale)
        .setTintFill(COLORS.line);
      const frame = this.add
        .image(x, y, frameKey(item.rarity))
        .setOrigin(0)
        .setScale(scale)
        .setAlpha(0.5);
      this.details.add([icon, frame]);
    }
    const zone = this.add.zone(x, y, size, size).setOrigin(0).setInteractive();
    zone.on('pointerover', () =>
      this.itemName
        .setText(found ? item.name : `Not found yet: ${item.rarity}`)
        .setTint(RARITY_COLORS[item.rarity]),
    );
    zone.on('pointerout', () => this.itemName.setText(''));
    this.details.add(zone);
  }

  private updateAction(): void {
    const location = this.selected;
    const action = locationAction(gameStore.get(), location);
    const label = {
      go: 'Go detecting',
      unlock: `Unlock $${location.unlockCost}`,
      blocked: `Unlock $${location.unlockCost}`,
      'buy-detector': `Get the ${requiredDetectorName(location)}`,
    }[action];
    this.action.setLabel(label).setEnabled(action !== 'blocked');
  }

  // --- Sizes ------------------------------------------------------------------

  private p(length: number): number {
    return px(length, this.k);
  }

  /** The thickness of a pixel frame's outline. */
  private get line(): number {
    return Math.max(2, this.p(2));
  }

  private get body(): { font: string; size: number; height: number } {
    return bodyFontFor(7 * this.k);
  }

  /** Body text at game pixels. */
  private text(
    x: number,
    y: number,
    text: string,
    tint: number,
  ): Phaser.GameObjects.BitmapText {
    const { font, size } = this.body;
    return this.add.bitmapText(x, y, font, text, size).setTint(tint);
  }
}

/** A locked place's second line, e.g. "$220  Wide Sweep". */
function costLine(location: LocationDef): string {
  const detector = requiredDetectorName(location);
  return `$${location.unlockCost}${detector ? `  ${detector}` : ''}`;
}

/** The ground and the junk in plain words. */
function groundFacts(location: LocationDef): Fact[] {
  const h = location.groundHardness;
  const ground =
    h <= 1 ? 'Soft' : h <= 1.1 ? 'Firm' : h <= 1.2 ? 'Hard' : 'Very hard';
  const j = location.junkRatio;
  const junk = j >= 0.45 ? 'Lots' : j >= 0.35 ? 'Some' : 'Little';
  return [
    { label: 'Ground', value: ground, color: SHOP_THEME.text },
    { label: 'Junk', value: junk, color: SHOP_THEME.text },
  ];
}

/** What was found at an unlocked place. */
function findFacts(location: LocationDef): Fact[] {
  const { found, total, best } = locationFinds(gameStore.get(), location.id);
  return [
    {
      label: 'Best find',
      value: best ? best.toUpperCase() : 'None yet',
      color: best ? RARITY_COLORS[best] : SHOP_THEME.label,
    },
    {
      label: 'Discovered',
      value: `${found} / ${total}`,
      color: SHOP_THEME.text,
    },
  ];
}

/** What a locked place needs: green when the player has it, red when not. */
function unlockFacts(location: LocationDef): Fact[] {
  const state = gameStore.get();
  const facts: Fact[] = [];
  const add = (label: string, value: string, done: boolean) =>
    facts.push({ label, value, color: done ? COLORS.barFull : COLORS.danger });
  for (const before of LOCATIONS) {
    if (before.tier !== location.tier - 1) continue;
    const done = isLocationUnlocked(state, before);
    if (!done) add(before.name, 'Locked', false);
  }
  const detector = location.requiresDetectorId;
  if (detector) {
    const owned = state.ownedDetectorIds.includes(detector);
    add(
      `${requiredDetectorName(location)} detector`,
      owned ? 'Owned' : 'Not owned',
      owned,
    );
  }
  add('Money', `$${location.unlockCost}`, state.money >= location.unlockCost);
  return facts;
}
