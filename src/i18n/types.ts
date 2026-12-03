import type { en } from './en';

/** Text that depends on a number: "1 item", "2 items". */
export interface Plural {
  readonly one: string;
  readonly other: string;
}
export type Text = string | Plural;

type English = typeof en;
export type TextKey = keyof English;

/** A language's whole text: exactly English's keys. */
export type Translation = {
  readonly [K in TextKey]: English[K] extends string ? string : Plural;
};

/** The {placeholders} in a text, read by TypeScript from the English. */
type Names<S> = S extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Names<Rest>
  : never;
type NamesOf<T> = T extends Plural
  ? Names<T['one'] | T['other']> | 'count'
  : Names<T>;

export type Params<K extends TextKey> = Record<
  NamesOf<English[K]>,
  string | number
>;

/** Keys of texts that need no placeholders. */
export type PlainKey = {
  [K in TextKey]: [NamesOf<English[K]>] extends [never] ? K : never;
}[TextKey];
