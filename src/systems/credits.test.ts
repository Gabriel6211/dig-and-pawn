import { describe, expect, it } from 'vitest';
import creditsFile from '../../CREDITS.md?raw';
import fontXml from '../../public/assets/fonts/m5x7.xml?raw';
import { parseCredits } from './credits';

describe('parseCredits', () => {
  it('reads headings, wrapped paragraphs and bullets', () => {
    expect(
      parseCredits(
        '# Credits\n\n## Art\n\nOne\ntwo.\n\n- **A** by\n  `b`\n- C',
      ),
    ).toEqual([
      { kind: 'title', text: 'Credits' },
      { kind: 'heading', text: 'Art' },
      { kind: 'text', text: 'One two.' },
      { kind: 'text', text: 'A by b' },
      { kind: 'text', text: 'C' },
    ]);
  });

  it('shows a table row without its file and source', () => {
    const table =
      '| File | Track | Author | Source |\n| --- | --- | --- | --- |\n| `a.ogg` | "X" from _Y_ | Z | [s](http://s) |';
    expect(parseCredits(table)).toEqual([
      { kind: 'text', text: '"X" from Y - Z' },
    ]);
  });

  it('keeps link text and leaves out developer notes', () => {
    expect(
      parseCredits(
        'By [Me](http://x)<!-- game:skip --> (in `src`,\nsee docs)<!-- game:end -->.',
      ),
    ).toEqual([{ kind: 'text', text: 'By Me.' }]);
  });
});

describe('CREDITS.md', () => {
  const text = parseCredits(creditsFile)
    .map((line) => line.text)
    .join('\n');

  it('still credits everyone, without file paths', () => {
    for (const name of [
      'Juhani Junkala',
      'ENDESGA',
      'Meshy AI',
      'CC BY 4.0',
      'Daniel Linssen',
      'Stefie Justprince',
      'Jason Kottke',
      'Phaser',
      'jsfxr',
    ]) {
      expect(text).toContain(name);
    }
    expect(text).not.toMatch(/public\/|src\/|scripts\/|game:/);
  });

  it('only uses characters the pixel font has', () => {
    const inFont = new Set(
      [...fontXml.matchAll(/char id="(\d+)"/g)].map((m) => Number(m[1])),
    );
    const missing = [...text].filter(
      (c) => c !== '\n' && !inFont.has(c.codePointAt(0)!),
    );
    expect(missing).toEqual([]);
  });
});
