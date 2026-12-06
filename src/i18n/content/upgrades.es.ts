// Spanish text of the upgrade tracks, keyed by track id (T3). Every level of a
// track shares it; the level number is added by upgradeName(). English stays in
// src/data/upgrades.ts.

export interface TrackTextEs {
  name: string;
  /** The stat it changes, shown in the popup. */
  statName: string;
  /** What ONE level does. */
  perLevel: string;
  /** What level 1 does, when it differs. */
  firstLevel?: string;
}

export const TRACKS_ES: Record<string, TrackTextEs> = {
  bag: {
    name: 'Bolsa más grande',
    statName: 'Espacios en la bolsa',
    perLevel: '+2 espacios en la bolsa',
  },
  battery: {
    name: 'Pilas nuevas',
    statName: 'Duración de la salida',
    perLevel: '+15 s por salida',
  },
  coil: {
    name: 'Bobina profunda',
    statName: 'Profundidad',
    perLevel: '+10 cm de profundidad del detector',
  },
  shovel: {
    name: 'Mejor pala',
    statName: 'Ancho de la zona',
    perLevel: 'Zonas de excavación un 15% más anchas',
  },
  shelf: {
    name: 'Estante extra',
    statName: 'Estantes de la tienda',
    perLevel: '+1 estante en la tienda',
  },
  lights: {
    name: 'Luces brillantes',
    statName: 'Clientes al día',
    perLevel: '+2 clientes al día',
  },
  velvet: {
    name: 'Vitrinas de terciopelo',
    statName: 'Bono de precio',
    perLevel: 'Los clientes pagan con gusto un 5% más',
  },
  cabinet: {
    name: 'Vitrina de cristal',
    statName: 'Parte de coleccionistas',
    perLevel: 'El doble de coleccionistas',
  },
  cleaning: {
    name: 'Estación de limpieza',
    statName: 'Estado de los hallazgos',
    perLevel: 'Los hallazgos nuevos ganan +15 de estado (no los rotos)',
  },
  appraisal: {
    name: 'Tasación',
    statName: 'Rangos de valor',
    firstLevel: 'Ver rangos de valor de objetos raros y mejores',
    perLevel: 'Rangos de valor un 30% más estrechos',
  },
  cleandig: {
    name: 'Excavación limpia',
    statName: 'Bonus por excavar limpio',
    perLevel: 'Excavar sin fallos un hallazgo épico o mejor suma 3 s',
  },
  cleantime: {
    name: 'Pulso firme',
    statName: 'Bonus por excavar limpio',
    perLevel: 'Las excavaciones limpias suman 2 s más',
  },
  cleanreach: {
    name: 'Ojo experto',
    statName: 'Cuentan desde',
    firstLevel: 'También cuentan los hallazgos raros',
    perLevel: 'También cuentan los poco comunes',
  },
};
