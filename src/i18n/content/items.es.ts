// Spanish names and descriptions of every item, keyed by item id (T3).
// English stays in src/data/items.ts. Names stay within about 1.3x the English length.

export interface ItemTextEs {
  name: string;
  description: string;
}

export const ITEMS_ES: Record<string, ItemTextEs> = {
  'bottle-cap': {
    name: 'Tapita',
    description:
      'Tapa de acero de una botella de refresco. Cada playa tiene mil.',
  },
  'pull-tab': {
    name: 'Anilla de lata',
    description:
      'Anilla de aluminio de una lata. Suena igualito que el oro. Qué pena.',
  },
  'foil-scrap': {
    name: 'Papel aluminio',
    description: 'Un envoltorio de sándwich arrugado.',
  },
  'rusty-nail': {
    name: 'Clavo oxidado',
    description: 'Seguro de un viejo malecón.',
  },
  'bobby-pin': {
    name: 'Horquilla',
    description: 'La perdió alguien que la necesitaba.',
  },
  'toy-car': {
    name: 'Autito',
    description: 'De metal y lijado por la arena. La pintura se fue hace años.',
  },
  penny: {
    name: 'Un centavo',
    description: 'Una moneda moderna de un centavo.',
  },
  quarter: {
    name: '25 centavos',
    description: 'Una moneda moderna de 25 centavos. Las moneditas suman.',
  },
  'house-key': {
    name: 'Llave de casa',
    description: 'Alguien tuvo una larga caminata de vuelta a casa.',
  },
  'fishing-lure': {
    name: 'Señuelo',
    description: 'Un cucharón brillante, con los anzuelos aún afilados.',
  },
  'costume-earring': {
    name: 'Arete de fantasía',
    description: 'Parece de oro, pero solo por fuera.',
  },
  'wheat-penny': {
    name: 'Centavo de trigo',
    description: 'Una vieja moneda de un centavo con espigas de trigo atrás.',
  },
  'silver-ring': {
    name: 'Anillo de plata',
    description: 'Un aro sencillo de plata de ley, resbalado de un dedo frío.',
  },
  'sterling-charm': {
    name: 'Dije de plata',
    description: 'Una conchita de plata de una pulsera de dijes.',
  },
  'silver-dollar': {
    name: 'Dólar de plata',
    description:
      'Una moneda antigua de plata, pesada. A los coleccionistas les encanta.',
  },
  'gold-chain': {
    name: 'Cadena de oro',
    description:
      'Un collar fino de 14 quilates. Se rompe fácil con una pala descuidada.',
  },
  'wedding-band': {
    name: 'Argolla de boda',
    description: 'Un anillo de oro grabado. Alguien aún lo está buscando.',
  },
  'class-ring': {
    name: 'Anillo de graduación',
    description:
      'Un anillo escolar de oro, grueso, con una piedra azul y la fecha 1962.',
  },
  'pocket-watch': {
    name: 'Reloj de oro',
    description: 'Reloj de tapa, con el cristal roto. Se detuvo a las 4:17.',
  },
  'spanish-escudo': {
    name: 'Escudo español',
    description:
      'Una moneda de oro acuñada a mano, de una flota del tesoro perdida en una tormenta.',
  },
  shrapnel: {
    name: 'Metralla',
    description:
      'Un fragmento dentado de proyectil de hierro. El campo está lleno.',
  },
  'horseshoe-nail': {
    name: 'Clavo de herradura',
    description: 'Cuadrado, forjado a mano y sin valor alguno.',
  },
  'barbed-wire': {
    name: 'Alambre de púas',
    description: 'Un trozo oxidado de la cerca de un granjero de después.',
  },
  'musket-ball': {
    name: 'Bala de mosquete',
    description: 'Una bola de plomo redonda, caída y nunca disparada.',
  },
  'minie-ball': {
    name: 'Bala Minié',
    description: 'Una bala de plomo disparada, aplastada por el impacto.',
  },
  'uniform-button': {
    name: 'Botón de uniforme',
    description: 'Un sencillo botón de latón de una casaca.',
  },
  'canister-shot': {
    name: 'Metralla de bote',
    description: 'Una bola de hierro de la carga de corto alcance de un cañón.',
  },
  'brass-buckle': {
    name: 'Hebilla de latón',
    description: 'Estampada con las letras de un regimiento.',
  },
  'eagle-button': {
    name: 'Botón de águila',
    description:
      'Un botón de latón con un águila con las alas abiertas, aún nítida.',
  },
  'cavalry-spur': {
    name: 'Espuela de caballería',
    description: 'La rodaja todavía gira.',
  },
  'large-cent': {
    name: 'Centavo grande',
    description:
      'Un centavo de cobre del tamaño de medio dólar, del bolsillo de un soldado.',
  },
  'officers-button': {
    name: 'Botón de oficial',
    description: 'Latón dorado. Solo los oficiales los usaban.',
  },
  'powder-flask': {
    name: 'Frasco de pólvora',
    description: 'Un frasco de latón para pólvora, abollado pero entero.',
  },
  'regimental-badge': {
    name: 'Insignia militar',
    description: 'Una insignia de gorra de plata con el lema del regimiento.',
  },
  'sword-hilt': {
    name: 'Empuñadura',
    description:
      'La guarda y el puño de un sable de caballería. La hoja ya no está.',
  },
  'campaign-medal': {
    name: 'Medalla de oro',
    description: 'Otorgada por la batalla que se libró justo aquí.',
  },
  'iron-slag': {
    name: 'Escoria de hierro',
    description: 'Desecho de una forja antigua. Pesada y sin valor.',
  },
  'lead-scrap': {
    name: 'Resto de plomo',
    description: 'Una gota derretida de un techo viejo.',
  },
  'bronze-scrap': {
    name: 'Resto de bronce',
    description: 'Un bulto verde y sin forma. Suena como un tesoro.',
  },
  'bronze-nummus': {
    name: 'Nummus de bronce',
    description: 'Una monedita de bronce con la cara de un emperador.',
  },
  'iron-arrowhead': {
    name: 'Flecha de hierro',
    description: 'Oxidada en forma de hoja, pero inconfundible.',
  },
  'sling-bullet': {
    name: 'Bala de honda',
    description:
      'Una bala de plomo en forma de almendra. Algunas tienen groserías grabadas.',
  },
  'bronze-ring': {
    name: 'Anillo de bronce',
    description: 'Un aro sencillo, verde por los años.',
  },
  'silver-denarius': {
    name: 'Denario de plata',
    description: 'El sueldo de un día de un soldado, hace dos mil años.',
  },
  'bronze-fibula': {
    name: 'Fíbula de bronce',
    description: 'Un broche de capa. El resorte aún funciona.',
  },
  'bronze-figurine': {
    name: 'Figurilla de bronce',
    description: 'Un dios del tamaño de un pulgar, pulido por la devoción.',
  },
  'silver-signet-ring': {
    name: 'Sortija de sello',
    description: 'Tallada con un sello para estampar en cera.',
  },
  'bronze-dagger': {
    name: 'Daga de bronce',
    description:
      'Corta, de hoja en forma de hoja y más antigua que las ruinas que la rodean.',
  },
  'silver-tetradrachm': {
    name: 'Tetradracma de plata',
    description: 'Una moneda grande de plata con un búho atrás.',
  },
  'gold-solidus': {
    name: 'Sólido de oro',
    description: 'Oro puro, acuñado para un emperador.',
  },
  'gold-fibula': {
    name: 'Fíbula de oro',
    description: 'Un broche digno de la capa de un gobernador.',
  },
  'gold-torc': {
    name: 'Torque de oro',
    description: 'Un collar de oro trenzado. Los museos van a llamar.',
  },
};
