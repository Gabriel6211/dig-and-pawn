import type Phaser from 'phaser';

/** Heavy stamp letters, 6x7, for the words the stamps use. */
const LETTERS: Readonly<Record<string, readonly string[]>> = {
  P: ['xxxxx.', 'xx..xx', 'xx..xx', 'xxxxx.', 'xx....', 'xx....', 'xx....'],
  A: ['.xxxx.', 'xx..xx', 'xx..xx', 'xxxxxx', 'xx..xx', 'xx..xx', 'xx..xx'],
  U: ['xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', '.xxxx.'],
  S: ['.xxxxx', 'xx....', 'xx....', '.xxxx.', '....xx', '....xx', 'xxxxx.'],
  E: ['xxxxxx', 'xx....', 'xx....', 'xxxxx.', 'xx....', 'xx....', 'xxxxxx'],
  D: ['xxxxx.', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', 'xxxxx.'],
  Q: ['.xxxx.', 'xx..xx', 'xx..xx', 'xx..xx', 'xx.xxx', 'xx..x.', '.xxx.x'],
  I: ['xxxxxx', '..xx..', '..xx..', '..xx..', '..xx..', '..xx..', 'xxxxxx'],
};
const LETTER_WIDTH = 6;
const LETTER_HEIGHT = 7;
const PAD_X = 4;
const PAD_Y = 3;
/** One art pixel up every two letters: about 4 degrees. */
const COLUMNS_PER_STEP = 2 * (LETTER_WIDTH + 1);

/**
 * How far up a column is. Steps fall between letters, so none is cut in two.
 */
function stepsUp(col: number, letters: number): number {
  const last = Math.ceil(letters / 2) - 1;
  const step = Math.floor((col - PAD_X) / COLUMNS_PER_STEP);
  return Math.max(0, Math.min(step, last));
}

/** A stamp's size in art pixels, with its slant. */
export function stampSize(word: string): { width: number; height: number } {
  const width = word.length * (LETTER_WIDTH + 1) - 1 + 2 * PAD_X;
  const slant = stepsUp(width, word.length);
  return { width, height: LETTER_HEIGHT + 2 * PAD_Y + slant };
}

/**
 * Draws a word in a box, like a rubber stamp tilted by 4 degrees. It's slanted
 * in whole art pixels, because rotating it in the engine would blur it.
 */
export function drawStamp(
  g: Phaser.GameObjects.Graphics,
  word: string,
  x: number,
  y: number,
  unit: number,
  color: number,
): void {
  const { width, height } = stampSize(word);
  const boxHeight = LETTER_HEIGHT + 2 * PAD_Y;
  const slant = height - boxHeight;
  g.fillStyle(color);
  const dot = (col: number, row: number) => {
    const up = stepsUp(col, word.length);
    g.fillRect(x + col * unit, y + (row + slant - up) * unit, unit, unit);
  };
  for (let col = 0; col < width; col++) {
    dot(col, 0);
    dot(col, boxHeight - 1);
  }
  for (let row = 1; row < boxHeight - 1; row++) {
    dot(0, row);
    dot(width - 1, row);
  }
  [...word].forEach((letter, i) => {
    LETTERS[letter]?.forEach((cells, row) =>
      [...cells].forEach((cell, col) => {
        if (cell === 'x') {
          dot(PAD_X + i * (LETTER_WIDTH + 1) + col, PAD_Y + row);
        }
      }),
    );
  });
}
