// Spanish names and texts of the daily events, keyed by event id (T3).
// English stays in src/data/dailyEvents.ts. The numbers come from balance.ts
// too, so both languages always say the same thing.
import {
  FESTIVAL_CUSTOMERS,
  FESTIVAL_TOURISTS,
  LOW_TIDE_TARGETS,
  RAIN_GROUND,
} from '../../data/balance';

export interface EventTextEs {
  name: string;
  effectText: () => string;
  description: () => string;
}

export const EVENTS_ES: Record<string, EventTextEs> = {
  'low-tide': {
    name: 'Marea baja',
    effectText: () => `+${LOW_TIDE_TARGETS} objetivos en la Playa`,
    description: () =>
      `El mar se retira: ${LOW_TIDE_TARGETS} objetivos más por encontrar en la Playa.`,
  },
  rain: {
    name: 'Tras la lluvia',
    effectText: () => 'Suelo blando, excavar es más fácil',
    description: () =>
      `El suelo está blando: el cursor de excavación va un ${Math.round((1 - RAIN_GROUND) * 100)}% más lento en todos los lugares, así que excavar es más fácil.`,
  },
  festival: {
    name: 'Día de feria',
    effectText: () => 'Más clientes, muchos turistas',
    description: () =>
      `Hay multitud en el pueblo: unos ${FESTIVAL_CUSTOMERS} clientes más visitan tu tienda y los turistas son ${FESTIVAL_TOURISTS} veces más probables. Buen día para tener los estantes llenos.`,
  },
  'lucky-ground': {
    name: 'Suelo afortunado',
    effectText: () => 'Más suerte con los hallazgos raros',
    description: () =>
      'Te sientes con suerte: mejores probabilidades de hallazgos raros en todos los lugares. Buen día para una salida larga.',
  },
};
