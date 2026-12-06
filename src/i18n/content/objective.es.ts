import type { MilestoneDef } from '../../types/objective';

// The lost hoard's milestones (P9) in Spanish, keyed by id. English stays in
// src/data/objective.ts.

export const MILESTONES_ES: Record<
  string,
  Pick<MilestoneDef, 'name' | 'todo' | 'story'>
> = {
  'torn-corner': {
    name: 'Esquina rota',
    todo: 'Lee la carta del abuelo.',
    story:
      'La tienda ya es tuya. Pasé la vida buscando el Tesoro Perdido y nunca lo desenterré. Esta esquina es lo único que conservé: el resto del mapa se rompió y se perdió en esta isla. Encuentra los trozos y termina lo que empecé. Con cariño, el abuelo',
  },
  'beach-piece': {
    name: 'Trozo de la Playa',
    todo: 'Completa un juego de la Playa en el libro de colecciones.',
    story:
      'Nota del abuelo, prendida al trozo: "Un rastreador de playa me lo cambió por un puñado de monedas. ¡La costa! El tesoro está tierra adentro, estoy seguro."',
  },
  'battlefield-piece': {
    name: 'Trozo del campo de batalla',
    todo: 'Completa un juego del Viejo campo de batalla en el libro de colecciones.',
    story:
      'Nota del abuelo: "Doblado en la bolsa de pólvora de un soldado. El centro del mapa: un camino por la arcilla, hacia las piedras viejas."',
  },
  'ruins-piece': {
    name: 'Trozo de las Ruinas',
    todo: 'Completa un juego de las Ruinas antiguas en el libro de colecciones.',
    story:
      'Nota del abuelo: "¡El último trozo, y tiene la X! Muy hondo bajo las Ruinas. Más de lo que mi viejo detector podía oír."',
  },
  'deep-enough': {
    name: 'Bien hondo',
    todo: 'Consigue el Prospector Pro: el tesoro está muy enterrado.',
    story:
      'Nota del abuelo: "Con un detector que llegue tan hondo, el tesoro es tuyo. Yo ya era muy mayor. Tú no."',
  },
  'the-hoard': {
    name: 'El Tesoro Perdido',
    todo: 'Desentierra el tesoro en la X de las Ruinas.',
    story:
      'Hiciste lo que el abuelo nunca pudo. Se corre la voz, y los clientes pagan un poco más en la tienda que encontró el Tesoro Perdido.',
  },
};
