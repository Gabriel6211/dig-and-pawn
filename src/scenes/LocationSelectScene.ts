import Phaser from 'phaser';
import { t } from '../i18n';
import {
  eventEffect,
  eventName,
  itemName,
  locationName,
  locationDescription,
  milestoneTodo,
} from '../i18n/content';
import type { PaletteKey } from '../art/palette';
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
import {
  hoardBonusPercent,
  mapPieces,
  nextMilestone,
} from '../systems/objective';
import { locationToday, todaysEvent } from '../systems/dailyEvents';
import { gameStore } from '../systems/gameStore';
import type { HintFacts } from '../systems/onboarding';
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
import { makeClickable } from '../ui/clickable';
import { TapPeek } from '../ui/tapPeek';
import { Button, drawPixelIcon } from '../ui/Button';
import { COLORS, paletteColor, RARITY_COLORS } from '../ui/colors';
import { HUD_MARGIN, sceneBand } from '../ui/hud';
import { DAILY_EVENT_ICONS } from '../ui/dailyEventIcons';
import { frameKey, ITEM_SLOT_SIZE, ItemSlot } from '../ui/itemArt';
import { claimKey, Menu } from '../ui/Menu';
import { bodyFontFor, PIXEL_FONT } from '../ui/pixelFont';
import { pixelFrame, SHOP_THEME } from '../ui/shopTheme';
import { burst } from './effects';
import { fontSize, px, uiScale, type Edges } from './layout';
import { onLayout } from './resize';
import { SceneKey, type MapData, type RunData } from './sceneKeys';
import { captureBackdrop } from './backdrop';
import { confirmPurchase } from './confirmPurchase';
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
const GRID = { y: 222, gap: 6, columns: 4 };
const ITEM_NAME_Y = 358;
const ACTION = { height: 42, bottom: 16 };
/** A name plate's padding, and the space between its two lines. */
const PLATE = { x: 8, y: 6, gap: 6 };

/** Today's event (P8), under the money: icon size in game pixels, and spaces. */
const EVENT = { pad: 10, iconPixel: 3, gap: 8 };

/** How thick a landmark's outline is, in map pixels. */
const OUTLINE = 2;
/**
 * The selected place's outline is twice as thick and two-tone. Each ring fades
 * between its two colours; they're far apart, or the fade can't be seen.
 */
const INNER_GLOW = ['Y', 'W'] as const;
const OUTER_GLOW = ['O', 'y'] as const;
/** How long a fade there and back takes. */
const PULSE_MS = 1_800;
/** The selected pin's height above its spot, one step at a time. */
const BOB = [0, 1, 2, 3, 4, 3, 2, 1];
const BOB_STEP_MS = 90;

/** One place's objects on the map. */
interface Place {
  location: LocationDef;
  landmark: Phaser.GameObjects.Image;
  /** Copies of the landmark in one colour, shifted to peek out all round it. */
  outline: Phaser.GameObjects.Image[];
  /** The same, further out: only the selected place shows it. */
  glow: Phaser.GameObjects.Image[];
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
  private hovered: LocationDef | null = null;
  /** Touch: a tap on a find shows its name until a tap elsewhere (M3). */
  private findPeek!: TapPeek<() => void>;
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
  private eventPlaque!: Phaser.GameObjects.Graphics;
  private eventName!: Phaser.GameObjects.BitmapText;
  private eventEffect!: Phaser.GameObjects.BitmapText;
  /** The lost hoard's progress (P9), bottom left above Back. */
  private objectivePlaque!: Phaser.GameObjects.Graphics;
  private objectiveTitle!: Phaser.GameObjects.BitmapText;
  private objectiveText!: Phaser.GameObjects.BitmapText;
  private objectiveBox: Edges = { left: 0, top: 0, right: 0, bottom: 0 };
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
    this.hovered = null;
    this.places = [];
    this.animations = [];
    this.tabbing = false;
  }

  create(): void {
    this.k = uiScale(this.scale.width, this.scale.height);
    this.findPeek = new TapPeek(this, (showName) =>
      showName ? showName() : this.itemName.setText(''),
    );
    // The sea at the picture's edges goes on for ever.
    this.cameras.main.setBackgroundColor(paletteColor('B'));
    this.createMap();

    this.eventPlaque = this.add.graphics();
    this.eventName = this.text(0, 0, '', SHOP_THEME.gold);
    this.eventEffect = this.text(0, 0, '', SHOP_THEME.text);
    this.objectivePlaque = this.add.graphics();
    this.objectiveTitle = this.text(0, 0, '', SHOP_THEME.gold);
    this.objectiveText = this.text(0, 0, '', SHOP_THEME.text);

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
      label: t('upgrades.back'),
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
      const panelY = sceneBand(this).height + 8;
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
      this.drawObjectivePlaque();
    });
    this.redraw();
    fadeIn(this);
  }

  /** For the tutorial's hints (R2). */
  hintFacts(): HintFacts {
    return { screen: 'LocationSelect' };
  }

  hintAnchor(name: string): Edges | null {
    if (name === 'objective') return this.objectiveBox;
    if (name !== 'action') return null;
    const { x, y } = this.panel;
    const width = this.p(PANEL.width);
    const half = this.p(ACTION.height / 2);
    const pad = this.p(PANEL.pad);
    return {
      left: x + pad,
      right: x + width - pad,
      top: y + this.action.y - half,
      bottom: y + this.action.y + half,
    };
  }

  // --- The map ----------------------------------------------------------------

  private createMap(): void {
    this.map = this.add.container();
    this.map.add(this.add.image(0, 0, MAP_BACKGROUND.key).setOrigin(0));
    this.addAnimations((locationId) => locationId === undefined);

    // Every landmark first, so no pin or plate ends up under a neighbour's.
    const landmarks = LOCATIONS.map((location) => {
      const { landmark } = MAP_PLACES[location.id];
      const { key } = placeArt(location.id, false);
      const ring = (distance: number) =>
        [-1, 0, 1].flatMap((dx) =>
          [-1, 0, 1]
            .filter((dy) => dx !== 0 || dy !== 0)
            .map((dy) =>
              this.add
                .image(
                  landmark.x + dx * distance,
                  landmark.y + dy * distance,
                  key,
                )
                .setOrigin(0),
            ),
        );
      const glow = ring(2 * OUTLINE);
      const outline = ring(OUTLINE);
      const image = this.add.image(landmark.x, landmark.y, key).setOrigin(0);
      this.map.add([...glow, ...outline, image]);
      this.clickable(image, location);
      return { image, outline, glow };
    });
    this.addAnimations((locationId) => locationId !== undefined);

    LOCATIONS.forEach((location, i) => {
      const spot = MAP_PLACES[location.id];
      const pin = this.add
        .image(spot.pin.x, spot.pin.y, MAP_PINS.open.key)
        // The tip is the middle of the bottom edge.
        .setOrigin(0.5, 1);
      const plate = this.add.graphics();
      const name = this.text(0, 0, locationName(location), SHOP_THEME.text);
      const cost = this.text(0, 0, costLine(location), SHOP_THEME.gold);
      const zone = this.add.zone(0, 0, 1, 1).setOrigin(0);
      this.map.add([pin, plate, name, cost, zone]);
      this.clickable(pin, location);
      this.clickable(zone, location);
      const { image: landmark, outline, glow } = landmarks[i];
      this.places.push({
        location,
        landmark,
        outline,
        glow,
        pin,
        plate,
        name,
        cost,
        zone,
      });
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
    makeClickable(object, {
      onClick: () => {
        this.tabbing = false;
        this.select(location);
      },
    });
    // Touch has no hover: a tap selects the place straight away (M3).
    object.on('pointerover', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.wasTouch) this.hover(location);
    });
    object.on('pointerout', () => {
      if (this.hovered === location) this.hover(null);
    });
    return object;
  }

  private drawPlace(place: Place): void {
    const { location, landmark, outline, glow, pin, plate, name, cost, zone } =
      place;
    const open = isLocationUnlocked(gameStore.get(), location);
    const selected = location === this.selected;
    const hovered = location === this.hovered && !selected;
    const { key } = placeArt(location.id, !open);
    landmark.setTexture(key);
    for (const copy of outline) {
      copy
        .setTexture(key)
        .setTintFill(paletteColor(selected ? INNER_GLOW[0] : 'W'))
        .setVisible(selected || hovered);
    }
    for (const copy of glow) {
      copy
        .setTexture(key)
        .setTintFill(paletteColor(OUTER_GLOW[0]))
        .setVisible(selected);
    }
    const look = selected ? 'selected' : open ? 'open' : 'locked';
    pin.setTexture(MAP_PINS[look].key).setY(MAP_PLACES[location.id].pin.y);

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
    const fill = selected
      ? SHOP_THEME.primary
      : open
        ? SHOP_THEME.wood
        : SHOP_THEME.chip;
    const nameColor = open ? SHOP_THEME.text : SHOP_THEME.label;
    plate.clear();
    if (selected || hovered) {
      const ring = 2 * this.line;
      plate
        .fillStyle(paletteColor('W'))
        .fillRect(x - ring, y - ring, width + 2 * ring, height + 2 * ring);
    }
    pixelFrame(plate, x, y, width, height, fill, this.line);
    name
      .setPosition(spot.x - Math.floor(name.width / 2), y + padY)
      .setTint(selected ? SHOP_THEME.primaryText : nameColor);
    cost
      .setPosition(
        spot.x - Math.floor(cost.width / 2),
        y + padY + lineHeight + this.p(PLATE.gap),
      )
      .setTint(selected ? SHOP_THEME.primaryText : SHOP_THEME.gold)
      .setVisible(!open);
    zone.setPosition(x, y).setSize(width, height);
    // setSize leaves the clickable area as it was, so size that too.
    (zone.input?.hitArea as Phaser.Geom.Rectangle).setSize(width, height);
  }

  /** The selected place's effect: its outline pulses and its pin bobs. */
  override update(time: number): void {
    if (gameStore.get().settings.reduceMotion) return;
    const place = this.places.find((p) => p.location === this.selected);
    if (!place) return;
    // A sine wave from 0 to 1 and back: slows down at both ends.
    const t = (1 - Math.cos((time / PULSE_MS) * 2 * Math.PI)) / 2;
    const inner = fade(INNER_GLOW, t);
    const outer = fade(OUTER_GLOW, t);
    for (const copy of place.outline) copy.setTintFill(inner);
    for (const copy of place.glow) copy.setTintFill(outer);
    const step = Math.floor(time / BOB_STEP_MS) % BOB.length;
    place.pin.y = MAP_PLACES[place.location.id].pin.y - BOB[step];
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

  private hover(location: LocationDef | null): void {
    this.hovered = location;
    this.places.forEach((place) => this.drawPlace(place));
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
        gameStore.save();
        captureBackdrop(this, () => this.scene.start(SceneKey.Detectors, data));
        break;
      }
      case 'unlock':
        confirmPurchase(
          this,
          { name: locationName(location), cost: location.unlockCost },
          () => this.unlock(location),
          'purchase.unlock',
        );
        break;
    }
  }

  private unlock(location: LocationDef): void {
    // Money can change while the question is open (F9 debug panel).
    if (locationAction(gameStore.get(), location) !== 'unlock') return;
    gameStore.update((s) => {
      unlockLocation(s, location.id);
    });
    gameStore.save();
    playSfx('upgradeBought');
    this.celebrate(location);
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
    this.drawEventPlaque();
    this.drawObjectivePlaque();
    this.drawDetails();
  }

  /**
   * The long-term goal (P9): map pieces found and the next step, always on
   * the map so the player never loses sight of it. Bottom left, above Back,
   * and no wider than the space beside the panel.
   */
  private drawObjectivePlaque(): void {
    const state = gameStore.get();
    const pieces = mapPieces(state);
    const next = nextMilestone(state);
    this.objectiveTitle.setText(
      `${t('objective.title')}  ${t('objective.pieces', pieces)}`,
    );
    const pad = this.p(EVENT.pad);
    const gap = this.p(EVENT.gap);
    const { width, height } = this.scale;
    const margin = this.p(PANEL.margin);
    const panelX = width - this.p(PANEL.width) - margin;
    const maxText = Math.min(this.p(340), panelX - 2 * margin - 2 * pad);
    this.objectiveText
      .setMaxWidth(maxText)
      .setText(
        next
          ? t('objective.next', { todo: milestoneTodo(next) })
          : t('objective.done', { percent: hoardBonusPercent() }),
      );
    const textWidth = Math.ceil(
      Math.max(this.objectiveTitle.width, this.objectiveText.width),
    );
    const inner = this.objectiveTitle.height + gap + this.objectiveText.height;
    const boxHeight = Math.ceil(inner) + 2 * pad;
    const x = margin;
    // Above the Back button (32 high) with a gap.
    const y = height - margin - this.p(32) - this.p(12) - boxHeight;
    pixelFrame(
      this.objectivePlaque.clear(),
      x,
      y,
      textWidth + 2 * pad,
      boxHeight,
      SHOP_THEME.wood,
      this.line,
    );
    this.objectiveTitle.setPosition(x + pad, y + pad);
    this.objectiveText.setPosition(
      x + pad,
      y + pad + this.objectiveTitle.height + gap,
    );
    this.objectiveBox = {
      left: x,
      top: y,
      right: x + textWidth + 2 * pad,
      bottom: y + boxHeight,
    };
  }

  /** Today's event (P8): its icon, its name and what it does. */
  private drawEventPlaque(): void {
    const event = todaysEvent(gameStore.get());
    const g = this.eventPlaque.clear();
    this.eventName.setText(
      event ? t('map.today', { event: eventName(event) }) : '',
    );
    this.eventEffect.setText(event ? eventEffect(event) : '');
    if (!event) return;
    const pad = this.p(EVENT.pad);
    const gap = this.p(EVENT.gap);
    const icon = DAILY_EVENT_ICONS[event.id];
    const unit = Math.max(1, this.p(EVENT.iconPixel));
    const iconSize = icon.size * unit;
    const textHeight = 2 * this.body.height + gap;
    const inner = Math.max(iconSize, textHeight);
    const x = HUD_MARGIN;
    const y = sceneBand(this).height + 8;
    const textX = x + pad + iconSize + gap;
    const textY = y + pad + Math.floor((inner - textHeight) / 2);
    const textWidth = Math.ceil(
      Math.max(this.eventName.width, this.eventEffect.width),
    );
    pixelFrame(
      g,
      x,
      y,
      textX + textWidth + pad - x,
      inner + 2 * pad,
      SHOP_THEME.wood,
      this.line,
    );
    drawPixelIcon(
      g,
      icon,
      x + pad,
      y + pad + Math.floor((inner - iconSize) / 2),
      unit,
    );
    this.eventName.setPosition(textX, textY);
    this.eventEffect.setPosition(textX, textY + this.body.height + gap);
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
        locationName(location),
        fontSize(8, this.k),
      )
      .setTint(SHOP_THEME.text);
    const tier = this.text(
      0,
      this.p(NAME_Y),
      t('upgrades.tier', { tier: location.tier }),
      SHOP_THEME.gold,
    );
    tier.x = right - Math.ceil(tier.width);
    const description = this.text(
      left,
      this.p(DESCRIPTION_Y),
      locationDescription(location),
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
      this.text(
        left,
        this.p(NOTABLE_Y),
        t('map.notableFinds'),
        SHOP_THEME.gold,
      ),
    );
    // The biggest whole-number scale whose row of four fits the panel.
    const gap = this.p(GRID.gap);
    const rowSpace = right - left - (GRID.columns - 1) * gap;
    const scale = Math.floor(rowSpace / GRID.columns / ITEM_SLOT_SIZE);
    const step = ITEM_SLOT_SIZE * scale + gap;
    notableItems(location.id).forEach((item, i) =>
      this.drawSlot(
        item,
        left + (i % GRID.columns) * step,
        this.p(GRID.y) + Math.floor(i / GRID.columns) * step,
        scale,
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
  private drawSlot(item: ItemDef, x: number, y: number, scale: number): void {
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
    const showName = () =>
      this.itemName
        .setText(
          found
            ? itemName(item)
            : t('map.notFound', { rarity: t(`rarity.${item.rarity}`) }),
        )
        .setTint(RARITY_COLORS[item.rarity]);
    zone.on('pointerover', (pointer: Phaser.Input.Pointer) => {
      if (this.findPeek.hovers(pointer)) showName();
    });
    zone.on('pointerout', (pointer: Phaser.Input.Pointer) => {
      if (this.findPeek.hovers(pointer)) this.itemName.setText('');
    });
    zone.on('pointerdown', (pointer: Phaser.Input.Pointer) =>
      this.findPeek.tap(pointer, showName),
    );
    this.details.add(this.findPeek.zone(zone));
  }

  private updateAction(): void {
    const location = this.selected;
    const action = locationAction(gameStore.get(), location);
    const label = {
      go: t('shop.go'),
      unlock: t('map.unlock', { cost: location.unlockCost }),
      blocked: t('map.unlock', { cost: location.unlockCost }),
      'buy-detector': t('map.getDetector', {
        name: requiredDetectorName(location) ?? '',
      }),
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

/** The colour `t` (0 to 1) of the way between two palette colours. */
function fade(
  [from, to]: readonly [PaletteKey, PaletteKey],
  t: number,
): number {
  const { r, g, b } = Phaser.Display.Color.Interpolate.ColorWithColor(
    Phaser.Display.Color.IntegerToColor(paletteColor(from)),
    Phaser.Display.Color.IntegerToColor(paletteColor(to)),
    1,
    t,
  );
  return Phaser.Display.Color.GetColor(r, g, b);
}

/** A locked place's second line, e.g. "$220  Wide Sweep". */
function costLine(location: LocationDef): string {
  const detector = requiredDetectorName(location);
  return `$${location.unlockCost}${detector ? `  ${detector}` : ''}`;
}

/** The ground and the junk in plain words. */
function groundFacts(location: LocationDef): Fact[] {
  const h = locationToday(gameStore.get(), location).groundHardness;
  const ground =
    h < 1
      ? t('map.ground.verySoft')
      : h <= 1
        ? t('map.ground.soft')
        : h <= 1.1
          ? t('map.ground.firm')
          : h <= 1.2
            ? t('map.ground.hard')
            : t('map.ground.veryHard');
  // Gold when today's event changed it.
  const groundColor =
    h === location.groundHardness ? SHOP_THEME.text : SHOP_THEME.gold;
  const j = location.junkRatio;
  const junk =
    j >= 0.45
      ? t('map.junk.lots')
      : j >= 0.35
        ? t('map.junk.some')
        : t('map.junk.little');
  return [
    { label: t('map.ground'), value: ground, color: groundColor },
    { label: t('map.junk'), value: junk, color: SHOP_THEME.text },
  ];
}

/** What was found at an unlocked place. */
function findFacts(location: LocationDef): Fact[] {
  const { found, total, best } = locationFinds(gameStore.get(), location.id);
  return [
    {
      label: t('map.bestFind'),
      value: best ? t(`dig.tier.${best}`) : t('map.noneYet'),
      color: best ? RARITY_COLORS[best] : SHOP_THEME.label,
    },
    {
      label: t('map.discovered'),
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
    if (!done) add(locationName(before), t('upgrades.status.locked'), false);
  }
  const detector = location.requiresDetectorId;
  if (detector) {
    const owned = state.ownedDetectorIds.includes(detector);
    add(
      t('map.detectorFact', { name: requiredDetectorName(location) ?? '' }),
      owned ? t('upgrades.status.owned') : t('map.notOwned'),
      owned,
    );
  }
  add(
    t('map.money'),
    `$${location.unlockCost}`,
    state.money >= location.unlockCost,
  );
  return facts;
}
