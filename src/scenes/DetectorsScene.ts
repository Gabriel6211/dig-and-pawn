import Phaser from 'phaser';
import { drawStamp, stampSize } from '../art/stamp';
import { beepOutput, playSfx } from '../audio/audio';
import { Beeper } from '../audio/beeper';
import { DETECTORS } from '../data/detectors';
import { detectorVoice } from '../data/sounds';
import { channelVolume } from '../systems/audioSettings';
import {
  buyDetector,
  detectorBuyProblem,
  equipDetector,
} from '../systems/detectors';
import { gameStore } from '../systems/gameStore';
import type { DetectorDef } from '../types/detectors';
import { type Button, drawPixelIcon } from '../ui/Button';
import { makeClickable } from '../ui/clickable';
import { COLORS } from '../ui/colors';
import { DETECTOR_ICONS } from '../ui/detectorIcons';
import { Menu } from '../ui/Menu';
import {
  createMenuButton,
  drawDashes,
  drawTicket,
  menuButtonLook,
  PAPER,
} from '../ui/menuStyle';
import { bodyFontFor } from '../ui/pixelFont';
import { addBackdrop } from './backdrop';
import { MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey, type MapData } from './sceneKeys';
import { fadeTo } from './transition';

// Layout in the 960x540 design (F8); px() scales it by the UI scale k.
/** The line under the title starts here or further right. */
const LEGEND_LEFT = 184;
const TICKET = {
  left: 24,
  top: 88,
  width: 216,
  height: 384,
  gap: 16,
  pad: 18,
};
const BACK = { x: 132, y: 509, width: 216, height: 44, cap: 13, drop: 4 };
/** Ranges are shown in metres: one 32 px tile (F8) counts as 1 m. */
const PX_PER_METRE = 32;

/** The parts of one detector's row that change when money or gear changes. */
interface Row {
  detector: DetectorDef;
  button: Button;
  /** The EQUIPPED stamp, shown in the button's place. */
  stamp: Phaser.GameObjects.Graphics;
}

/**
 * Detectors (P2): every detector model on a pawn ticket with its
 * stats, in the menus' style (A15), over a blurred picture of the screen it
 * was opened from. Buy one (it's
 * equipped at once) or equip one you own. Opened from the Shop or the location
 * map (P5), returns to where it came from.
 * Buying or equipping plays one beep in that detector's voice, so you can
 * hear the difference before a run.
 */
export class DetectorsScene extends Phaser.Scene {
  private rows: Row[] = [];
  /** UI scale (F8): how many times the 960x540 design fits the window. */
  private k = 1;
  /** Set when the location map opened this screen: go back there. */
  private mapLocationId?: string;

  constructor() {
    super(SceneKey.Detectors);
  }

  /** Phaser reuses this object every time the screen opens, so reset here. */
  init(data?: MapData): void {
    this.mapLocationId = data?.mapLocationId;
  }

  create(): void {
    this.rows = [];
    this.k = uiScale(this.scale.width, this.scale.height);
    const p = (length: number) => px(length, this.k);
    const backdrop = addBackdrop(this);
    const dim = this.add.rectangle(0, 0, 1, 1, COLORS.shade, 0.45).setOrigin(0);
    const content = this.add.container();
    const art = this.add.graphics();
    content.add(art);

    const title = this.text(14, 0, 'DETECTORS', COLORS.gold);
    title.setPosition(Math.floor((p(MIN_WIDTH) - title.width) / 2), p(24));
    const legend = this.text(
      10,
      0,
      'Deeper targets hold rarer finds. More range finds them sooner.',
      COLORS.text,
    );
    // Centred, but clear of the money in the top left corner.
    const legendX = Math.floor((p(MIN_WIDTH) - legend.width) / 2);
    legend.setPosition(Math.max(p(LEGEND_LEFT), legendX), p(60));
    content.add([title, legend]);

    DETECTORS.forEach((detector, i) => {
      this.rows.push(this.createTicket(content, art, detector, i));
    });

    const back = createMenuButton(this, p(BACK.x), p(BACK.y), this.k, {
      ...BACK,
      label: this.mapLocationId ? 'Back to map' : 'Back to shop',
      look: 'wood',
      onClick: () => this.leave(),
    });
    const note = this.text(
      10,
      0,
      'Deeper Coil and Batteries add to any detector.',
      COLORS.text,
    );
    note.setPosition(p(256), p(BACK.y - 5));
    content.add([back, note]);
    new Menu(this, [...this.rows.map((r) => r.button), back]);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') this.leave();
      };
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
        keyboard.off('keydown', onKey),
      );
    }

    // Money can change while this is open (F9 debug panel): keep buttons right.
    const unsubscribe = gameStore.subscribe(() => this.redraw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
    this.redraw();
    onLayout(this, (width, height) => {
      // A different UI scale means different sizes: rebuild the screen.
      if (Math.abs(uiScale(width, height) - this.k) > 0.001) {
        this.scene.restart(this.mapData);
        return;
      }
      const safe = safeArea(width, height, this.k);
      content.setPosition(safe.x, safe.y);
      backdrop?.setDisplaySize(width, height);
      dim.setSize(width, height);
    });
    // Only the tickets fade in: the game stays in view, blurred, behind them.
    for (const layer of [dim, content]) layer.setAlpha(0);
    this.tweens.add({ targets: [dim, content], alpha: 1, duration: 200 });
  }

  private get mapData(): MapData {
    return { mapLocationId: this.mapLocationId };
  }

  /** Whether a click buys or equips it: not equipped yet, and owned or affordable. */
  private canChoose({ id }: DetectorDef): boolean {
    const state = gameStore.get();
    if (state.equippedDetectorId === id) return false;
    return (
      state.ownedDetectorIds.includes(id) ||
      detectorBuyProblem(state, id) === null
    );
  }

  private leave(): void {
    if (this.mapLocationId) {
      fadeTo(this, SceneKey.LocationSelect, this.mapData);
    } else fadeTo(this, SceneKey.Shop);
  }

  /** Buy it, or equip it if it's already owned. */
  private choose(detector: DetectorDef): void {
    const state = gameStore.get();
    if (state.equippedDetectorId === detector.id) return;
    if (state.ownedDetectorIds.includes(detector.id)) {
      gameStore.update((s) => {
        equipDetector(s, detector.id);
      });
    } else {
      let bought = false;
      gameStore.update((s) => {
        bought = buyDetector(s, detector.id) === null;
      });
      if (!bought) return; // the red price already says why
      playSfx('upgradeBought');
    }
    this.previewBeep(detector.id);
  }

  /** One beep in the detector's voice, at a medium signal. */
  private previewBeep(detectorId: string): void {
    const output = beepOutput();
    if (!output) return;
    const beeper = new Beeper(output, detectorVoice(detectorId), () =>
      channelVolume(gameStore.get().settings, 'sfx'),
    );
    beeper.update(0.6, performance.now());
  }

  /** Each row's button and highlight from the current money and gear. */
  private redraw(): void {
    const state = gameStore.get();
    for (const { detector, stamp, button } of this.rows) {
      const equipped = state.equippedDetectorId === detector.id;
      const owned = state.ownedDetectorIds.includes(detector.id);
      stamp.setVisible(equipped);
      button.setVisible(!equipped);
      if (equipped) continue;
      const affordable = owned || state.money >= detector.cost;
      const look = menuButtonLook(
        !affordable ? 'danger' : owned ? 'paper' : 'orange',
        this.k,
      );
      button
        .setLabel(owned ? 'Equip' : `Buy $${detector.cost}`)
        .setChunky(look.chunky, look.fill, look.text);
    }
  }

  /** One detector's paper ticket, with its stats and a button or stamp. */
  private createTicket(
    content: Phaser.GameObjects.Container,
    art: Phaser.GameObjects.Graphics,
    detector: DetectorDef,
    index: number,
  ): Row {
    const p = (length: number) => px(length, this.k);
    const x = TICKET.left + index * (TICKET.width + TICKET.gap);
    const left = p(x + TICKET.pad);
    const right = p(x + TICKET.width - TICKET.pad);
    const centre = p(x + TICKET.width / 2);
    drawTicket(
      art,
      p(x),
      p(TICKET.top),
      p(TICKET.width),
      p(TICKET.height),
      this.k,
    );
    const add = (cap: number, y: number, value: string, tint: number) => {
      const label = this.text(cap, y, value, tint);
      content.add(label);
      return label;
    };
    add(10, TICKET.top + 16, 'DETECTOR', PAPER.label).x = left;
    const number = add(10, TICKET.top + 16, `No. ${index + 1}`, PAPER.label);
    number.x = right - Math.ceil(number.width);
    drawDashes(art, left, p(TICKET.top + 36), right - left, p(8), p(4));

    const unit = Math.max(1, Math.round(4 * this.k));
    const icon = DETECTOR_ICONS[detector.id];
    if (icon) {
      drawPixelIcon(
        art,
        icon,
        centre - 8 * unit,
        p(TICKET.top + 85) - 8 * unit,
        unit,
      );
    }
    const name = add(14, TICKET.top + 127, detector.name, PAPER.value);
    name.x = centre - Math.floor(name.width / 2);
    const description = add(
      10,
      TICKET.top + 152,
      detector.description,
      PAPER.label,
    )
      .setMaxWidth(right - left)
      .setCenterAlign();
    description.x = centre - Math.floor(description.width / 2);

    statLines(detector).forEach(([label, value], i) => {
      const y = TICKET.top + 208 + i * 21;
      const stat = add(10, y, label, PAPER.label);
      stat.x = left;
      const amount = add(10, y, value, PAPER.value);
      amount.x = right - Math.ceil(amount.width);
      const start = left + Math.ceil(stat.width) + p(6);
      drawDashes(art, start, p(y + 8), amount.x - p(6) - start, p(2), p(2));
    });

    const buttonY = p(TICKET.top + TICKET.height - 44);
    const button = createMenuButton(this, centre, buttonY, this.k, {
      label: '',
      look: 'paper',
      width: TICKET.width - 2 * TICKET.pad,
      height: 48,
      cap: 14,
      onClick: () => this.choose(detector),
    });
    // The button is never greyed out, but a click can still do nothing.
    makeClickable(button, { when: () => this.canChoose(detector) });
    const stamp = this.add.graphics();
    const size = stampSize('EQUIPPED');
    const stampUnit = Math.max(1, Math.round(2.5 * this.k));
    drawStamp(
      stamp,
      'EQUIPPED',
      centre - Math.floor((size.width * stampUnit) / 2),
      buttonY - Math.floor((size.height * stampUnit) / 2),
      stampUnit,
      PAPER.red,
    );
    content.add([button, stamp]);
    return { detector, button, stamp };
  }

  /** Text whose capitals are about `cap` design px tall (x is in game pixels). */
  private text(
    cap: number,
    y: number,
    value: string,
    tint: number,
  ): Phaser.GameObjects.BitmapText {
    const font = bodyFontFor(cap * this.k);
    return this.add
      .bitmapText(0, px(y, this.k), font.font, value, font.size)
      .setTint(tint);
  }
}

/** Label and value of each stat on a detector's ticket. */
function statLines(detector: DetectorDef): [string, string][] {
  return [
    ['Range', `${detector.radiusPx / PX_PER_METRE} m`],
    ['Depth', `${detector.maxDepthCm} cm`],
    ['Run time', `${detector.runSeconds} s`],
    ['Ignores junk', detector.discrimination ? 'Yes' : 'No'],
    ['Names metal', detector.targetId ? 'Yes' : 'No'],
  ];
}
