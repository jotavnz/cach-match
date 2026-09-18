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
    eyebrow: 'El olor',
    title: '¿Cómo te gusta que huela?',
    helper: 'Elige lo que más te suene. No hace falta saber de perfumes.',
    options: [
      { value: 'fresh', label: 'Fresco y limpio',
        hint: 'A recién bañado, con ropa limpia. Limón, mar, hierba cortada.' },
      { value: 'sweet', label: 'Dulce',
        hint: 'Rico y envolvente, de los que dan ganas de acercarse. Vainilla, caramelo, fruta.' },
      { value: 'floral', label: 'Floral',
        hint: 'A flores: rosa, jazmín, azahar. De estos tenemos pocos, te avisamos.' },
      { value: 'woody', label: 'A madera',
        hint: 'Madera cálida y seca. Discretos, pero se quedan.' },
    ]
  },
  {
    key: 'sillage',
    eyebrow: 'Cuánto se nota',
    title: '¿Quieres que se note mucho?',
    helper: 'Hay a quien le gusta que lo huelan de lejos y hay a quien no.',
    options: [
      { value: 'close',     label: 'Que se note de cerca',
        hint: 'Que lo note quien se te acerque, no toda la habitación. Es lo que hace la mayoría de los perfumes.' },
      { value: 'statement', label: 'Que te pregunten qué traes',
        hint: 'De los que entras y se nota, y dejan rastro por donde pasas.' }
    ]
  },
  {
    key: 'school',
    eyebrow: 'De dónde viene',
    title: '¿Árabe o de diseñador?',
    /*  Antes decia "los arabes huelen mas dulce y duran mas, los de
     *  diseñador son mas discretos". Medido sobre el propio catalogo, eso
     *  generaliza de mas: el 68% de los arabes NO son de presencia fuerte,
     *  el 44% son frescos, y en amaderados los dos grupos estan iguales
     *  (43% y 46%). Lo unico que separa de verdad es el cuerpo, 75% frente
     *  a 35%. El texto dice eso y no repite el topico. */
    helper: 'Es de dónde viene la casa, no de cómo huele. En las dos hay frescos, dulces y amaderados.',
    options: [
      { value: 'arabic',   label: 'Árabe',
        hint: 'Casas de Oriente Medio: Lattafa, Armaf, Afnan, Rasasi. Suelen tener más cuerpo, aunque también las hay frescas y ligeras.' },
      { value: 'designer', label: 'De diseñador',
        hint: 'Las casas de siempre: Armani, Givenchy, Calvin Klein, Paco Rabanne. Aquí encuentras más frescos y florales donde elegir.' },
      { value: 'none',     label: 'No tengo preferencia',
        hint: 'Te mostramos lo mejor de las dos. Es la opción que más abanico te deja.' }
    ]
  },
  {
    key: 'risk',
    eyebrow: 'La elección',
    title: '¿Vas a lo seguro o te arriesgas?',
    helper: 'Para regalar conviene algo que le guste a todos. Si es para ti, arriésgate.',
    options: [
      { value: 'safe',    label: 'A lo seguro',
        hint: 'De los que le gustan a todo el mundo. Una apuesta segura.' },
      { value: 'premium', label: 'Algo menos visto',
        hint: 'Para no oler igual que los demás, pero sin pasarte.' },
      { value: 'strong',  label: 'Que llame la atención',
        hint: 'De los que o encantan o no. No hay término medio.' }
    ]
  },
  {
    key: 'concentration',
    eyebrow: 'Presencia',
    /*  Antes esta pregunta era "¿cuánto quieres que te dure?" con "unas
     *  horas" o "todo el día", y eso no era una elección: nadie quiere que
     *  su perfume se le vaya. Todo el mundo marcaba "todo el día" y los 47
     *  perfumes ligeros del catálogo se quedaban sin salir nunca.
     *
     *  La diferencia real no es cuánto dura, es cuánto pesa. Un "ligero"
     *  lleva más notas volátiles y menos fondo: es más fresco y se va antes.
     *  Uno "que aguanta" tiene más fondo: pesa más y sigue ahí de noche.
     *  Contado así las dos opciones son defendibles, que es lo que hace que
     *  la pregunta sirva para algo. */
    title: '¿Ligero o con presencia?',
    helper: 'No es cuánto dura, es cuánto pesa. El ligero lo puedes repetir durante el día sin que se acumule.',
    options: [
      { value: 'light',   label: 'Ligero y fresco',
        hint: 'Se siente liviano y no satura el ambiente. Si a media tarde quieres refrescarlo, te lo vuelves a echar y sigue oliendo bien: no se acumula ni empalaga.' },
      { value: 'lasting', label: 'Con presencia, que aguante',
        hint: 'Más denso y con más fondo. Te lo pones por la mañana y de noche sigue ahí.' }
    ]
  }
];

/** Etiquetas cortas para el resumen de perfil y el texto del resultado. */
/*  Version corta de cada respuesta, para el resumen y para el aviso de lo
 *  que el perfume no cumple. Tiene que decir LO MISMO que la opcion de la
 *  pregunta: aqui ponia "solo para mi" y "marca conocida" cuando la pregunta
 *  ya decia otra cosa, y leerlo distinto en dos sitios confunde. */
export const LABELS = {
  men: 'hombre', women: 'mujer', unisex: 'unisex',
  casual: 'día a día', date: 'cita', party: 'noche',
  heat: 'calor', warm: 'ni frío ni calor', cool: 'frío',
  fresh: 'fresco y limpio', sweet: 'dulce', floral: 'floral', woody: 'a madera',
  close: 'que se note de cerca', statement: 'que se note mucho',
  arabic: 'árabe', designer: 'de diseñador', none: 'sin preferencia',
  safe: 'a lo seguro', premium: 'menos visto', strong: 'que llame la atención',
  light: 'ligero y fresco', lasting: 'con presencia'
};

/** Nombre de cada pregunta para el desglose del resultado. */
export const DIMENSION_LABELS = {
  person: 'Para quién', occasion: 'Momento', climate: 'Clima',
  style: 'El olor', sillage: 'Cuánto se nota', school: 'De dónde viene',
  risk: 'La elección', concentration: 'Presencia'
};
