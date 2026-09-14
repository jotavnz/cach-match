/**
 * Caché Match — el flujo de preguntas.
 *
 * Solo datos, sin logica: el motor (engine.js) lee las claves de aqui.
 * Cada opcion declara el `value` que consume su señal correspondiente.
 *
 * `hard: true`  -> filtro duro, descarta candidatos.
 * `skippable`   -> muestra "Skip" en la barra superior.
 * `multi: true` -> multi-seleccion.
 * `hint`        -> lo que el cliente ve al tocar el signo de interrogacion.
 *                  Dicen que va a recibir, en su idioma, no en el nuestro.
 *                  Solo se lo salta "Para quien": ahi no hay nada que aclarar.
 */
export const QUESTIONS = [
  {
    key: 'person',
    hard: true,
    eyebrow: 'Para quién',
    title: '¿Para quién buscamos?',
    helper: 'Arrancamos por aquí para no hacerte perder el tiempo con lo que no va.',
    options: [
      { value: 'men',    label: 'Hombre' },
      { value: 'women',  label: 'Mujer' },
      { value: 'unisex', label: 'Unisex' }
    ]
  },
  {
    key: 'occasion',
    eyebrow: 'Momento',
    title: '¿Dónde lo vas a usar más?',
    helper: 'El mismo perfume puede ser perfecto en una cena y demasiado para la oficina.',
    options: [
      { value: 'casual', label: 'El día a día',
        hint: 'El trabajo entra aquí. Algo cómodo que puedas llevar a diario sin que incomode en un sitio cerrado ni te canse a media tarde.' },
      { value: 'date',   label: 'Una cita',
        hint: 'Cálido y cercano. De los que se notan cuando alguien se te acerca, no desde la puerta.' },
      { value: 'party',  label: 'Noche y eventos',
        hint: 'Tu versión nocturna: oud, cuero, tabaco, café. Más oscuro que el de una cita, no más fuerte.' }
    ]
  },
  {
    key: 'climate',
    eyebrow: 'Clima',
    title: '¿Con qué clima lo vas a llevar?',
    helper: 'El calor abre el perfume y lo vuelve más intenso. El frío lo guarda y lo alarga.',
    options: [
      { value: 'heat', label: 'Calor',
        hint: 'Cítricos, acuáticos y verdes: los que el calor no vuelve pesados ni empalagosos.' },
      { value: 'warm', label: 'Templado',
        hint: 'Florales, frutales y especiados. Es el rango más ancho: te sirve casi todo el año.' },
      { value: 'cool', label: 'Frío',
        hint: 'Ámbar, maderas, resinas y cuero. El frío en vez de apagarlos los alarga.' }
    ]
  },
  {
    key: 'style',
    eyebrow: 'Familia',
    title: '¿Cómo te gusta que huela?',
    helper: 'Las familias de siempre. Y si no lo tienes claro, dilo: no pasa nada.',
    options: [
      { value: 'fresh', label: 'Fresco y limpio',
        hint: 'Esa sensación de recién salido de la ducha, con la ropa limpia puesta. Limón, aire de mar, hierba recién cortada.' },
      { value: 'sweet', label: 'Dulce',
        hint: 'Rico y envolvente, de los que dan ganas de acercarse. Vainilla, caramelo, fruta madura, un toque de café.' },
      { value: 'floral', label: 'Floral',
        hint: 'Flores de verdad: rosa, jazmín, azahar. Luminoso y elegante. Te avisamos de que tenemos pocos así.' },
      { value: 'woody', label: 'Amaderado',
        hint: 'Madera cálida con un fondo seco. De los que no gritan, pero se quedan.' },
      { value: 'any', label: 'No lo sé',
        hint: 'No pasa nada, le pasa a mucha gente. Lo resolvemos con el resto de lo que nos cuentes.' }
    ]
  },
  {
    key: 'sillage',
    eyebrow: 'Presencia',
    title: '¿Que se note al entrar, o que sea tu secreto?',
    helper: 'Hay quien quiere que lo noten desde lejos y quien prefiere que solo lo note quien se acerca.',
    options: [
      { value: 'close',     label: 'Discreto, solo para mí',
        hint: 'Se queda pegado a la piel: lo hueles tú y quien te abrace. Tenemos pocos así, es la opción donde menos veces damos en el clavo.' },
      { value: 'room',      label: 'Que se note al acercarse',
        hint: 'Se nota a un brazo de distancia. Ni pasas desapercibido ni llenas la sala. Es lo que hace la mayoría de los perfumes.' },
      { value: 'statement', label: 'Que pregunten qué traes',
        hint: 'De los que hacen que te pregunten qué traes. Entras y se nota, y deja rastro por donde pasas.' }
    ]
  },
  {
    key: 'school',
    eyebrow: 'Escuela',
    title: '¿Árabe o diseñador?',
    helper: 'Los árabes son más dulces y duran más. Los de diseñador, más discretos. Si no lo tienes claro, sáltatelo.',
    options: [
      { value: 'arabic',   label: 'Árabe',
        hint: 'Lattafa, Armaf, Afnan, Al Haramain. Más dulces, más intensos y te duran mucho más de lo que cuestan.' },
      { value: 'designer', label: 'Diseñador',
        hint: 'Las casas de siempre. Más discretos y reconocibles: el nombre pesa tanto como el olor.' },
      { value: 'none',     label: 'No tengo preferencia',
        hint: 'Te mostramos lo mejor de las dos. Es la respuesta que más opciones te abre.' }
    ]
  },
  {
    key: 'risk',
    eyebrow: 'La elección',
    title: '¿Qué tan segura debe ser la elección?',
    helper: 'Un regalo pide algo que le guste a todo el mundo. Si es para ti, puedes arriesgar más.',
    options: [
      { value: 'safe',    label: 'Segura, que guste a todos',
        hint: 'Perfume seguro, no falla. De los que le gustan a todo el mundo y nunca quedas mal.' },
      { value: 'premium', label: 'Algo menos común',
        hint: 'Menos visto. Para cuando no quieres oler igual que los demás, pero sin arriesgar de más.' },
      { value: 'strong',  label: 'Arriesgado, que marque',
        hint: 'De los que llaman la atención. O encanta o no se soporta: término medio no hay.' }
    ]
  },
  {
    key: 'concentration',
    eyebrow: 'Duración',
    title: '¿Cuánto quieres que te dure?',
    helper: 'No nos fiamos de lo que diga el frasco, sino de cómo se porta el perfume en la piel.',
    options: [
      { value: 'light',   label: 'Ligero',
        hint: 'Se va en unas horas y lo puedes volver a poner sin cansarte de él.' },
      { value: 'lasting', label: 'Que dure',
        hint: 'Te lo pones en la mañana y por la noche sigue ahí.' }
    ]
  }
];

/** Etiquetas cortas para el resumen de perfil y el texto del resultado. */
export const LABELS = {
  men: 'hombre', women: 'mujer', unisex: 'unisex',
  casual: 'día a día', date: 'cita', party: 'noche',
  heat: 'calor', warm: 'templado', cool: 'frío',
  fresh: 'fresco', sweet: 'dulce', floral: 'floral', woody: 'amaderado',
  close: 'discreto', room: 'presencia media', statement: 'estela larga',
  arabic: 'árabe', designer: 'diseñador', none: 'sin preferencia',
  safe: 'elección segura', premium: 'poco común', strong: 'arriesgado',
  light: 'ligero', lasting: 'larga duración', any: 'sin filtro'
};

/** Nombre de cada pregunta para el desglose del resultado. */
export const DIMENSION_LABELS = {
  person: 'Para quién', occasion: 'Momento', climate: 'Clima',
  style: 'Familia', sillage: 'Presencia', school: 'Escuela',
  risk: 'La elección', concentration: 'Duración'
};
