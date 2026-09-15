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
    title: '¿Para quién es?',
    helper: 'Empezamos por aquí para no enseñarte lo que no va.',
    options: [
      { value: 'men',    label: 'Hombre' },
      { value: 'women',  label: 'Mujer' },
      { value: 'unisex', label: 'Unisex' }
    ]
  },
  {
    key: 'occasion',
    eyebrow: 'Momento',
    title: '¿Dónde lo vas a usar?',
    helper: 'Lo que va bien en una cena puede ser mucho para la oficina.',
    options: [
      { value: 'casual', label: 'Para el día a día',
        hint: 'El trabajo entra aquí. Algo cómodo, que no moleste en un sitio cerrado ni te canse a media tarde.' },
      { value: 'date',   label: 'Para una cita',
        hint: 'Cálido y cercano. De los que se notan cuando alguien se te acerca, no desde la puerta.' },
      { value: 'party',  label: 'Para salir de noche',
        hint: 'Tu versión de noche: más oscuro y más rico. Oud, cuero, tabaco, café.' }
    ]
  },
  {
    key: 'climate',
    eyebrow: 'Clima',
    title: '¿Hace calor o frío donde lo vas a usar?',
    helper: 'El calor lo vuelve más fuerte. El frío lo hace durar más.',
    options: [
      { value: 'heat', label: 'Calor',
        hint: 'Cítricos y frescos: los que el calor no vuelve pesados.' },
      { value: 'warm', label: 'Ni frío ni calor',
        hint: 'Flores, frutas y especias. Es lo que más te sirve todo el año.' },
      { value: 'cool', label: 'Frío',
        hint: 'Ámbar, maderas y cuero. Con frío no se apagan, duran más.' }
    ]
  },
  {
    key: 'style',
    eyebrow: 'Familia',
    title: '¿Cómo te gusta que huela?',
    helper: 'Si no lo tienes claro, dilo tranquilo. Lo sacamos por el resto.',
    options: [
      { value: 'fresh', label: 'Fresco y limpio',
        hint: 'A recién bañado, con ropa limpia. Limón, mar, hierba cortada.' },
      { value: 'sweet', label: 'Dulce',
        hint: 'Rico y envolvente, de los que dan ganas de acercarse. Vainilla, caramelo, fruta.' },
      { value: 'floral', label: 'A flores',
        hint: 'Rosa, jazmín, azahar. Bonito y elegante. Te avisamos: de estos tenemos pocos.' },
      { value: 'woody', label: 'A madera',
        hint: 'Madera cálida y seca. De los que no gritan, pero se quedan.' },
      { value: 'any', label: 'Ni idea',
        hint: 'Tranquilo, le pasa a casi todo el mundo. Lo resolvemos con lo demás que nos cuentes.' }
    ]
  },
  {
    key: 'sillage',
    eyebrow: 'Presencia',
    title: '¿Quieres que se note mucho?',
    helper: 'Hay a quien le gusta que lo huelan de lejos y hay a quien no.',
    options: [
      { value: 'close',     label: 'Que se note de cerca',
        hint: 'Que lo note quien se te acerque, no el cuarto entero. Es lo que hace la mayoría de los perfumes.' },
      { value: 'statement', label: 'Que te pregunten qué traes',
        hint: 'De los que entras y se nota, y dejan rastro por donde pasas.' }
    ]
  },
  {
    key: 'school',
    eyebrow: 'Escuela',
    title: '¿Árabe o de marca conocida?',
    helper: 'Los árabes son más dulces y duran más. Los de marca, más discretos. Si te da igual, sáltatela.',
    options: [
      { value: 'arabic',   label: 'Árabe',
        hint: 'Lattafa, Armaf, Afnan, Al Haramain. Más dulces, más fuertes y te duran mucho para lo que cuestan.' },
      { value: 'designer', label: 'De marca conocida',
        hint: 'Las marcas de siempre. Más discretos, y el nombre pesa tanto como el olor.' },
      { value: 'none',     label: 'Me da igual',
        hint: 'Te enseñamos lo mejor de las dos. Es la que más opciones te abre.' }
    ]
  },
  {
    key: 'risk',
    eyebrow: 'La elección',
    title: '¿Vas a lo seguro o te arriesgas?',
    helper: 'Para regalar conviene algo que le guste a todos. Si es para ti, arriésgate.',
    options: [
      { value: 'safe',    label: 'A lo seguro',
        hint: 'De los que le gustan a todo el mundo. Con este no quedas mal.' },
      { value: 'premium', label: 'Algo menos visto',
        hint: 'Para no oler igual que los demás, pero sin pasarte.' },
      { value: 'strong',  label: 'Que llame la atención',
        hint: 'De los que o encantan o no se aguantan. Término medio no hay.' }
    ]
  },
  {
    key: 'concentration',
    eyebrow: 'Duración',
    title: '¿Cuánto quieres que te dure?',
    helper: 'No miramos lo que dice el frasco, sino cómo se porta en la piel.',
    options: [
      { value: 'light',   label: 'Unas horas',
        hint: 'Se va en unas horas y te lo puedes volver a echar sin cansarte.' },
      { value: 'lasting', label: 'Todo el día',
        hint: 'Te lo pones en la mañana y de noche sigue ahí.' }
    ]
  }
];

/** Etiquetas cortas para el resumen de perfil y el texto del resultado. */
export const LABELS = {
  men: 'hombre', women: 'mujer', unisex: 'unisex',
  casual: 'día a día', date: 'cita', party: 'noche',
  heat: 'calor', warm: 'ni frío ni calor', cool: 'frío',
  fresh: 'fresco', sweet: 'dulce', floral: 'a flores', woody: 'a madera',
  close: 'solo para mí', room: 'se nota de cerca', statement: 'se nota de lejos',
  arabic: 'árabe', designer: 'marca conocida', none: 'le da igual',
  safe: 'a lo seguro', premium: 'menos visto', strong: 'que llame la atención',
  light: 'unas horas', lasting: 'todo el día', any: 'sin filtro'
};

/** Nombre de cada pregunta para el desglose del resultado. */
export const DIMENSION_LABELS = {
  person: 'Para quién', occasion: 'Momento', climate: 'Clima',
  style: 'Familia', sillage: 'Presencia', school: 'Escuela',
  risk: 'La elección', concentration: 'Duración'
};
