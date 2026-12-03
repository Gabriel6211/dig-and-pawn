import { afterEach, describe, expect, it } from 'vitest';
import { en } from './en';
import { es } from './es';
import { browserLanguage, format, isLanguage, setLanguage, t } from './index';
import type { Text } from './types';

afterEach(() => setLanguage('en'));

const parts = (text: Text) =>
  typeof text === 'string' ? [text] : [text.one, text.other];
const names = (text: Text) =>
  [...new Set(parts(text).flatMap((p) => p.match(/\{\w+\}/g) ?? []))].sort();

describe('t', () => {
  it('follows the language', () => {
    expect(t('settings.back')).toBe('Back');
    setLanguage('es');
    expect(t('settings.back')).toBe('Volver');
    expect(t('settings.language', { language: 'Español' })).toBe(
      'Idioma: Español',
    );
  });
});

describe('format', () => {
  it('picks the plural and fills placeholders', () => {
    const items = { one: '{count} item', other: '{count} items' };
    expect(format(items, { count: 1 })).toBe('1 item');
    expect(format(items, { count: 0 })).toBe('0 items');
  });

  it('leaves an unknown placeholder visible and inserts $ as it is', () => {
    expect(format('{a} {b}', { a: '$&' })).toBe('$& {b}');
  });
});

describe('browserLanguage', () => {
  it('takes the first one the game has, else English', () => {
    expect(browserLanguage(['fr-FR', 'es-UY', 'en'])).toBe('es');
    expect(browserLanguage(['fr'])).toBe('en');
    expect(browserLanguage([])).toBe('en');
  });

  it("doesn't take object keys for languages", () => {
    expect(isLanguage('toString')).toBe(false);
  });
});

describe('Spanish', () => {
  it('has the same placeholders as English', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(names(es[key]), key).toEqual(names(en[key]));
    }
  });
});

const FONTS = import.meta.glob<string>('../../public/assets/fonts/*.xml', {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('fonts', () => {
  it.each(['m5x7', 'm5x7-bold', 'm5x7-mid'])('%s has every letter', (font) => {
    const xml = FONTS[`../../public/assets/fonts/${font}.xml`];
    const ids = new Set(
      [...xml.matchAll(/char id="(\d+)"/g)].map((m) => Number(m[1])),
    );
    const used = [...Object.values(en), ...Object.values(es)]
      .flatMap(parts)
      .join('');
    for (const char of used + 'áéíóúüñÁÉÍÓÚÜÑ¿¡') {
      expect(ids.has(char.charCodeAt(0)), char).toBe(true);
    }
  });
});
