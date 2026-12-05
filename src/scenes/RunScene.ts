import Phaser from 'phaser';
import { beepOutput, playMusic } from '../audio/audio';
import { Beeper } from '../audio/beeper';
import {
  FIRST_FIND_MIN_CONDITION,
  TARGET_SOLID_PADDING_PX,
  TARGET_START_CLEAR_PX,
} from '../data/balance';
import { CHARACTERS } from '../data/characters';
import { LOCATIONS } from '../data/locations';
import { mapFor } from '../data/maps';
import { detectorVoice, LOCATION_MUSIC } from '../data/sounds';
import { channelVolume } from '../systems/audioSettings';
import { debugFlags } from '../debug/debugFlags';
import {
  addItem,
  bagSize,
  becameFull,
  createBag,
  createItemInstance,
  isFull,
  type Bag,
} from '../systems/bag';
import {
  detectorStats,
  readDetector,
  spawnTargets,
  canHear,
  targetIdGuess,
  type DetectorStats,
  type Reading,
  type Rect,
  type Target,
} from '../systems/detector';
import type { DigResult } from '../systems/dig';
import {
  clipSpawnArea,
  feetRange,
  PLAYER_SCALE,
  PLAYER_SHAPE,
  walkBounds,
} from '../systems/walkArea';
import { gameStore } from '../systems/gameStore';
import {
  addFirstFind,
  getsFirstFind,
  type HintFacts,
} from '../systems/onboarding';
import { createRng } from '../systems/rng';
import {
  formatTime,
  moveDirection,
  runDurationMs,
  timeIsUp,
  type Direction,
} from '../systems/run';
import type { LocationDef } from '../types/locations';
import { getModifiers } from '../systems/upgrades';
import { locationToday } from '../systems/dailyEvents';
import { completedSets, newlyCompletedSets } from '../systems/collection';
import { finishRun, type RunStats } from '../systems/runSummary';
import {
  readRunMap,
  spawnAreaFor,
  type RunMap,
  type TiledMap,
} from '../systems/tiledMap';
import { playerDepth, propDepth } from '../systems/depthSort';
import { Button } from '../ui/Button';
import { COLORS, RARITY_COLORS } from '../ui/colors';
import { cardSize, createItemCard } from '../ui/itemCard';
import type { ItemInstance } from '../types/items';
import { Panel } from '../ui/Panel';
import { hudLine, pauseButtonSize } from '../ui/pauseButton';
import { PIXEL_FONT, pixelFontSize, TEXT_HEIGHT } from '../ui/pixelFont';
import {
  DIG_LOOP_FRAMES,
  DIG_TAG,
  type Facing,
  facingFor,
  sideOf,
  playerAnim,
} from '../systems/playerAnim';
import {
  HUD_BAND_HEIGHT,
  HUD_BOTTOM_HEIGHT,
  HUD_CENTRE_Y,
  HUD_GAP,
  HUD_MARGIN,
  HUD_TEXT_SCALE,
} from '../ui/hud';
import { HudPlaque } from '../ui/hudPlaque';
import { SHOP_THEME } from '../ui/shopTheme';
import { ICON_BAG, ICON_TIME } from '../ui/uiKit';
import { captureBackdrop } from './backdrop';
import { px, uiScale, type Edges } from './layout';
import { onLayout } from './resize';
import {
  SceneKey,
  type BagData,
  type ConfirmData,
  type DigData,
  type RunData,
  type RunSummaryData,
} from './sceneKeys';
import { fadeIn } from './transition';

/**
 * Walking speed in game pixels per second. 240 = exactly 4 px per frame at
 * 60 Hz (2 px at 120 Hz). Speeds that aren't a whole number of pixels per
 * frame move in uneven 1-2-2-1 steps once snapped to pixels, which stutters.
 */
const PLAYER_SPEED = 240;
/**
 * The player's collision box: just the feet, in the sprite's own pixels
 * (a 96x72 frame, docs/ART.md). PLAYER_SHAPE (systems/walkArea.ts) holds
 * its on-screen size, so the head can overlap a rock you're standing
 * below, like in most top-down games. The sprite's origin is its feet, so
 * player.x/y is where you stand.
 */
const FEET_WIDTH = PLAYER_SHAPE.feetWidth / PLAYER_SCALE;
const FEET_HEIGHT = PLAYER_SHAPE.feetHeight / PLAYER_SCALE;
/** How tall the drawn character is, for things shown above its head. */
const PLAYER_HEIGHT = PLAYER_SHAPE.height;
/** Room kept between the character and the top band or the screen edges. */
const EDGE_GAP = 8;
/** The clock turns red in the last few seconds. */
const WARNING_MS = 10_000;
/** Room the signal meter takes at the bottom (no strip behind it). */
/** The signal bar's sunken well reaches this far around it. */
const METER_RIM = 2;
/** Walking this far is enough to know how (R2). */
const WALKED_PX = 50;
/** The signal meter in the bottom-right corner. */
const METER_WIDTH = 128;
const METER_HEIGHT = 12;
/** How long the item card stays up after a find, before it fades. */
const FOUND_CARD_MS = 2000;
/** F9 → Show targets also outlines solid areas (red) and spawn areas (green). */
const DEBUG_SOLID = 0xff0044;
const DEBUG_SPAWN = 0x63c74d;

interface DirectionKeys {
  up: Phaser.Input.Keyboard.Key[];
  down: Phaser.Input.Keyboard.Key[];
  left: Phaser.Input.Keyboard.Key[];
  right: Phaser.Input.Keyboard.Key[];
}

/**
 * The timed detecting run: walk around the beach until the clock runs out
 * (or end it early with the "End run" button or Esc, C10), then go to the
 * run summary.
 *
 * The ground is the location's painted map (src/data/maps.ts).
 * Collisions use Phaser's Arcade Physics: simple axis-aligned boxes. The
 * player is a moving body; the map's collision rectangles (sea, rocks,
 * driftwood) are static bodies (solid, never move), and the edge of the world
 * is a wall too.
 */
export class RunScene extends Phaser.Scene {
  private location: LocationDef = LOCATIONS[0];
  /** The map's walls, spawn areas and start, read in create(). */
  private map!: RunMap;
  /** The moving sea, on maps that have one. */
  private strip: Phaser.GameObjects.Sprite | null = null;
  /**
   * The player and the map's props (umbrellas, palm crowns), drawn in depth
   * order (systems/depthSort.ts) so the player can walk behind things. Only
   * this layer is sorted: the HUD and effects keep the order they're added.
   */
  private world!: Phaser.GameObjects.Layer;
  private player!: Phaser.Physics.Arcade.Sprite;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private keys!: DirectionKeys;
  private timerPlaque!: HudPlaque;
  private remainingMs = 0;
  private ended = false;
  /** Last frame's walking direction, to notice when it changes. */
  private lastDir: Direction = { x: 0, y: 0 };
  /** Which way the player sprite faces. */
  private facing: Facing = 'down';
  /** The last way they faced sideways (digging is side-on). */
  private side: 'left' | 'right' = 'right';
  /** What's still buried this run. Dug targets are removed. */
  private targets: Target[] = [];
  /** The guaranteed first find (R2), until it's dug up. */
  private firstFind: Target | null = null;
  /** The tutorial: the clock waits until the first dig is over (R2). */
  private clockHeld = false;
  /** How far the player has walked this run. */
  private walkedPx = 0;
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
  /** The dig found its item and he's holding it up (A12). */
  private revealing = false;
  /** True while the bag overlay is open: no walking, but the clock runs. */
  private bagOpen = false;
  /** The bag is open to choose what to drop for a find that doesn't fit. */
  private choosingDrop = false;
  /** True while a yes/no question is open (C10): no walking, the clock runs. */
  private confirmOpen = false;
  /**
   * performance.now() when an overlay last closed. Key presses and clicks
   * from before then belonged to the overlay (e.g. the Esc that closed the
   * bag), so the run ignores them.
   */
  private overlayClosedAt = 0;
  private bagPlaque!: HudPlaque;
  /** "End run" (C10). Greyed out while an overlay is open. */
  private endButton!: Button;
  private foundCard: Phaser.GameObjects.Container | null = null;
  /** Debug drawing of each target (F9 → Show targets), by target id. */
  /** Debug outlines of the map's solid and spawn areas (F9 → Show targets). */
  private debugAreas: Phaser.GameObjects.Graphics | null = null;
  private targetMarkers = new Map<
    number,
    (Phaser.GameObjects.Rectangle | Phaser.GameObjects.BitmapText)[]
  >();
  private meterLabel!: Phaser.GameObjects.BitmapText;
  private meterFill!: Phaser.GameObjects.Rectangle;
  /** Target ID (P2): the metal guess above the meter. Hidden without the feature. */
  private idText!: Phaser.GameObjects.BitmapText;
  private digPrompt!: Phaser.GameObjects.BitmapText;

  constructor() {
    super(SceneKey.Run);
  }

  /** init() runs before create() and receives the data passed to start(). */
  init(data: Partial<RunData>): void {
    // With today's event (P8): its ground and how many targets it hides.
    this.location = locationToday(
      gameStore.get(),
      LOCATIONS.find((location) => location.id === data.locationId) ??
        LOCATIONS[0],
    );
    // Phaser reuses this object for every run, so reset per-run fields here.
    this.remainingMs = runDurationMs(gameStore.get());
    this.ended = false;
    this.lastDir = { x: 0, y: 0 };
    this.facing = 'down';
    this.side = 'right';
    this.targets = [];
    this.firstFind = null;
    this.clockHeld = false;
    this.walkedPx = 0;
    this.targetMarkers = new Map();
    this.reading = { strength: 0, target: null, canDig: false };
    this.bag = createBag(bagSize(gameStore.get()));
    this.finds = 0;
    this.stats = { targetsDug: 0, itemsBroken: 0 };
    this.digging = false;
    this.bagOpen = false;
    this.choosingDrop = false;
    this.confirmOpen = false;
    this.overlayClosedAt = 0;
    this.foundCard = null;
    this.debugAreas = null;
    this.detector = detectorStats(gameStore.get());
  }

  create(): void {
    const solids = this.buildMap();
    const walk = this.walkBounds();
    this.physics.world.setBounds(walk.x, walk.y, walk.width, walk.height);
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
    // The player's depth follows its feet at the same moment.
    const target = new Phaser.Math.Vector2();
    const snapTarget = () => {
      target.set(Math.round(player.x), Math.round(player.y));
      player.setDepth(playerDepth(target.y));
    };
    snapTarget();
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, snapTarget);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, snapTarget),
    );
    const camera = this.cameras.main;
    camera.setBounds(0, 0, this.map.width, this.map.height);
    camera.startFollow(target, true);

    this.createHud();
    fadeIn(this);
  }

  /** Runs every frame. `delta` is the milliseconds since the last frame. */
  update(_time: number, delta: number): void {
    if (this.ended) return;

    // The run's clock keeps ticking during a dig: speed vs care. Only the
    // tutorial's first dig waits for the player (R2). At 0:00 an open dig may
    // still be finished; then the run ends.
    const { skipped } = gameStore.get().onboarding;
    if (!this.clockHeld || skipped) this.remainingMs -= delta;
    this.showTime();
    this.showStrip();
    if (timeIsUp(this.remainingMs, this.digging || this.choosingDrop)) {
      this.endRun();
      return;
    }
    this.showEndButton();
    if (this.overlayOpen) {
      this.animatePlayer({ x: 0, y: 0 });
      return;
    }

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
    // Move the sprite, not body.reset(): reset() places the body at the
    // sprite's top-left, ignoring that the body sits around the feet, so near
    // the map's edge it counted as outside and jumped the player ~130 px.
    // The physics step reads the body's position from the sprite.
    if (dir.x !== this.lastDir.x || dir.y !== this.lastDir.y) {
      this.player.setPosition(
        Math.round(this.player.x),
        Math.round(this.player.y),
      );
      this.lastDir = dir;
    }
    if (dir.x !== 0 || dir.y !== 0) {
      this.walkedPx += (PLAYER_SPEED * delta) / 1000;
    }
    this.playerBody.setVelocity(dir.x * PLAYER_SPEED, dir.y * PLAYER_SPEED);

    this.updateDetector();
    this.animatePlayer(dir);
  }

  /**
   * Plays the animation that fits what the player is doing (see
   * playerAnim). play() with ignoreIfPlaying keeps a running animation
   * going instead of restarting it every frame.
   */
  private animatePlayer(dir: Direction): void {
    this.facing = facingFor(dir, this.facing);
    this.side = sideOf(this.facing) ?? this.side;
    const anim = playerAnim({
      facing: this.facing,
      side: this.side,
      moving: dir.x !== 0 || dir.y !== 0,
      digging: this.digging,
      revealing: this.revealing,
      signal: this.reading.strength,
    });
    this.player.setFlipX(anim.flip);
    this.player.play({ key: anim.tag, repeat: -1 }, true);
  }

  /**
   * Draws the location's picture, with its moving strip (the sea) on top, and
   * returns its walls: each rectangle on the map's collision layer becomes an
   * invisible static body (the picture is only paint).
   */
  private buildMap(): Phaser.Physics.Arcade.StaticGroup {
    const def = mapFor(this.location.id);
    this.map = readRunMap(this.cache.json.get(def.key) as TiledMap);
    const { scale } = this.map;
    this.add.image(0, 0, def.imageKey).setOrigin(0, 0).setScale(scale);
    this.strip = null;
    if (def.strip) {
      const { key, files, frameMs } = def.strip;
      const sheets = files.map((_, i) => `${key}-${i}`);
      this.strip = this.add
        .sprite(0, 0, sheets[0], 0)
        .setOrigin(0, 0)
        .setScale(scale);
      this.strip.anims.create({
        key: 'loop',
        frames: sheets.flatMap((sheet) =>
          this.anims.generateFrameNumbers(sheet),
        ),
        frameRate: 1000 / frameMs,
        repeat: -1,
      });
      this.strip.play('loop');
      this.showStrip();
    }

    // Props: sprites cut from the picture, over the same pixels, so they
    // only show when the player is behind them.
    this.world = this.add.layer();
    for (const prop of this.map.props) {
      if (!def.props) throw new Error(`map ${def.key} has props but no atlas`);
      this.world.add(
        this.add
          .image(prop.x, prop.y, def.props.key, prop.frame)
          .setOrigin(0, 0)
          .setScale(scale)
          .setDepth(propDepth(prop)),
      );
    }

    const solids = this.physics.add.staticGroup();
    for (const r of this.map.collision) {
      solids.add(this.add.zone(r.x, r.y, r.width, r.height).setOrigin(0, 0));
    }
    return solids;
  }

  /** With "reduce motion" the still picture underneath shows instead. */
  private showStrip(): void {
    this.strip?.setVisible(!gameStore.get().settings.reduceMotion);
  }

  private createPlayer(
    solids: Phaser.Physics.Arcade.StaticGroup,
  ): Phaser.Physics.Arcade.Sprite {
    // The player sheet (loaded in Preload), standing on its feet: the origin
    // is the bottom-centre of the frame.
    const { x, y } = this.map.playerStart;
    const { sheet } = CHARACTERS[gameStore.get().character];
    const player = this.physics.add
      .sprite(x, y, sheet)
      .setOrigin(0.5, 1)
      .setScale(PLAYER_SCALE);
    // One animation per tag in the sheet, on this sprite only.
    player.anims.createFromAseprite(sheet);
    // The dig tag split in two (A12, see playerAnim): dig while the dig is
    // open, then hold up the find on its last frame.
    const dig = player.anims.get(DIG_TAG);
    const frames = dig.frames.map((f) => ({
      key: sheet,
      frame: f.textureFrame,
    }));
    player.anims.create({
      key: 'dig-loop',
      frames: frames.slice(0, DIG_LOOP_FRAMES),
      frameRate: dig.frameRate,
      repeat: -1,
    });
    player.anims.create({ key: 'dig-hold', frames: frames.slice(-1) });
    player.play({ key: 'idle-down', repeat: -1 });
    player.setDepth(playerDepth(y));
    this.world.add(player);
    this.player = player;
    this.playerBody = player.body as Phaser.Physics.Arcade.Body;
    // The body is offset from the frame's top-left corner: centred, at the
    // bottom, around the boots.
    this.playerBody
      .setSize(FEET_WIDTH, FEET_HEIGHT)
      .setOffset((player.width - FEET_WIDTH) / 2, player.height - FEET_HEIGHT);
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
      if (!event.repeat && free(event.timeStamp)) this.askEndRun();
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
      (
        pointer: Phaser.Input.Pointer,
        over: Phaser.GameObjects.GameObject[],
      ) => {
        // A click on the End run or bag button isn't a dig.
        if (over.includes(this.endButton) || over.includes(this.bagPlaque)) {
          return;
        }
        if (free(pointer.event?.timeStamp ?? performance.now())) this.dig();
      },
    );
  }

  /** True while an overlay (dig, bag, question) is open: walking and digging stop. */
  private get overlayOpen(): boolean {
    return this.digging || this.bagOpen || this.confirmOpen;
  }

  /**
   * Buries this run's targets. Each run gets a new seed, so targets move
   * between runs; the seed is logged so a strange run can be replayed.
   */
  /** Where the feet body may go: the whole character stays in view. */
  private walkBounds(): Rect {
    return walkBounds(
      this.map.width,
      this.map.height,
      HUD_BAND_HEIGHT,
      EDGE_GAP,
    );
  }

  private buryTargets(): void {
    const seed = Date.now() >>> 0;
    this.runSeed = seed;
    console.info(`[run] targets seed ${seed}`);
    const rng = createRng(seed);
    // Only where the player can stand, so every target can be dug.
    const area = clipSpawnArea(
      spawnAreaFor(this.map, TARGET_SOLID_PADDING_PX, TARGET_START_CLEAR_PX),
      feetRange(this.walkBounds()),
    );
    this.targets = spawnTargets(
      this.location,
      area,
      getModifiers(gameStore.get()),
      this.detector,
      rng,
    );
    if (getsFirstFind(gameStore.get())) {
      const added = addFirstFind(this.targets, this.location, area, rng);
      this.targets = added.targets;
      this.firstFind = added.find;
      this.clockHeld = added.find !== null;
    }

    // Debug outlines: where targets may go (green) and what's solid (red).
    const areas = this.add.graphics().setVisible(false);
    areas.lineStyle(2, DEBUG_SPAWN);
    for (const r of this.map.spawnAreas) {
      areas.strokeRect(r.x, r.y, r.width, r.height);
    }
    areas.lineStyle(2, DEBUG_SOLID);
    for (const r of this.map.collision) {
      areas.strokeRect(r.x, r.y, r.width, r.height);
    }
    this.debugAreas = areas;

    // Debug markers: a dot per target and its depth. Dim when the detector
    // can't hear it: deeper than it reaches, or junk with discrimination.
    for (const target of this.targets) {
      const reachable = canHear(target, this.detector);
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
      .setPosition(position.x, position.y - PLAYER_HEIGHT - 8);

    this.debugAreas?.setVisible(debugFlags.showTargets);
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
    this.revealing = false;
    const data: DigData = {
      depthCm: target.depthCm,
      item: target.item,
      groundHardness: this.location.groundHardness,
      minCondition: target === this.firstFind ? FIRST_FIND_MIN_CONDITION : 0,
      slowStart:
        target === this.firstFind && !gameStore.get().onboarding.skipped,
      remainingMs: () => this.remainingMs,
      playerOnScreen: () => this.playerOnScreen(),
      onReveal: () => {
        this.revealing = true;
      },
      onDone: (result) => this.finishDig(target, result),
    };
    this.scene.launch(SceneKey.Dig, data);
  }

  /** The dig closed: show what came out of the ground. */
  private finishDig(target: Target, result: DigResult): void {
    this.digging = false;
    this.revealing = false;
    this.overlayClosedAt = performance.now();
    if (this.ended) return;
    // Walking resumes from a whole pixel (see update()).
    this.lastDir = { x: Number.NaN, y: Number.NaN };
    if (result.abandoned) {
      // The first find stays in the ground: giving up can't lose it.
      if (target === this.firstFind) this.targets.push(target);
      this.popUp('Gave up', COLORS.textDim);
      return;
    }
    this.clockHeld = false;
    if (target === this.firstFind) this.firstFind = null;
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
      const filled = becameFull(this.bag, bag);
      this.setBag(bag);
      this.showFoundCard(found);
      // The last slot just filled: offer to head back (C10). The player may
      // keep looking to swap items for better finds.
      // Not after 0:00: the run is ending anyway.
      if (filled && this.remainingMs > 0) {
        this.ask({
          title: 'Bag full - head back?',
          message: 'You can keep looking and swap items.',
          yesLabel: 'Head back',
          noLabel: 'Keep looking',
        });
      }
    } else {
      // No room: choose what to drop, or discard the new find.
      this.openBag(found);
    }
  }

  /**
   * Esc or the End run button: ask first, so a misclick doesn't end the run.
   * Not during a dig or in the bag (C10: Esc gives up the dig or closes the
   * bag there, and the button is greyed out).
   */
  private askEndRun(): void {
    this.ask({
      title: 'End the run now?',
      message: 'Your bag is kept.',
      yesLabel: 'Yes',
      noLabel: 'No',
    });
  }

  /** Opens a yes/no question (ConfirmScene) over the run; yes ends the run. */
  private ask(question: Omit<ConfirmData, 'onDone'>): void {
    if (this.ended || this.overlayOpen) return;
    // Keep the find's card: it sits outside the question's panel.
    this.stopForOverlay(true);
    this.confirmOpen = true;
    this.showEndButton();
    const data: ConfirmData = {
      ...question,
      onDone: (yes) => {
        this.confirmOpen = false;
        this.overlayClosedAt = performance.now();
        this.lastDir = { x: Number.NaN, y: Number.NaN };
        if (yes) this.endRun();
      },
    };
    this.scene.launch(SceneKey.Confirm, data);
  }

  /** The End run button works only when no overlay is open. */
  private showEndButton(): void {
    const usable = !this.ended && !this.overlayOpen;
    if (usable !== this.endButton.isEnabled) this.endButton.setEnabled(usable);
  }

  /** Stops walking, the beep and the dig prompt while an overlay is open. */
  private stopForOverlay(keepCard = false): void {
    this.reading = { strength: 0, target: null, canDig: false };
    this.digPrompt.setVisible(false);
    this.meterFill.setSize(0, METER_HEIGHT);
    this.idText.setVisible(false);
    this.beeper?.update(0, performance.now());
    this.playerBody.setVelocity(0, 0);
    // The last find's card would show through the overlay's dimmed backdrop.
    if (keepCard) return;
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
    this.choosingDrop = newItem !== undefined;
    const data: BagData = {
      bag: this.bag,
      newItem,
      remainingMs: () => this.remainingMs,
      onDone: (bag) => {
        this.bagOpen = false;
        this.choosingDrop = false;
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
    this.bagPlaque
      .setText(`${this.bag.items.length}/${this.bag.size}`)
      .setTint(isFull(this.bag) ? COLORS.gold : COLORS.text);
    this.placeBag();
  }

  /**
   * The bag sits in the top band's right side, just left of the HUD overlay's
   * pause button: icon, then the count, right-aligned.
   */
  private placeBag(): void {
    const line = hudLine(this.scale.width, this.scale.height);
    const right =
      this.scale.width -
      HUD_MARGIN -
      pauseButtonSize(this.scale.width, this.scale.height) -
      2 * line -
      HUD_GAP;
    this.bagPlaque.setX(Math.floor(right - this.bagPlaque.width));
    // End run (C10) sits just left of the bag, on the band's centre line.
    if (!this.endButton) return;
    this.endButton.setPosition(
      this.bagPlaque.x - HUD_GAP - line - Math.ceil(this.endButton.width / 2),
      HUD_CENTRE_Y,
    );
  }

  /**
   * The item card for a find that went into the bag: bottom right, above the
   * signal meter, for a couple of seconds. Walking goes on meanwhile.
   */
  private showFoundCard(item: ItemInstance): void {
    this.foundCard?.destroy();
    const { width, height } = this.scale;
    const k = uiScale(width, height);
    const size = cardSize(k);
    const card = createItemCard(this, item, k)
      .setScrollFactor(0, 0, true)
      .setPosition(
        width - HUD_MARGIN - size.width - px(8, k),
        height - HUD_BOTTOM_HEIGHT - size.height - px(8, k),
      );
    this.foundCard = card;
    // Slides in from the right edge (A10), then fades out.
    const restX = card.x;
    card.x = width;
    this.tweens.add({
      targets: card,
      x: restX,
      duration: 250,
      ease: 'Back.Out',
      onUpdate: () => card.setX(Math.round(card.x)),
    });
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
  }

  /** End run, as tall as the pause button. Made again when that changes. */
  private createEndButton(): void {
    const { width, height } = this.scale;
    const size = pauseButtonSize(width, height);
    const k = uiScale(width, height);
    if (this.endButton?.active && this.endButton.height === size) return;
    this.endButton?.destroy();
    this.endButton = new Button(this, 0, 0, {
      label: 'End run',
      height: size,
      fontSize: pixelFontSize(HUD_TEXT_SCALE),
      k,
      flat: { fill: SHOP_THEME.wood, text: SHOP_THEME.text, padX: 12 },
      onClick: () => this.askEndRun(),
    }).setScrollFactor(0, 0, true);
  }

  private createHud(): void {
    // scrollFactor 0 = pinned to the screen instead of the world, so the HUD
    // doesn't scroll away when the camera follows the player.
    // The top row's plaques bring their own background.
    this.timerPlaque = new HudPlaque(this, ICON_TIME, COLORS.text);
    this.showTime();
    this.bagPlaque = new HudPlaque(this, ICON_BAG, COLORS.text).onPress(
      () => !this.ended && !this.overlayOpen,
      () => this.openBag(),
    );
    this.showBagCount();
    for (const plaque of [this.timerPlaque, this.bagPlaque]) {
      plaque.setScrollFactor(0, 0, true);
    }

    this.createEndButton();
    this.placeBag();

    // Signal meter: a bar that fills with the strongest signal and turns
    // gold when you're close enough to dig. The label is dark: it sits
    // straight on the bright ground, with no strip behind it.
    const meterLabel = this.add
      .bitmapText(0, 0, PIXEL_FONT, 'SIGNAL')
      .setOrigin(1, 0)
      .setTint(COLORS.ink)
      .setScrollFactor(0);
    this.meterLabel = meterLabel;
    const meterBack = new Panel(
      this,
      0,
      0,
      METER_WIDTH + 2 * METER_RIM,
      METER_HEIGHT + 2 * METER_RIM,
      'inset',
    ).setScrollFactor(0);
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
      .bitmapText(0, 0, PIXEL_FONT, 'Dig here!')
      .setOrigin(0.5, 1)
      .setTint(COLORS.gold)
      .setVisible(false);

    // Anchored to screen edges (see layout.ts). The top band is one row on
    // one centre line (ui/hud.ts): money left (HUD overlay), timer centred,
    // bag and pause right.
    onLayout(this, (width, height) => {
      this.timerPlaque.resize();
      this.bagPlaque.resize();
      this.placeTimer();
      this.createEndButton();
      this.placeBag();
      // The meter sits bottom-right: the top-right corner belongs to the
      // HUD overlay's pause button. The bar lines up with the label's capitals.
      const meterRight = width - HUD_MARGIN;
      const meterLeft = meterRight - METER_WIDTH;
      const meterTop = height - HUD_MARGIN - 14;
      // Text's y is the top of its capitals: centre them on the bar.
      meterLabel.setPosition(
        meterLeft - 8,
        meterTop + Math.floor((METER_HEIGHT - TEXT_HEIGHT) / 2),
      );
      meterBack.setPosition(meterLeft - METER_RIM, meterTop - METER_RIM);
      this.meterFill.setPosition(meterLeft, meterTop);
      this.idText.setPosition(meterRight, height - HUD_BOTTOM_HEIGHT - 4);
    });
  }

  private showTime(): void {
    this.timerPlaque
      .setText(formatTime(this.remainingMs))
      .setTint(this.remainingMs <= WARNING_MS ? COLORS.danger : COLORS.text);
    this.placeTimer();
  }

  private placeTimer(): void {
    this.timerPlaque.setX(
      Math.floor((this.scale.width - this.timerPlaque.width) / 2),
    );
  }

  /** For the pause ticket (A15). */
  get placeName(): string {
    return this.location.name;
  }

  get findCount(): number {
    return this.bag.items.length;
  }

  /** Where the player is drawn on screen. */
  private playerOnScreen(): Edges {
    // The sprite's origin is its feet; the camera's view is in world px.
    const view = this.cameras.main.worldView;
    const bottom = Math.round(this.player.y - view.y);
    const x = Math.round(this.player.x - view.x);
    const half = PLAYER_SHAPE.halfWidth;
    return {
      left: x - half,
      top: bottom - PLAYER_HEIGHT,
      right: x + half,
      bottom,
    };
  }

  /** For the tutorial (R2): the player and the signal meter on screen. */
  hintAnchor(name: string): Edges | null {
    if (name === 'player') return this.playerOnScreen();
    if (name === 'end') {
      const { x, y, width, height } = this.endButton;
      return {
        left: x - width / 2,
        top: y - height / 2,
        right: x + width / 2,
        bottom: y + height / 2,
      };
    }
    if (name !== 'meter') return null;
    const right = this.scale.width - HUD_MARGIN;
    const top = this.scale.height - HUD_MARGIN - 14;
    return {
      left: this.meterLabel.x - this.meterLabel.width,
      top: Math.min(top, this.meterLabel.y),
      right,
      bottom: Math.max(top + METER_HEIGHT, this.meterLabel.y + TEXT_HEIGHT),
    };
  }

  /** For the tutorial (R2): the signal, and the way to the first find. */
  hintGuide(): { strength: number; way: { x: number; y: number } | null } {
    const find = this.firstFind;
    return {
      strength: this.reading.strength,
      way: find && {
        x: find.x - this.player.x,
        y: find.y - this.player.y,
      },
    };
  }

  /** For the tutorial's hints (R2); null while another overlay is open. */
  hintFacts(): HintFacts | null {
    if (this.ended || this.overlayOpen) return null;
    return {
      screen: 'Run',
      moved: this.walkedPx >= WALKED_PX,
      canDig: this.reading.canDig,
      bagItems: this.bag.items.length,
    };
  }

  /** True until the run ends and its finds are stored (R1: quitting warns). */
  get inProgress(): boolean {
    return !this.ended;
  }

  private endRun(): void {
    if (this.ended) return;
    this.ended = true;
    // A dig or a full-bag choice is never open here: the run waits for both
    // (timeIsUp). Time can run out while just looking in the bag.
    if (this.bagOpen) {
      this.scene.stop(SceneKey.Bag);
      this.bagOpen = false;
    }
    // And an unanswered question (time ran out while it was open).
    if (this.confirmOpen) {
      this.scene.stop(SceneKey.Confirm);
      this.confirmOpen = false;
    }
    this.showEndButton();
    this.playerBody.setVelocity(0, 0);
    // Stand still where he is, facing the same way.
    const still = playerAnim({
      facing: this.facing,
      side: this.side,
      moving: false,
      digging: false,
      signal: 0,
    });
    this.player.setFlipX(still.flip);
    this.player.play({ key: still.tag, repeat: -1 }, true);
    this.beeper?.update(0, performance.now());
    // The finds go into the save now, before the summary shows: the scene
    // change below autosaves, so a reload on the summary can't lose them.
    const day = gameStore.get().day;
    let items = [...this.bag.items];
    const setsBefore = completedSets(gameStore.get());
    gameStore.update((state) => {
      items = finishRun(state, items, createRng(Date.now() >>> 0)); // cleaned (P3), as stored
    });
    const result: RunSummaryData = {
      locationName: this.location.name,
      day,
      items,
      stats: { ...this.stats },
      completedSets: newlyCompletedSets(setsBefore, gameStore.get()).map(
        (set) => set.name,
      ),
      remainingMs: Math.max(0, this.remainingMs),
    };
    // The summary opens over a blurred picture of the run. A frame later, when
    // any overlay closed above is gone from the screen.
    gameStore.save();
    this.time.delayedCall(50, () =>
      captureBackdrop(this, () =>
        this.scene.start(SceneKey.RunSummary, result),
      ),
    );
  }
}
