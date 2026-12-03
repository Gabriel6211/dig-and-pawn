import type Phaser from 'phaser';

/** Heavy stamp letters, 6x7, for the words the stamps use. */
const LETTERS: Readonly<Record<string, readonly string[]>> = {
  P: ['xxxxx.', 'xx..xx', 'xx..xx', 'xxxxx.', 'xx....', 'xx....', 'xx....'],
  A: ['.xxxx.', 'xx..xx', 'xx..xx', 'xxxxxx', 'xx..xx', 'xx..xx', 'xx..xx'],
  U: ['xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', '.xxxx.'],
  S: ['.xxxxx', 'xx....', 'xx....', '.xxxx.', '....xx', '....xx', 'xxxxx.'],
  E: ['xxxxxx', 'xx....', 'xx....', 'xxxxx.', 'xx....', 'xx....', 'xxxxxx'],
  D: ['xxxxx.', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', 'xxxxx.'],
};
const LETTER_WIDTH = 6;
const LETTER_HEIGHT = 7;
const PAD_X = 4;
const PAD_Y = 3;

/** Whether a stamp can show the word: it only has the letters it needs. */
export function canStamp(word: string): boolean {
  return [...word].every((letter) => letter in LETTERS);
}

/** A stamp's size in art pixels. */
export function stampSize(word: string): { width: number; height: number } {
  return {
    width: word.length * (LETTER_WIDTH + 1) - 1 + 2 * PAD_X,
    height: LETTER_HEIGHT + 2 * PAD_Y,
  };
}

/** Draws a word in a box, like a rubber stamp. Straight: the owner's choice. */
export function drawStamp(
  g: Phaser.GameObjects.Graphics,
  word: string,
  x: number,
  y: number,
  unit: number,
  color: number,
): void {
  const { width, height } = stampSize(word);
  g.fillStyle(color);
  const fill = (col: number, row: number, w: number, h: number) =>
    g.fillRect(x + col * unit, y + row * unit, w * unit, h * unit);
  fill(0, 0, width, 1);
  fill(0, height - 1, width, 1);
  fill(0, 1, 1, height - 2);
  fill(width - 1, 1, 1, height - 2);
  [...word].forEach((letter, i) => {
    LETTERS[letter]?.forEach((cells, row) =>
      [...cells].forEach((cell, col) => {
        if (cell === 'x') {
          fill(PAD_X + i * (LETTER_WIDTH + 1) + col, PAD_Y + row, 1, 1);
        }
      }),
    );
  });
}
