// Spanish names and texts of the collection sets and locations, keyed by id (T3).
// English stays in src/data/collections.ts and src/data/locations.ts.

export const COLLECTIONS_ES: Record<
  string,
  { name: string; rewardText: string }
> = {
  'pocket-change': {
    name: 'Monedas sueltas',
    rewardText: '+1 espacio en la bolsa',
  },
  'lost-jewellery': {
    name: 'Joyas perdidas',
    rewardText: '1.5 veces más coleccionistas',
  },
  'shot-and-powder': {
    name: 'Balas y pólvora',
    rewardText: 'Zonas de excavación un 10% más anchas',
  },
  'dress-uniform': {
    name: 'Uniforme de gala',
    rewardText: 'Clientes dispuestos a pagar un 5% más',
  },
  'ancient-coins': {
    name: 'Monedas antiguas',
    rewardText: '1.5 veces más coleccionistas',
  },
  'bronze-hoard': { name: 'Tesoro de bronce', rewardText: '+10 s por salida' },
};

export const LOCATIONS_ES: Record<
  string,
  { name: string; description: string }
> = {
  beach: {
    name: 'Playa',
    description: 'Arena suave, joyas perdidas y muchas tapitas.',
  },
  battlefield: {
    name: 'Viejo campo de batalla',
    description:
      'Balas de mosquete, botones y hebillas bajo arcilla rica en hierro.',
  },
  ruins: {
    name: 'Ruinas antiguas',
    description:
      'Monedas romanas y bronce, enterrados hondo entre las piedras.',
  },
};
