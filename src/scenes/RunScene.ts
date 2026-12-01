import Phaser from 'phaser';
import { beepOutput, playMusic } from '../audio/audio';
import { Beeper } from '../audio/beeper';
import { LOCATIONS } from '../data/locations';
import { detectorVoice, LOCATION_MUSIC } from '../data/sounds';
import { channelVolume } from '../systems/audioSettings';
import { debugFlags } from '../debug/debugFlags';
import {
  addItem,
  bagSize,
  createBag,
  createItemInstance,
  isFull,
  type Bag,
} from '../systems/bag';
import {
  detectorStats,
  readDetector,
  spawnTargets,
  targetIdGuess,
  type DetectorStats,
  type Reading,
  type Rect,
  type Target,
} from '../systems/detector';
import type { DigResult } from '../systems/dig';
import { gameStore } from '../systems/gameStore';
import { createRng } from '../systems/rng';
import {
  formatTime,
  moveDirection,
  runDurationMs,
  type Direction,
} from '../systems/run';
import { finishRun, type RunStats } from '../systems/runSummary';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { CARD_HEIGHT, CARD_WIDTH, createItemCard } from '../ui/itemCard';
import type { ItemInstance } from '../types/items';
import { PIXEL_FONT } from '../ui/pixelFont';
import { onLayout } from './resize';
import {
  SceneKey,
  type BagData,
  type DigData,
  type RunData,
  type RunSummaryData,
} from './sceneKeys';
import { fadeIn, fadeTo } from './transition';

/** The beach is 4x the 960x540 screen: 3840x2160 game pixels. */
const WORLD_WIDTH = 3840;
const WORLD_HEIGHT = 2160;
/** The sea fills the bottom of the map; the player can't walk into it. */
const WATER_HEIGHT = 320;
const WET_SAND_HEIGHT = 48;
/**
 * Walking speed in game pixels per second. 240 = exactly 4 px per frame at
 * 60 Hz (2 px at 120 Hz). Speeds that aren't a whole number of pixels per
 * frame move in uneven 1-2-2-1 steps once snapped to pixels, which stutters.
 */
const PLAYER_SPEED = 240;
const PLAYER_TEXTURE = 'run-player';
const PLAYER_WIDTH = 24;
const PLAYER_HEIGHT = 32;
/** The clock turns red in the last few seconds. */
const WARNING_MS = 10_000;
const HUD_MARGIN = 16;
/** Heights of the dark strips behind the HUD: top fits money + bag. */
const HUD_TOP_HEIGHT = 64;
const HUD_BOTTOM_HEIGHT = 40;
const HUD_STRIP = 0x14181c;
const HUD_STRIP_ALPHA = 0.6;
/** The signal meter in the bottom-right corner. */
const METER_WIDTH = 128;
const METER_HEIGHT = 12;
/** How long the item card stays up after a find, before it fades. */
const FOUND_CARD_MS = 2000;
/** No target is buried this close to where the player starts. */
const START_CLEAR_RADIUS = 240;
/** Targets stay this far from rocks and the sea, so you can stand on them. */
const BLOCKED_PADDING = 20;

const SAND = 0xd9c48c;
const WET_SAND = 0xb8a26e;
const WATER = 0x3f7fa6;
const FOAM = 0xe8eef0;
const ROCK = 0x7d7a74;
const DRIFTWOOD = 0x8a6240;
const PLAYER = 0xd8574a;

/** Rocks and driftwood: x, y (top-left corner), width, height, colour. */
const OBSTACLES: [number, number, number, number, number][] = [
  [600, 440, 80, 64, ROCK],
  [1520, 280, 48, 48, ROCK],
  [2360, 760, 112, 80, ROCK],
  [3240, 520, 64, 96, ROCK],
  [1040, 1240, 144, 24, DRIFTWOOD],
  [2760, 1520, 192, 28, DRIFTWOOD],
  [360, 1640, 72, 56, ROCK],
];

interface DirectionKeys {
  up: Phaser.Input.Keyboard.Key[];
  down: Phaser.Input.Keyboard.Key[];
  left: Phaser.Input.Keyboard.Key[];
  right: Phaser.Input.Keyboard.Key[];
}

/**
 * The timed detecting run: walk around the beach until the clock runs out
 * (or press Esc to leave early), then go to the run summary.
 *
 * Collisions use Phaser's Arcade Physics: simple axis-aligned boxes. The
 * player is a moving body; the sea and the obstacles are static bodies
 * (solid, never move), and the edge of the world is a wall too.
 */
export class RunScene extends Phaser.Scene {
  private location = LOCATIONS[0];
  private player!: Phaser.Physics.Arcade.Image;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private keys!: DirectionKeys;
  private timerText!: Phaser.GameObjects.BitmapText;
  private remainingMs = 0;
  private ended = false;
  /** Last frame's walking direction, to notice when it changes. */
  private lastDir: Direction = { x: 0, y: 0 };
  /** What's still buried this run. Dug targets are removed. */
  private targets: Target[] = [];
  private detector!: DetectorStats;
  private reading: Reading = { strength: 0, target: null, canDig: false };
  private beeper: Beeper | null = null;
  /** What you've found this run (C6). Never holds more than its size. */
  private bag: Bag = createBag(0);
  /** This run's seed, part of each found item's uid. */
  private runSeed = 0;
  /** Items found so far this run, for unique uids. */
  private finds = 0;
  /** Digs finished and items broken, for the run summary (C7). */
  private stats: RunStats = { targetsDug: 0, itemsBroken: 0 };
  /** True while the dig overlay is open: no walking, but the clock runs. */
  private digging = false;
  /** True while the bag overlay is open: no walking, but the clock runs. */
  private bagOpen = false;
  /**
   * performance.now() when an overlay last closed. Key presses and clicks
   * from before then belonged to the overlay (e.g. the Esc that closed the
   * bag), so the run ignores them.
   */
  private overlayClosedAt = 0;
  private bagText!: Phaser.GameObjects.BitmapText;
  private foundCard: Phaser.GameObjects.Container | null = null;
  /** Debug drawing of each target (F9 → Show targets), by target id. */
  private targetMarkers = new Map<
    number,
    (Phaser.GameObjects.Rectangle | Phaser.GameObjects.BitmapText)[]
  >();
  private meterFill!: Phaser.GameObjects.Rectangle;
  /** Target ID (P2): the metal guess above the meter. Hidden without the feature. */
  private idText!: Phaser.GameObjects.BitmapText;
  private digPrompt!: Phaser.GameObjects.BitmapText;
  private hint!: Phaser.GameObjects.BitmapText;

  constructor() {
    super(SceneKey.Run);
  }

  /** init() runs before create() and receives the data passed to start(). */
  init(data: Partial<RunData>): void {
    this.location =
      LOCATIONS.find((location) => location.id === data.locationId) ??
      LOCATIONS[0];
    // Phaser reuses this object for every run, so reset per-run fields here.
    this.remainingMs = runDurationMs(gameStore.get());
    this.ended = false;
    this.lastDir = { x: 0, y: 0 };
    this.targets = [];
    this.targetMarkers = new Map();
    this.reading = { strength: 0, target: null, canDig: false };
    this.bag = createBag(bagSize(gameStore.get()));
    this.finds = 0;
    this.stats = { targetsDug: 0, itemsBroken: 0 };
    this.digging = false;
    this.bagOpen = false;
    this.overlayClosedAt = 0;
    this.foundCard = null;
    this.detector = detectorStats(gameStore.get());
  }

  create(): void {
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    const solids = this.buildBeach();
    const player = this.createPlayer(solids);
    this.buryTargets();
    this.createBeeper();
    const theme = LOCATION_MUSIC[this.location.id];
    if (theme) playMusic(theme);
    this.createControls();

    // The camera is locked to the player (no lag) and stops at the world
    // edges, so you never see past the map. It follows a point snapped to the
    // same whole pixel the player is drawn on: the renderer rounds sprites to
    // the nearest pixel, so following the exact position could leave the
    // player shaking by 1 px against the screen. POST_UPDATE runs after the
    // physics step has moved the player, just before drawing.
    const target = new Phaser.Math.Vector2();
    const snapTarget = () =>
      target.set(Math.round(player.x), Math.round(player.y));
    snapTarget();
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, snapTarget);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, snapTarget),
    );
    const camera = this.cameras.main;
    camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    camera.startFollow(target, true);

    this.createHud();
    // Mute may have been switched in the Pause panel. Phaser reuses this
    // scene object every run, so stop listening when the run ends.
    const onResume = () => this.showHint();
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.RESUME, onResume),
    );
    fadeIn(this);
  }

  /** Runs every frame. `delta` is the milliseconds since the last frame. */
  update(_time: number, delta: number): void {
    if (this.ended) return;

    // The run's clock keeps ticking during a dig: speed vs care.
    this.remainingMs -= delta;
    this.showTime();
    if (this.remainingMs <= 0) {
      this.endRun();
      return;
    }
    if (this.overlayOpen) return;

    const held = (keys: Phaser.Input.Keyboard.Key[]) =>
      keys.some((key) => key.isDown);
    const dir = moveDirection(
      held(this.keys.left),
      held(this.keys.right),
      held(this.keys.up),
      held(this.keys.down),
    );
    // When the direction changes, snap the player to a whole pixel. Then on a
    // diagonal both axes count up from the same point and round to the next
    // pixel on the same frame. Otherwise x and y step on different frames
    // and the square zig-zags (right, down, right...) and looks tilted.
    if (dir.x !== this.lastDir.x || dir.y !== this.lastDir.y) {
      this.playerBody.reset(
        Math.round(this.playerBody.center.x),
        Math.round(this.playerBody.center.y),
      );
      this.lastDir = dir;
    }
    this.playerBody.setVelocity(dir.x * PLAYER_SPEED, dir.y * PLAYER_SPEED);

    this.updateDetector();
  }

  /** Draws sand and sea, and returns the things you can't walk through. */
  private buildBeach(): Phaser.Physics.Arcade.StaticGroup {
    // Flat colours for now; a Tiled map replaces this in the art phase.
    this.cameras.main.setBackgroundColor(SAND);
    const waterTop = WORLD_HEIGHT - WATER_HEIGHT;
    const ground = this.add.graphics();
    ground.fillStyle(WET_SAND);
    ground.fillRect(
      0,
      waterTop - WET_SAND_HEIGHT,
      WORLD_WIDTH,
      WET_SAND_HEIGHT,
    );
    ground.fillStyle(WATER);
    ground.fillRect(0, waterTop, WORLD_WIDTH, WATER_HEIGHT);
    ground.fillStyle(FOAM);
    ground.fillRect(0, waterTop, WORLD_WIDTH, 2);

    const solids = this.physics.add.staticGroup();
    // An invisible wall over the sea (the drawing above is just paint).
    solids.add(
      this.add.zone(0, waterTop, WORLD_WIDTH, WATER_HEIGHT).setOrigin(0, 0),
    );
    for (const [x, y, width, height, colour] of OBSTACLES) {
      solids.add(
        this.add.rectangle(x, y, width, height, colour).setOrigin(0, 0),
      );
    }
    return solids;
  }

  private createPlayer(
    solids: Phaser.Physics.Arcade.StaticGroup,
  ): Phaser.Physics.Arcade.Image {
    // The player is an image (a texture), not a rectangle shape: images snap
    // to whole pixels with roundPixels, shapes don't, so a moving shape's
    // edges shimmer between pixels and it looks wobbly.
    if (!this.textures.exists(PLAYER_TEXTURE)) {
      const g = this.make.graphics({}, false);
      g.fillStyle(PLAYER).fillRect(0, 0, PLAYER_WIDTH, PLAYER_HEIGHT);
      g.generateTexture(PLAYER_TEXTURE, PLAYER_WIDTH, PLAYER_HEIGHT);
      g.destroy();
    }
    const player = this.physics.add.image(
      WORLD_WIDTH / 2,
      WORLD_HEIGHT / 2,
      PLAYER_TEXTURE,
    );
    this.player = player;
    this.playerBody = player.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setCollideWorldBounds(true);
    this.physics.add.collider(player, solids);
    return player;
  }

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('RunScene needs a keyboard');
    const K = Phaser.Input.Keyboard.KeyCodes;
    const add = (...codes: number[]) => codes.map((c) => keyboard.addKey(c));
    this.keys = {
      up: add(K.W, K.UP),
      down: add(K.S, K.DOWN),
      left: add(K.A, K.LEFT),
      right: add(K.D, K.RIGHT),
    };
    // Tab would otherwise move the browser's focus out of the game.
    keyboard.addCapture(K.TAB);
    // While an overlay (dig or bag) is open, its keys and clicks belong to it.
    const free = (at: number) => !this.overlayOpen && at > this.overlayClosedAt;
    keyboard.on('keydown-ESC', (event: KeyboardEvent) => {
      if (free(event.timeStamp)) this.endRun();
    });
    keyboard.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (!event.repeat && free(event.timeStamp)) this.dig();
    });
    const toggleBag = (event: KeyboardEvent) => {
      if (!event.repeat && free(event.timeStamp)) this.openBag();
    };
    keyboard.on('keydown-TAB', toggleBag);
    keyboard.on('keydown-I', toggleBag);
    keyboard.on('keydown-M', () => this.toggleMute());
    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      (pointer: Phaser.Input.Pointer) => {
        if (free(pointer.event?.timeStamp ?? performance.now())) this.dig();
      },
    );
  }

  /** True while the dig or bag overlay is open: walking and digging stop. */
  private get overlayOpen(): boolean {
    return this.digging || this.bagOpen;
  }

  /**
   * Buries this run's targets. Each run gets a new seed, so targets move
   * between runs; the seed is logged so a strange run can be replayed.
   */
  private buryTargets(): void {
    const seed = Date.now() >>> 0;
    this.runSeed = seed;
    console.info(`[run] targets seed ${seed}`);
    const pad = (
      x: number,
      y: number,
      width: number,
      height: number,
    ): Rect => ({
      x: x - BLOCKED_PADDING,
      y: y - BLOCKED_PADDING,
      width: width + 2 * BLOCKED_PADDING,
      height: height + 2 * BLOCKED_PADDING,
    });
    const waterTop = WORLD_HEIGHT - WATER_HEIGHT;
    this.targets = spawnTargets(
      this.location,
      {
        width: WORLD_WIDTH,
        height: WORLD_HEIGHT,
        blocked: [
          pad(0, waterTop, WORLD_WIDTH, WATER_HEIGHT),
          ...OBSTACLES.map(([x, y, w, h]) => pad(x, y, w, h)),
        ],
        keepClear: { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 },
        keepClearRadius: START_CLEAR_RADIUS,
      },
      {},
      createRng(seed),
    );

    // Debug markers: a dot per target and its depth. Dim when the detector
    // can't hear it: deeper than it reaches, or junk with discrimination.
    for (const target of this.targets) {
      const reachable =
        target.depthCm <= this.detector.maxDepthCm &&
        !(this.detector.discrimination && target.item.junk);
      const colour = reachable ? RARITY_COLORS[target.item.rarity] : 0x555555;
      const dot = this.add.rectangle(target.x, target.y, 8, 8, colour);
      const label = this.add
        .bitmapText(
          target.x + 8,
          target.y - 8,
          PIXEL_FONT,
          `${target.depthCm}cm`,
        )
        .setTint(colour);
      this.targetMarkers.set(target.id, [dot, label]);
    }
  }

  /**
   * The beep uses Phaser's own Web Audio context: Phaser "unlocks" it on the
   * first click or key press (browsers keep sound off until the player
   * interacts with the page). No Web Audio (very old browser): no beep.
   */
  private createBeeper(): void {
    const output = beepOutput();
    const voice = detectorVoice(gameStore.get().equippedDetectorId);
    this.beeper = output
      ? new Beeper(output, voice, () =>
          channelVolume(gameStore.get().settings, 'sfx'),
        )
      : null;
  }

  /** Reads the detector at the player's spot and updates beep, meter and prompt. */
  private updateDetector(): void {
    const position = {
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
    };
    this.reading = readDetector(position, this.targets, this.detector);
    const { strength, canDig } = this.reading;

    this.beeper?.update(strength, performance.now());
    this.meterFill
      .setSize(Math.round(strength * METER_WIDTH), METER_HEIGHT)
      .setFillStyle(canDig ? COLORS.gold : COLORS.barFull);
    const guess = targetIdGuess(this.reading, this.detector);
    this.idText
      .setVisible(guess !== null)
      .setText(`ID: ${guess === null ? '' : guess.toUpperCase()}`);
    this.digPrompt
      .setVisible(canDig)
      .setPosition(position.x, position.y - PLAYER_HEIGHT / 2 - 8);

    for (const markers of this.targetMarkers.values()) {
      for (const marker of markers) {
        marker.setVisible(debugFlags.showTargets);
      }
    }
  }

  /**
   * Space or click: dig up the target under you, if you're close enough.
   * Opens the dig minigame (DigScene) on top of the run. The target is taken
   * out of the ground now: dug up, broken or abandoned, it's gone.
   */
  private dig(): void {
    if (this.ended || this.overlayOpen) return;
    const { target, canDig } = this.reading;
    if (!target || !canDig) {
      this.popUp('Nothing here', COLORS.textDim);
      return;
    }
    this.targets = this.targets.filter((t) => t !== target);
    for (const marker of this.targetMarkers.get(target.id) ?? []) {
      marker.destroy();
    }
    this.targetMarkers.delete(target.id);
    this.stopForOverlay();

    this.digging = true;
    const data: DigData = {
      depthCm: target.depthCm,
      item: target.item,
      remainingMs: () => this.remainingMs,
      onDone: (result) => this.finishDig(target, result),
    };
    this.scene.launch(SceneKey.Dig, data);
  }

  /** The dig closed: show what came out of the ground. */
  private finishDig(target: Target, result: DigResult): void {
    this.digging = false;
    this.overlayClosedAt = performance.now();
    if (this.ended) return;
    // Walking resumes from a whole pixel (see update()).
    this.lastDir = { x: Number.NaN, y: Number.NaN };
    if (result.abandoned) {
      this.popUp('Gave up', COLORS.textDim);
      return;
    }
    const { item } = target;
    this.stats.targetsDug++;
    // Three misses break the item and it's lost: nothing to count.
    if (result.condition === 0) {
      this.stats.itemsBroken++;
      this.popUp(`${item.name} broke!`, COLORS.danger);
      return;
    }
    const found = createItemInstance(
      item,
      result.condition,
      this.location.id,
      gameStore.get().day,
      `${this.runSeed.toString(36)}-${++this.finds}`,
    );
    const bag = addItem(this.bag, found);
    if (bag) {
      this.setBag(bag);
      this.showFoundCard(found);
    } else {
      // No room: choose what to drop, or discard the new find.
      this.openBag(found);
    }
  }

  /** Stops walking, the beep and the dig prompt while an overlay is open. */
  private stopForOverlay(): void {
    this.reading = { strength: 0, target: null, canDig: false };
    this.digPrompt.setVisible(false);
    this.meterFill.setSize(0, METER_HEIGHT);
    this.idText.setVisible(false);
    this.beeper?.update(0, performance.now());
    this.playerBody.setVelocity(0, 0);
    // The last find's card would show through the overlay's dimmed backdrop.
    this.foundCard?.destroy();
    this.foundCard = null;
  }

  /**
   * Opens the bag overlay (BagScene). With `newItem` the bag is full and the
   * player chooses what to drop for it; without, it's just a look inside.
   */
  private openBag(newItem?: ItemInstance): void {
    if (this.ended || this.overlayOpen) return;
    this.stopForOverlay();
    this.bagOpen = true;
    const data: BagData = {
      bag: this.bag,
      newItem,
      remainingMs: () => this.remainingMs,
      onDone: (bag) => {
        this.bagOpen = false;
        this.overlayClosedAt = performance.now();
        this.lastDir = { x: Number.NaN, y: Number.NaN };
        if (this.ended) return;
        this.setBag(bag);
        if (!newItem) return;
        const kept = bag.items.includes(newItem);
        this.popUp(
          kept ? 'Swapped!' : 'Left it behind',
          kept ? COLORS.gold : COLORS.textDim,
        );
      },
    };
    this.scene.launch(SceneKey.Bag, data);
  }

  private setBag(bag: Bag): void {
    this.bag = bag;
    this.showBagCount();
  }

  private showBagCount(): void {
    this.bagText
      .setText(`Bag ${this.bag.items.length}/${this.bag.size}`)
      .setTint(isFull(this.bag) ? COLORS.gold : COLORS.text);
  }

  /**
   * The item card for a find that went into the bag: bottom right, above the
   * signal meter, for a couple of seconds. Walking goes on meanwhile.
   */
  private showFoundCard(item: ItemInstance): void {
    this.foundCard?.destroy();
    const { width, height } = this.scale;
    const card = createItemCard(this, item)
      .setScrollFactor(0, 0, true)
      .setPosition(
        width - HUD_MARGIN - CARD_WIDTH,
        height - HUD_BOTTOM_HEIGHT - 8 - CARD_HEIGHT,
      );
    this.foundCard = card;
    this.tweens.add({
      targets: card,
      alpha: 0,
      delay: FOUND_CARD_MS,
      duration: 400,
      onComplete: () => {
        card.destroy();
        if (this.foundCard === card) this.foundCard = null;
      },
    });
  }

  /** A short line of text that floats up from the player and fades. */
  private popUp(text: string, tint: number): void {
    const label = this.add
      .bitmapText(
        Math.round(this.player.x),
        Math.round(this.player.y) - PLAYER_HEIGHT,
        PIXEL_FONT,
        text,
      )
      .setOrigin(0.5, 1)
      .setTint(tint);
    this.tweens.add({
      targets: label,
      y: label.y - 32,
      alpha: 0,
      delay: 600,
      duration: 600,
      onComplete: () => label.destroy(),
    });
  }

  /** M mutes everything (music, effects, beep); the volumes are kept. */
  private toggleMute(): void {
    gameStore.update((state) => {
      state.settings.muted = !state.settings.muted;
    });
    this.showHint();
  }

  private showHint(): void {
    const sound = gameStore.get().settings.muted ? 'unmute' : 'mute';
    this.hint.setText(
      `WASD walk  Space dig  Tab bag  M ${sound}  P pause  Esc leave`,
    );
  }

  private createHud(): void {
    // scrollFactor 0 = pinned to the screen instead of the world, so the HUD
    // doesn't scroll away when the camera follows the player.
    // Dark see-through strips behind the HUD keep it readable on bright sand.
    const topStrip = this.add
      .rectangle(0, 0, 1, HUD_TOP_HEIGHT, HUD_STRIP, HUD_STRIP_ALPHA)
      .setOrigin(0, 0)
      .setScrollFactor(0);
    const bottomStrip = this.add
      .rectangle(0, 0, 1, HUD_BOTTOM_HEIGHT, HUD_STRIP, HUD_STRIP_ALPHA)
      .setOrigin(0, 1)
      .setScrollFactor(0);
    this.timerText = this.add
      .bitmapText(0, 0, PIXEL_FONT, '', 16)
      .setOrigin(0.5, 0)
      .setScrollFactor(0);
    this.showTime();

    this.bagText = this.add.bitmapText(0, 0, PIXEL_FONT, '').setScrollFactor(0);
    this.showBagCount();

    this.hint = this.add
      .bitmapText(0, 0, PIXEL_FONT, '')
      .setOrigin(0, 1)
      .setTint(COLORS.textDim)
      .setScrollFactor(0);
    this.showHint();

    // Signal meter: a bar that fills with the strongest signal and turns
    // gold when you're close enough to dig.
    const meterLabel = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'SIGNAL')
      .setOrigin(1, 1)
      .setTint(COLORS.text)
      .setScrollFactor(0);
    const meterBack = this.add
      .rectangle(0, 0, METER_WIDTH, METER_HEIGHT, COLORS.barEmpty)
      .setOrigin(1, 0)
      .setScrollFactor(0);
    this.meterFill = this.add
      .rectangle(0, 0, 0, METER_HEIGHT, COLORS.barFull)
      .setOrigin(0, 0)
      .setScrollFactor(0);

    // Target ID sits just above the meter, right-aligned with it.
    this.idText = this.add
      .bitmapText(0, 0, PIXEL_FONT, '')
      .setOrigin(1, 1)
      .setTint(COLORS.gold)
      .setScrollFactor(0)
      .setVisible(false);

    // Shown above the player (in the world) when a target is in dig range.
    this.digPrompt = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'Space: dig')
      .setOrigin(0.5, 1)
      .setTint(COLORS.gold)
      .setVisible(false);

    // Anchored to screen edges (see layout.ts). The HUD overlay's money sits
    // top-left, so the bag goes just under it.
    onLayout(this, (width, height) => {
      topStrip.setSize(width, HUD_TOP_HEIGHT);
      bottomStrip.setSize(width, HUD_BOTTOM_HEIGHT).setPosition(0, height);
      this.timerText.setPosition(Math.floor(width / 2), HUD_MARGIN);
      this.bagText.setPosition(HUD_MARGIN, HUD_MARGIN + 24);
      this.hint.setPosition(HUD_MARGIN, height - HUD_MARGIN);
      // The meter sits bottom-right: the top-right corner belongs to the
      // HUD overlay's key hint. The bar lines up with the label's capitals.
      const meterRight = width - HUD_MARGIN;
      const meterLeft = meterRight - METER_WIDTH;
      const meterTop = height - HUD_MARGIN - 14;
      meterLabel.setPosition(meterLeft - 8, height - HUD_MARGIN);
      meterBack.setPosition(meterRight, meterTop);
      this.meterFill.setPosition(meterLeft, meterTop);
      this.idText.setPosition(meterRight, height - HUD_BOTTOM_HEIGHT - 4);
    });
  }

  private showTime(): void {
    this.timerText
      .setText(formatTime(this.remainingMs))
      .setTint(this.remainingMs <= WARNING_MS ? COLORS.danger : COLORS.text);
  }

  private endRun(): void {
    if (this.ended) return;
    this.ended = true;
    // Time ran out mid-dig: the dig is lost with the run.
    if (this.digging) {
      this.scene.stop(SceneKey.Dig);
      this.digging = false;
    }
    // Same for the bag: an undecided new find is left behind.
    if (this.bagOpen) {
      this.scene.stop(SceneKey.Bag);
      this.bagOpen = false;
    }
    this.playerBody.setVelocity(0, 0);
    this.beeper?.update(0, performance.now());
    // The finds go into the save now, before the summary shows: the scene
    // change below autosaves, so a reload on the summary can't lose them.
    const day = gameStore.get().day;
    const items = [...this.bag.items];
    gameStore.update((state) => finishRun(state, items));
    const result: RunSummaryData = {
      locationName: this.location.name,
      day,
      items,
      stats: { ...this.stats },
    };
    fadeTo(this, SceneKey.RunSummary, result);
  }
}
