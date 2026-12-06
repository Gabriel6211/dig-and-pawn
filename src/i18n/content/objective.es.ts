import type { MilestoneDef } from '../../types/objective';

// The lost hoard's milestones (P9) in Spanish, keyed by id. English stays in
// src/data/objective.ts.

export const MILESTONES_ES: Record<
  string,
  Pick<MilestoneDef, 'name' | 'todo' | 'story'>
> = {
  'torn-corner': {
    name: 'Esquina rota',
    todo: 'Sal a detectar a la Playa.',
    story:
      'La esquina rota de un mapa antiguo, arrastrada a la arena. Alguien marcó un tesoro en él. ¡Encuentra el resto!',
  },
  'beach-piece': {
    name: 'Trozo de la Playa',
    todo: 'Completa un juego de la Playa en el libro de colecciones.',
    story:
      'Dentro de una botella, entre los hallazgos de la playa: la costa del mapa. El tesoro está tierra adentro.',
  },
  'battlefield-piece': {
    name: 'Trozo del campo de batalla',
    todo: 'Completa un juego del Viejo campo de batalla en el libro de colecciones.',
    story:
      'Doblado dentro de una vieja bolsa de pólvora: el centro del mapa, con un camino hacia las colinas.',
  },
  'ruins-piece': {
    name: 'Trozo de las Ruinas',
    todo: 'Completa un juego de las Ruinas antiguas en el libro de colecciones.',
    story:
      'Grabado en una placa de bronce: el último trozo. La X está muy honda bajo las Ruinas.',
  },
  'deep-enough': {
    name: 'Bien hondo',
    todo: 'Consigue el Prospector Pro: el tesoro está muy enterrado.',
    story:
      'El Prospector Pro oye cosas enterradas a esa profundidad. Hora de cavar.',
  },
  'the-hoard': {
    name: 'El tesoro perdido',
    todo: 'Desentierra el tesoro en la X de las Ruinas.',
    story:
      '¡Encontraste el tesoro perdido! Se corre la voz, y los clientes pagan un poco más en la tienda que lo encontró.',
  },
};
