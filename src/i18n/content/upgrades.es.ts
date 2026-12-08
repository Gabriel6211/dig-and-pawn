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
  /** What each level does, when every level differs (Price Guide). */
  levels?: readonly string[];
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
  spade: {
    name: 'Pala firme',
    statName: 'Pasos de excavación',
    perLevel: 'Cada excavación tiene 1 paso menos',
  },
  eye: {
    name: 'Ojo entrenado',
    statName: 'Rarezas conocidas',
    firstLevel:
      'Las excavaciones nombran los hallazgos comunes; el resto muestra ???',
    perLevel: 'Las excavaciones nombran una rareza más, la siguiente',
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
  expert: {
    name: 'Llamar a un experto',
    statName: 'Tasación experta',
    perLevel: 'Paga a un experto en el depósito para saber el valor exacto',
  },
  cleaning: {
    name: 'Estación de limpieza',
    statName: 'Estado de los hallazgos',
    perLevel: 'Los hallazgos nuevos ganan +15 de estado (no los rotos)',
  },
  'guide-common': {
    name: 'Guía de precios: Común',
    statName: 'Valor (común)',
    perLevel: 'Objetos comunes: valor aproximado, cercano y exacto',
    levels: [
      'Rangos de valor aproximados de objetos comunes',
      'Rangos de valor cercanos de objetos comunes',
      'Valores exactos de objetos comunes',
    ],
  },
  'guide-uncommon': {
    name: 'Guía de precios: Poco común',
    statName: 'Valor (poco común)',
    perLevel: 'Objetos poco comunes: valor aproximado, cercano y exacto',
    levels: [
      'Rangos de valor aproximados de objetos poco comunes',
      'Rangos de valor cercanos de objetos poco comunes',
      'Valores exactos de objetos poco comunes',
    ],
  },
  'guide-rare': {
    name: 'Guía de precios: Raro',
    statName: 'Valor (raro)',
    perLevel: 'Objetos raros: valor aproximado, cercano y exacto',
    levels: [
      'Rangos de valor aproximados de objetos raros',
      'Rangos de valor cercanos de objetos raros',
      'Valores exactos de objetos raros',
    ],
  },
  'guide-epic': {
    name: 'Guía de precios: Épico',
    statName: 'Valor (épico)',
    perLevel: 'Objetos épicos: valor aproximado, cercano y exacto',
    levels: [
      'Rangos de valor aproximados de objetos épicos',
      'Rangos de valor cercanos de objetos épicos',
      'Valores exactos de objetos épicos',
    ],
  },
  'guide-legendary': {
    name: 'Guía de precios: Legendario',
    statName: 'Valor (legendario)',
    perLevel: 'Objetos legendarios: valor aproximado, cercano y exacto',
    levels: [
      'Rangos de valor aproximados de objetos legendarios',
      'Rangos de valor cercanos de objetos legendarios',
      'Valores exactos de objetos legendarios',
    ],
  },
};
