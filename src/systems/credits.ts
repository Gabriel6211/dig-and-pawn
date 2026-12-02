/**
 * Turns CREDITS.md into the lines of the credits screen (R1), so the game
 * always shows what the file says.
 *
 * Only the Markdown that file uses: headings, paragraphs, bullet lists and
 * tables. Text between <!-- game:skip --> and <!-- game:end --> is for
 * developers (file names, how to add a row) and is left out of the game.
 */
export interface CreditsLine {
  kind: 'title' | 'heading' | 'text';
  text: string;
}

/** Table columns that only help developers. */
const SKIPPED_COLUMNS = ['File', 'Source'];

export function parseCredits(markdown: string): CreditsLine[] {
  const lines: CreditsLine[] = [];
  /** The paragraph or bullet being collected: Markdown wraps it over lines. */
  let block = '';
  /** The open table's column names, or null outside a table. */
  let columns: string[] | null = null;
  const add = (kind: CreditsLine['kind'], text: string) => {
    const plain = plainText(text);
    if (plain) lines.push({ kind, text: plain });
  };
  const endBlock = () => {
    add('text', block);
    block = '';
  };

  const shown = markdown.replace(
    /<!-- game:skip -->[\s\S]*?<!-- game:end -->/g,
    '',
  );
  for (const raw of shown.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('|')) {
      endBlock();
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim());
      if (!columns) columns = cells;
      else if (!cells.every((cell) => /^:?-+:?$/.test(cell))) {
        const names = columns;
        const kept = cells.filter(
          (_, i) => !SKIPPED_COLUMNS.includes(names[i]),
        );
        add('text', kept.filter(Boolean).join(' - '));
      }
      continue;
    }
    columns = null;
    const heading = /^(#+)\s+(.*)$/.exec(line);
    if (heading) {
      endBlock();
      add(heading[1].length === 1 ? 'title' : 'heading', heading[2]);
    } else if (line === '') {
      endBlock();
    } else if (/^[-*] /.test(line)) {
      endBlock();
      block = line.slice(2);
    } else {
      block += ` ${line}`;
    }
  }
  endBlock();
  return lines;
}

/** Strips links, bold, italics, code marks and comments. */
function plainText(text: string): string {
  return text
    .replace(/<!--.*?-->/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*`]/g, '')
    .replace(/(^|\W)_([^_]+)_(?=\W|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,:;)])/g, '$1')
    .trim();
}
