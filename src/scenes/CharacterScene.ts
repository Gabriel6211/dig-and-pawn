import Phaser from 'phaser';
import { drawDuskBeach } from '../art/duskBeach';
import {
  CHARACTER_IDS,
  CHARACTERS,
  type CharacterId,
} from '../data/characters';
import { t } from '../i18n';
import { gameStore } from '../systems/gameStore';
import type { Button } from '../ui/Button';
import { makeClickable } from '../ui/clickable';
import { paletteColor } from '../ui/colors';
import { Menu } from '../ui/Menu';
import {
  createHeading,
  createMenuButton,
  drawDashes,
  drawTicket,
} from '../ui/menuStyle';
import { MIN_WIDTH, px, safeArea, uiScale } from './layout';
import { onLayout } from './resize';
import { SceneKey } from './sceneKeys';
import { addAsepriteSprite } from './sprites';
import { fadeIn, fadeTo } from './transition';

// Sizes in pixels of the 960x540 design, scaled by the UI scale k (layout.ts).
const TITLE_Y = 56;
const CARD = { y: 92, width: 360, height: 324, gap: 32 };
/** Inside a card: where the pictures stand, and the button's middle. */
const PICTURES_BOTTOM = 232;
const KEEPER_X = 108;
const WALKER_X = 262;
const BUTTON = { y: 276, width: 220, height: 52, cap: 14 };
const BACK = { y: 466, width: 186, height: 52, cap: 13, edge: 6, drop: 4 };
const STATUS_Y = 518;
const BEACH_STEP_MS = 66;

/**
 * Who to play as, after New game on the title screen: a card for each
 * character, as the shopkeeper and as the detectorist, who walks while the
 * card is selected. The old game is only replaced when one is chosen, so
 * Back (or Esc) keeps it.
 */
export class CharacterScene extends Phaser.Scene {
  private leaving = false;
  private drawBeach: (time: number) => void = () => {};
  private beachDrawnAt = 0;

  constructor() {
    super(SceneKey.Character);
  }

  create(): void {
    this.leaving = false;
    const k = uiScale(this.scale.width, this.scale.height);
    const s = (n: number) => px(n, k);
    const beach = this.add.graphics();
    const content = this.add.container();
    content.add(
      createHeading(
        this,
        s(MIN_WIDTH / 2),
        s(TITLE_Y),
        t('character.title'),
        22,
        k,
        paletteColor('Y'),
      ),
    );

    const left = (MIN_WIDTH - 2 * CARD.width - CARD.gap) / 2;
    const buttons = CHARACTER_IDS.map((id, i) =>
      this.createCard(content, s(left + i * (CARD.width + CARD.gap)), k, id),
    );
    const back = createMenuButton(this, s(MIN_WIDTH / 2), s(BACK.y), k, {
      ...BACK,
      label: t('character.back'),
      look: 'wood',
      block: true,
      onClick: () => this.leave(SceneKey.Title),
    });
    content.add(back);
    new Menu(this, [...buttons, back]);
    this.input.keyboard?.on('keydown-ESC', (event: KeyboardEvent) => {
      if (!event.repeat) this.leave(SceneKey.Title);
    });

    this.drawBeach = (time) => {
      this.beachDrawnAt = time;
      const still = gameStore.get().settings.reduceMotion;
      const { width, height } = this.scale;
      drawDuskBeach(beach, width, height, k, still ? null : time);
    };
    onLayout(this, (width, height) => {
      if (Math.abs(uiScale(width, height) - k) > 0.001) {
        // Not while fading out: a restart would cancel the fade.
        if (!this.leaving) this.scene.restart();
        return;
      }
      const safe = safeArea(width, height, k);
      content.setPosition(safe.x, safe.y);
      this.drawBeach(this.game.loop.time);
    });
    fadeIn(this);
  }

  update(time: number): void {
    if (time - this.beachDrawnAt < BEACH_STEP_MS) return;
    if (gameStore.get().settings.reduceMotion) return;
    this.drawBeach(time);
  }

  /** A character's card, its left edge at `x`. Returns the button that picks it. */
  private createCard(
    content: Phaser.GameObjects.Container,
    x: number,
    k: number,
    id: CharacterId,
  ): Button {
    const s = (n: number) => px(n, k);
    const { sheet, keeper } = CHARACTERS[id];
    const y = s(CARD.y);
    const bottom = y + s(PICTURES_BOTTOM);
    const ticket = this.add.graphics();
    drawTicket(ticket, x, y, s(CARD.width), s(CARD.height), k);
    drawDashes(ticket, x + s(24), bottom, s(CARD.width - 48), s(8), s(4));
    const scale = Math.max(1, Math.floor(2 * k));
    const portrait = this.add
      .image(x + s(KEEPER_X), bottom, keeper)
      .setOrigin(0.5, 1)
      .setScale(scale);
    const walker = addAsepriteSprite(
      this,
      x + s(WALKER_X),
      bottom,
      sheet,
      'idle-down',
    ).setScale(scale);
    // The whole card can be clicked, not just its button.
    const area = this.add
      .zone(x, y, s(CARD.width), s(CARD.height))
      .setOrigin(0);
    const button = createMenuButton(
      this,
      x + s(CARD.width / 2),
      y + s(BUTTON.y),
      k,
      {
        ...BUTTON,
        label: t(`character.${id}`),
        look: 'orange',
        onClick: () => this.choose(id),
      },
    );
    makeClickable(area, { onClick: () => button.press() });
    area.on('pointerover', () => button.emit('hover'));
    area.on('pointerout', () => button.emit('unhover'));
    button.on('focuschange', () => {
      const tag = button.isFocused ? 'walk-down' : 'idle-down';
      walker.play({ key: tag, repeat: -1 }, true);
    });
    content.add([ticket, portrait, walker, area, button]);
    return button;
  }

  private choose(id: CharacterId): void {
    if (this.leaving) return;
    if (gameStore.newGame(id)) {
      // Empty data, or Phaser reuses the last (the old game's selection).
      this.leave(SceneKey.Shop, {});
      return;
    }
    this.showProblem();
  }

  private showProblem(): void {
    const k = uiScale(this.scale.width, this.scale.height);
    const safe = safeArea(this.scale.width, this.scale.height, k);
    createHeading(
      this,
      safe.x + px(MIN_WIDTH / 2, k),
      safe.y + px(STATUS_Y, k),
      t('character.backupFailed'),
      10,
      k,
      paletteColor('R'),
    );
  }

  private leave(key: SceneKey, data?: object): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeTo(this, key, data);
  }
}
