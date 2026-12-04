import { describe, expect, it } from 'vitest';
import { SPRITE_SHEETS } from '../data/spriteSheets';
import {
  checkSpriteSheet,
  spriteOrigin,
  type AsepriteJson,
} from './spriteSheets';

// Every exported JSON in public/assets/sprites, read at test time by Vite.
const exported = import.meta.glob<AsepriteJson>(
  '../../public/assets/sprites/*.json',
  { eager: true, import: 'default' },
);
const jsonFor = (key: string) =>
  exported[`../../public/assets/sprites/${key}.json`];

describe('exported sprite sheets', () => {
  it.each(SPRITE_SHEETS)('%s exists and follows the export rules', (key) => {
    const json = jsonFor(key);
    expect(json, `public/assets/sprites/${key}.json is missing`).toBeDefined();
    expect(checkSpriteSheet(key, json)).toEqual([]);
  });

  it('lists every exported sheet in SPRITE_SHEETS', () => {
    const files = Object.keys(exported).map((path) =>
      path.replace(/^.*\/(.*)\.json$/, '$1'),
    );
    expect([...files].sort()).toEqual([...SPRITE_SHEETS].sort());
  });
});

function sheet(overrides: Partial<AsepriteJson['meta']> = {}): AsepriteJson {
  const frame = (x: number) => ({
    frame: { x, y: 0, w: 24, h: 24 },
    duration: 100,
  });
  return {
    frames: { '0': frame(0), '1': frame(24) },
    meta: {
      image: 'item-coin.png',
      frameTags: [{ name: 'shine', from: 0, to: 1, direction: 'forward' }],
      ...overrides,
    },
  };
}

// Broken sheets in, to prove each check really fires.
describe('checkSpriteSheet', () => {
  it('accepts a sheet that follows the rules', () => {
    expect(checkSpriteSheet('item-coin', sheet())).toEqual([]);
  });

  it('rejects names without a known prefix or with capitals', () => {
    expect(checkSpriteSheet('coin', sheet({ image: 'coin.png' }))).toHaveLength(
      1,
    );
    expect(
      checkSpriteSheet('item-Coin', sheet({ image: 'item-Coin.png' })),
    ).toHaveLength(1);
  });

  it('rejects an image name that does not match the key', () => {
    expect(checkSpriteSheet('item-coin', sheet({ image: 'coin.png' }))).toEqual(
      ['item-coin: meta.image is "coin.png", expected "item-coin.png"'],
    );
  });

  it("rejects Aseprite's default frame names", () => {
    const json = sheet();
    json.frames = {
      'coin 0.aseprite': json.frames['0'],
      'coin 1.aseprite': json.frames['1'],
    };
    expect(checkSpriteSheet('item-coin', json)).toHaveLength(2);
  });

  it('rejects frames of the wrong size for the kind', () => {
    expect(
      checkSpriteSheet('char-coin', sheet({ image: 'char-coin.png' })),
    ).toHaveLength(2);
    // Effects can be any size.
    expect(
      checkSpriteSheet('fx-coin', sheet({ image: 'fx-coin.png' })),
    ).toEqual([]);
  });

  it('rejects bad tags', () => {
    const tags = [
      { name: 'Walk Left', from: 0, to: 1, direction: 'forward' },
      { name: 'dig', from: 1, to: 5, direction: 'forward' },
      { name: 'idle', from: 0, to: 0, direction: 'sideways' },
    ];
    expect(
      checkSpriteSheet('item-coin', sheet({ frameTags: tags })),
    ).toHaveLength(3);
  });
});

describe('spriteOrigin', () => {
  it('stands characters on their feet', () => {
    expect(spriteOrigin('char-player-male')).toEqual({ x: 0.5, y: 1 });
  });

  it('centres effects', () => {
    expect(spriteOrigin('fx-coin-spin')).toEqual({ x: 0.5, y: 0.5 });
  });

  it('places tiles and icons by their top-left corner', () => {
    expect(spriteOrigin('tiles-beach')).toEqual({ x: 0, y: 0 });
    expect(spriteOrigin('item-bottle-cap')).toEqual({ x: 0, y: 0 });
  });
});
