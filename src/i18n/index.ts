/**
 * The game's text in the player's language (T1): t('settings.back').
 *
 * Pure TypeScript. main.ts sets the language from the save; scenes call t()
 * while they're being built, never in a module-level constant (that would
 * keep the language the page started with).
 */
import { en } from './en';
import { es } from './es';
import type { Params, PlainKey, Text, TextKey, Translation } from './types';

export type { PlainKey, TextKey } from './types';

/** Each language in its own words, for the Settings button. */
export const LANGUAGES = { en: 'English', es: 'Español' } as const;
export type Language = keyof typeof LANGUAGES;

const TEXT: Record<Language, Translation> = { en, es };
let current: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(LANGUAGES, value);
}

/** The first of the browser's languages the game has ('es-UY' is 'es'). */
export function browserLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLanguage(base)) return base;
  }
  return 'en';
}

export function getLanguage(): Language {
  return current;
}

export function setLanguage(language: Language): void {
  current = language;
}

/** Picks one/other and fills in the {placeholders}. */
export function format(
  text: Text,
  params: Readonly<Record<string, string | number>> = {},
): string {
  const template =
    typeof text === 'string'
      ? text
      : params.count === 1
        ? text.one
        : text.other;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    String(params[name] ?? whole),
  );
}

export function t<K extends TextKey>(
  key: K,
  ...params: K extends PlainKey ? [] : [Params<K>]
): string {
  return format(TEXT[current][key], params[0]);
}
