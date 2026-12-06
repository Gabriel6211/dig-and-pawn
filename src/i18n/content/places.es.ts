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
    rewardText: 'Vitrina de cristal: el doble de coleccionistas',
  },
  'shot-and-powder': {
    name: 'Balas y pólvora',
    rewardText: 'Zonas de excavación un 10% más anchas',
  },
  'dress-uniform': {
    name: 'Uniforme de gala',
    rewardText: 'Vitrinas de terciopelo: los clientes pagan un 10% más',
  },
  'ancient-coins': {
    name: 'Monedas antiguas',
    rewardText: 'Los clientes pagan un 10% más',
  },
  'bronze-hoard': { name: 'Tesoro de bronce', rewardText: '+20 s por salida' },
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
