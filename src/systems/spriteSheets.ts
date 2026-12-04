/**
 * Rules for sprite sheets exported from Aseprite (docs/ART.md), as pure
 * functions so they can be tested without Phaser.
 */

/** The parts of Aseprite's JSON export that we rely on. */
export interface AsepriteJson {
  frames: Record<
    string,
    { frame: { x: number; y: number; w: number; h: number }; duration: number }
  >;
  meta: {
    image: string;
    frameTags?: { name: string; from: number; to: number; direction: string }[];
  };
}

/** Key prefixes from docs/ART.md › Naming. */
const KINDS = [
  'item',
  'char',
  'tiles',
  'prop',
  'ui',
  'icon',
  'frame',
  'fx',
  'portrait',
] as const;
type Kind = (typeof KINDS)[number];

/**
 * Frame size each kind must have (docs/ART.md › Sizes). Others are free. The
 * player's is wider, for the detector held out to one side.
 */
const FRAME_SIZES: Partial<Record<Kind, number>> = {
  item: 24,
  char: 72,
  icon: 8,
  portrait: 48,
};

const PLAYER_FRAME_WIDTH = 96;

const KEY_PATTERN = new RegExp(`^(${KINDS.join('|')})(-[a-z0-9]+)+$`);
const TAG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DIRECTIONS = ['forward', 'reverse', 'pingpong'];

function kindOf(key: string): Kind | undefined {
  return KINDS.find((kind) => key.startsWith(`${kind}-`));
}

/**
 * The origin (anchor point) a sprite of this key uses, as Phaser's 0..1
 * fractions of the frame. Characters stand on their feet (bottom-centre), so
 * comparing y sorts who's in front; effects spawn around a point (centre);
 * everything else, like tiles and icons, is placed by its top-left corner.
 */
export function spriteOrigin(key: string): { x: number; y: number } {
  switch (kindOf(key)) {
    case 'char':
      return { x: 0.5, y: 1 };
    case 'fx':
      return { x: 0.5, y: 0.5 };
    default:
      return { x: 0, y: 0 };
  }
}

/**
 * Checks one exported sheet against the export rules. Returns a list of
 * problems, empty when the sheet is fine.
 */
export function checkSpriteSheet(key: string, json: AsepriteJson): string[] {
  const problems: string[] = [];
  const bad = (message: string) => problems.push(`${key}: ${message}`);

  if (!KEY_PATTERN.test(key)) {
    bad(`name must be <${KINDS.join('|')}>-<words>, lowercase with dashes`);
  }
  if (json.meta.image !== `${key}.png`) {
    bad(`meta.image is "${json.meta.image}", expected "${key}.png"`);
  }

  // Phaser's createFromAseprite finds frames by their number, so each frame
  // must be named "0", "1", ... (Aseprite: Item Filename "{frame}").
  const names = Object.keys(json.frames);
  if (names.length === 0) bad('has no frames');
  names.forEach((name, index) => {
    if (name !== String(index)) {
      bad(`frame "${name}" must be named "${index}" (export with {frame})`);
    }
  });

  const size = FRAME_SIZES[kindOf(key) as Kind];
  const width = key.startsWith('char-player-') ? PLAYER_FRAME_WIDTH : size;
  Object.entries(json.frames).forEach(([name, { frame, duration }]) => {
    if (size !== undefined && (frame.w !== width || frame.h !== size)) {
      bad(`frame ${name} is ${frame.w}x${frame.h}, expected ${width}x${size}`);
    }
    if (!(duration > 0)) bad(`frame ${name} has no duration`);
  });

  for (const tag of json.meta.frameTags ?? []) {
    if (!TAG_PATTERN.test(tag.name)) {
      bad(`tag "${tag.name}" must be lowercase with dashes, e.g. walk-left`);
    }
    if (tag.from < 0 || tag.to >= names.length || tag.from > tag.to) {
      bad(
        `tag "${tag.name}" uses frames ${tag.from}-${tag.to} that don't exist`,
      );
    }
    if (!DIRECTIONS.includes(tag.direction)) {
      bad(`tag "${tag.name}" has unknown direction "${tag.direction}"`);
    }
  }
  return problems;
}
