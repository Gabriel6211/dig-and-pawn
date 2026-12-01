import Phaser from 'phaser';
import { PALETTE } from '../art/palette';
import { buildPlayerAnims, PLAYER_FRAME } from '../art/player';

/** Texture key of the player's sheet (docs/ART.md naming). */
export const PLAYER_KEY = 'char-player';

/** The global animation key for one of the player's tags, e.g. `walk-up`. */
export function playerAnimKey(tag: string): string {
  return `${PLAYER_KEY}-${tag}`;
}

/** Frames per row of the sheet; a grid keeps the texture under 4096 px. */
const SHEET_COLUMNS = 8;

/**
 * Turns the player's pixel maps (src/art/player.ts) into one texture, a
 * sprite sheet with the frames in a grid (named "0", "1"..., like an
 * Aseprite export), and one looping animation per tag. Call once, before the
 * Run scene starts (BootScene does).
 */
export function registerPlayerArt(scene: Phaser.Scene): void {
  if (scene.textures.exists(PLAYER_KEY)) return;
  const anims = buildPlayerAnims();
  const all = Object.values(anims).flatMap((anim) => anim.frames);
  const rows = Math.ceil(all.length / SHEET_COLUMNS);
  const blank = '.'.repeat(PLAYER_FRAME);
  const sheet = Array.from({ length: rows * PLAYER_FRAME }, (_, y) => {
    const row = Math.floor(y / PLAYER_FRAME);
    return Array.from({ length: SHEET_COLUMNS }, (_, col) => {
      const frame = all[row * SHEET_COLUMNS + col];
      return frame ? frame[y % PLAYER_FRAME] : blank;
    }).join('');
  });
  const texture = scene.textures.generate(PLAYER_KEY, {
    data: sheet,
    pixelWidth: 1,
    // Phaser's type only lists hex-digit keys, but any character works.
    palette: PALETTE as unknown as Phaser.Types.Create.Palette,
  });
  if (!texture) throw new Error('Could not make the player texture');
  all.forEach((_, i) => {
    const x = (i % SHEET_COLUMNS) * PLAYER_FRAME;
    const y = Math.floor(i / SHEET_COLUMNS) * PLAYER_FRAME;
    texture.add(String(i), 0, x, y, PLAYER_FRAME, PLAYER_FRAME);
  });

  let next = 0;
  for (const [tag, anim] of Object.entries(anims)) {
    scene.anims.create({
      key: playerAnimKey(tag),
      frames: anim.frames.map(() => ({
        key: PLAYER_KEY,
        frame: String(next++),
      })),
      frameRate: anim.fps,
      repeat: -1,
    });
  }
}
