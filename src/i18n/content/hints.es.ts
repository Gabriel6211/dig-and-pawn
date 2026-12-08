import type { CustomerType } from '../../systems/customers';

/**
 * The tutorial in Spanish (T3), by hint id (src/data/hints.ts). Button names
 * match the Spanish UI in es.ts: Ir a detectar, Terminar salida, Chatarra, Abrir tienda.
 */
export const HINTS_ES: Record<string, string> = {
  welcome: '¡Bienvenido a tu casa de empeños! ¿Es tu primera vez aquí?',
  'go-detecting':
    'Tus estantes están vacíos. Los hallazgos salen de la tierra: pulsa Ir a detectar.',
  'map-beach': 'La Playa es el mejor lugar para empezar. Pulsa Ir a detectar.',
  'run-walk': 'Camina con WASD o con las flechas.',
  'run-signal':
    'Esta es tu barra de señal. Cuanto más cerca estés de algo enterrado, más se llena. Cuando se vuelve dorada, ¡puedes cavar!',
  'run-follow':
    'Hay algo enterrado cerca. Camina hacia donde la barra se llena y los pitidos se aceleran.',
  'run-dig': '¡Estás justo encima! Pulsa Espacio para cavar.',
  'dig-miss':
    '¡Fallaste! El objeto se dañó y valdrá menos. Espera a que la aguja esté en el dorado.',
  'dig-needle':
    'Pulsa Espacio cuando la aguja esté en el dorado. Cada fallo daña el objeto.',
  'run-head-back':
    '¡Buen hallazgo! Sigue buscando hasta que se acabe el tiempo, o pulsa Terminar salida para volver.',
  rarity:
    'Tus hallazgos están en el depósito. Su color es su rareza: cuanto más raros, más valen.',
  junk: 'Chapas, clavos y otra basura son chatarra: valen apenas un dólar, no gastes un estante en ellos. Pulsa Chatarra y el comerciante te compra todo de una vez.',
  'place-item': 'Arrástralo a un estante para ponerlo a la venta.',
  collections:
    'Este es tu libro de colecciones. Guarda cada tipo de objeto que encuentras. Completa un juego para ganar una mejora duradera, como una bolsa más grande. Haz clic para verlo.',
  calendar:
    'Algunos días son especiales, como una feria o la marea baja. Haz clic en el calendario para ver qué viene y prepararte. El evento de hoy aparece bajo el día.',
  board:
    'Este es el tablón de anuncios. Cada día ofrece un objetivo: cúmplelo y ganas un punto para una ventaja que dura para siempre. Su página Ventajas muestra lo que te han dado tus objetivos. Haz clic para verlo.',
  'rare-hidden':
    'No ves el valor de este objeto: tú descubres cuánto vale. Ponlo en un estante y prueba distintos precios.',
  'rare-price':
    'Fíjate en lo que dicen los clientes: "¡Qué ganga!" significa que subas el precio, "¡Carísimo!" que lo bajes. Sus respuestas quedan anotadas.',
  'rare-skill':
    '¿Necesitas ayuda? La Guía de precios, en las mejoras, enseña los valores de cada rareza. Su mejora Llamar a un experto te deja pagar a un experto para saber el valor exacto de un objeto en el depósito.',
  damaged:
    'Este objeto está dañado, así que vale menos. Cuantos menos fallos al cavar, mejor su estado y su precio.',
  'set-price':
    'Tú eliges el precio. Ganga vende rápido, Justo es un buen comienzo, Alto puede no venderse. O escribe el tuyo.',
  'open-shop': '¡Agrega más objetos o abre la tienda!',
  reaction:
    'Los clientes miran el precio y dicen qué opinan. ¿Les gusta? Puede que compren. ¿Muy caro? Bájalo, también mientras están dentro.',
  'first-sale':
    '¡Lo lograste: tu primera venta! Ese es todo el trabajo: encontrar, poner precio, vender y comprar mejor equipo. Te mostraremos cosas nuevas cuando aparezcan.',
  customers: 'Vienen tres tipos de clientes, y les gustan cosas distintas:',
  restock:
    'Puedes reponer mientras hay clientes: arrastra un objeto del depósito a un estante libre.',
  'no-sale':
    'No se vendió. Baja su precio y vuelve a intentarlo después de la próxima salida.',
  'skill-tree': '¡Te alcanza para una mejora! Cómprala en el Árbol de mejoras.',
  'tree-buy':
    'Pasa el cursor sobre una mejora para ver qué hace. Haz clic en una brillante para comprarla.',
  'map-unlocks':
    'Los lugares nuevos esconden mejores hallazgos. Cuestan dinero, y algunos piden un mejor detector. Haz clic en uno para verlo.',
  detectors:
    'Ahorra para un detector mejor: oye más lejos, llega más hondo, ignora la chatarra.',
};

/** The tutorial's touch wording in Spanish (M3), by hint id: HintDef.touchText. */
export const HINTS_TOUCH_ES: Record<string, string> = {
  'run-walk':
    'Camina con la palanca: pon el pulgar en la parte izquierda de la pantalla y deslízalo.',
  'run-dig': '¡Estás justo encima! Toca Cavar para cavar.',
  'dig-needle':
    'Toca cuando la aguja esté en el dorado. Cada fallo daña el objeto.',
  'place-item':
    'Mantenlo pulsado y arrástralo a un estante para ponerlo a la venta.',
  collections:
    'Este es tu libro de colecciones. Guarda cada tipo de objeto que encuentras. Completa un juego para ganar una mejora duradera, como una bolsa más grande. Tócalo para verlo.',
  calendar:
    'Algunos días son especiales, como una feria o la marea baja. Toca el calendario para ver qué viene y prepararte. El evento de hoy aparece bajo el día.',
  board:
    'Este es el tablón de anuncios. Cada día ofrece un objetivo: cúmplelo y ganas un punto para una ventaja que dura para siempre. Su página Ventajas muestra lo que te han dado tus objetivos. Tócalo para verlo.',
  'set-price':
    'Tú eliges el precio. Ganga vende rápido, Justo es un buen comienzo, Alto puede no venderse. O toca el precio para escribir el tuyo.',
  restock:
    'Puedes reponer mientras hay clientes: mantén pulsado un objeto del depósito y arrástralo a un estante libre.',
  'tree-buy':
    'Toca una mejora para ver qué hace. Toca otra vez una brillante para comprarla.',
  'map-unlocks':
    'Los lugares nuevos esconden mejores hallazgos. Cuestan dinero, y algunos piden un mejor detector. Toca uno para verlo.',
};

/** What each kind of customer likes, as in CUSTOMER_LESSON. */
export const CUSTOMER_LESSON_ES: Record<CustomerType, string> = {
  tourist:
    'Vienen más seguido. Pagan un poco más por hallazgos comunes y poco comunes, y dejan propina. Evitan los épicos y legendarios.',
  collector:
    'Pagan lo máximo por hallazgos raros, épicos y legendarios. No les interesan los comunes.',
  bargainHunter: 'Les gusta cualquier hallazgo, pero solo a precio bajo.',
};

/** The first day's tasks, by id (FIRST_DAY_TASKS). */
export const FIRST_DAY_TASKS_ES: Record<string, string> = {
  find: 'Encontrar algo',
  dig: 'Desenterrarlo',
  back: 'Volver a la tienda',
  shelf: 'Ponerlo en un estante',
  open: 'Abrir la tienda',
  sell: 'Venderlo',
};
