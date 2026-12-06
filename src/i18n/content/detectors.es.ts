// Spanish names and descriptions of every detector, keyed by detector id (T3).
// English stays in src/data/detectors.ts. Models are product names: the
// descriptive ones are translated, 'Prospector Pro' stays as it is.

export const DETECTORS_ES: Record<
  string,
  { name: string; description: string }
> = {
  rusty: {
    name: 'Oxidado 100',
    description: 'Tu primer detector. Pita con todo.',
  },
  wide: {
    name: 'Barrido amplio',
    description: 'Bobina grande: más lejos y más hondo. Ignora la chatarra.',
  },
  deep: {
    name: 'Sonda profunda',
    description: 'Angosta pero honda. Dice qué metal es. Batería larga.',
  },
  pro: {
    name: 'Prospector Pro',
    description: 'Hondo, amplio y con batería larga. Lo hace todo.',
  },
};
