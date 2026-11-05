/**
 * Caché Match — el flujo de preguntas.
 *
 * Solo datos, sin logica: el motor (engine.js) lee las claves de aqui.
 * Cada opcion declara el `value` que consume su señal correspondiente.
 *
 * `hard: true`  -> filtro duro, descarta candidatos.
 * `agotada`     -> texto que se enseña cuando el catalogo no tiene ni un
 *                  perfume capaz de cumplir esa opcion con lo ya contestado.
 *                  La opcion se desactiva; quien pregunta ve por que.
 * `legacy`      -> indices de opcion de versiones anteriores, para que un
 *                  enlace compartido entonces siga reconstruyendo lo mismo.
 * `skippable`   -> muestra "Skip" en la barra superior.
 * `multi: true` -> multi-seleccion. Solo puede haber una y va la ultima: su
 *                  boton dice "Ver mi match".
 * `legacyPorLargo` -> como `legacy`, pero solo para enlaces de N cifras: sirve
 *                  cuando lo que cambio fue cuantas preguntas habia.
 * `hint`        -> lo que el cliente ve al tocar el signo de interrogacion.
 *                  Dicen que va a recibir, en su idioma, no en el nuestro.
 *
 *                  NUNCA cifras de inventario. "De estos tenemos 22" es un
 *                  dato de almacen: al cliente no le sirve para elegir y le
 *                  pone a pensar en nuestro stock en vez de en su perfume.
 *                  Un hint describe a que huele y para que sirve, y se acaba.
 *
 *                  Los lleva la opcion que necesita aclararse. "Para quien"
 *                  no lleva ninguno: hombre, mujer y unisex se entienden
 *                  solos, y todo lo que se podia añadir eran cuentas.
 */
import { IDIOMA } from './idioma.js';

const QUESTIONS_ES = [
  {
    key: 'person',
    hard: true,
    eyebrow: 'Para quién',
    title: '¿Para quién es?',
    helper: 'Empezamos por aquí para no enseñarte lo que no va.',
    /*  Sin hints, a proposito. Se probaron y se quitaron: para explicar que
     *  "unisex" estrecha el catalogo habia que contarle al cliente cuantos
     *  perfumes hay de cada cosa, y eso es informacion nuestra, no suya.
     *  Hombre, Mujer y Unisex se entienden sin glosario; lo que pasa por
     *  dentro -- que hombre y mujer arrastran tambien los unisex -- es
     *  problema del motor.
     *
     *  La consecuencia que SI le afecta se le dice cuando le afecta: al
     *  llegar a la escuela, "de diseñador" aparece apagada con su motivo. */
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
      /*  Decia "de los que se notan cuando alguien se te acerca, no desde la
       *  puerta", pero la cita admite perfumes que proyectan fuerte (obligar
       *  a que fueran de cerca bajaba la cita del 87% al 65%), y cuanto se
       *  nota ya lo pregunta "¿Cuánto quieres que se note?". Lo que SI tienen
       *  todos es un acorde calido: es la regla de frag_merge.ocasiones. */
      { value: 'date',   label: 'Para una cita',
        hint: 'Cálido y envolvente, para tenerlo cerca. De los que se quedan en la memoria.' },
      /*  Desde oct. 2026 "noche" sale de los votos de dia y noche de
       *  Fragrantica, no de los acordes ni de la estela. El hint anterior
       *  prometia "que se note mas" y "maderas, ambar y dulces densos": lo
       *  primero ya no lo decide esta opcion, y lo segundo solo se cumplia el
       *  63% de las veces, porque a que huele lo elige la pregunta del olor.
       *  Se describe el momento y nada mas.
       *
       *  (Antes de eso decia "oud, cuero, tabaco, cafe", que solo recibia el
       *  8%, y quien no queria cuero dejaba de marcar "noche": un hint que
       *  promete de mas no solo engaña en la salida, corrompe la entrada.) */
      { value: 'party',  label: 'Para salir de noche',
        hint: 'De los que la gente elige para la noche: salir, bailar o una cena larga.' }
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
      /*  El limon salio de aqui: ahora tiene opcion propia, "Cítrico", y si
       *  el hint lo seguia prometiendo, quien queria mar y ropa limpia
       *  dudaba entre las dos. */
      { value: 'fresh', label: 'Fresco y limpio',
        hint: 'A recién bañado, con ropa limpia. Mar, hierba cortada, lavanda.' },
      { value: 'sweet', label: 'Dulce',
        hint: 'Rico y envolvente, de los que dan ganas de acercarse. Vainilla, caramelo, fruta.' },
      /*  Decia "de estos tenemos pocos, te avisamos": era verdad con 21
       *  florales de 111, y ademas era una cifra de inventario. Con el
       *  catalogo completo hay 300. */
      { value: 'floral', label: 'Floral',
        hint: 'A flores: rosa, jazmín, azahar.' },
      { value: 'woody', label: 'A madera',
        hint: 'Madera cálida y seca. Discretos, pero se quedan.' },
      /*  Va la ULTIMA aunque en pantalla quedaria mejor junto a "fresco": el
       *  enlace compartido guarda la POSICION de la opcion, y meterla en
       *  medio haria que los enlaces viejos con "dulce" abrieran "cítrico".
       *  Ver `legacy` y decodeInto() en ui.js. */
      { value: 'citrus', label: 'Cítrico',
        hint: 'Limón, naranja, bergamota, toronja. Alegre y chispeante, como recién exprimido.' },
    ]
  },
  {
    key: 'sillage',
    eyebrow: 'Presencia',
    /*  Esta pregunta y "¿Ligero o con presencia?" eran dos y ahora son una.
     *
     *  Medido sobre el catalogo completo preguntaban casi lo mismo: el 98% de
     *  los perfumes que se notan mucho salian tambien "con presencia", y quien
     *  contestaba "que se note mucho" + "ligero" tenia 6 perfumes de 1.322.
     *  Ademas la de presencia era la que menos movia el resultado (59%) y
     *  "ligero" se cumplia solo el 61% de las veces.
     *
     *  Tres escalones, y cada perfume cae en uno: ver presencia() en
     *  engine.js. Van de menos a mas, que es como se piensa.
     *
     *  Los enlaces de antes tenian ocho cifras y aqui solo 'close' y
     *  'statement'; `legacyPorLargo` los sigue leyendo bien. */
    title: '¿Cuánto quieres que se note?',
    helper: 'Hay a quien le gusta que lo huelan de lejos y hay a quien no.',
    legacyPorLargo: { 8: ['close', 'statement'] },
    options: [
      { value: 'light',     label: 'Ligero, para refrescarte',
        hint: 'Liviano y fresco. Te lo vuelves a echar a media tarde y no se acumula ni empalaga.' },
      { value: 'close',     label: 'De cerca, pero que aguante',
        hint: 'Lo nota quien se te acerca, no toda la habitación. Y de noche sigue ahí.' },
      { value: 'statement', label: 'Que deje estela',
        hint: 'De los que entras y se nota, y dejan rastro por donde pasas. Que te pregunten qué traes.' }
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
        hint: 'Las casas de siempre: Armani, Givenchy, Calvin Klein, Paco Rabanne. Aquí encuentras más frescos y florales donde elegir.',
        /*  Se apaga sola cuando no hay catalogo detras. Hoy pasa al pedir
         *  unisex: los 21 unisex del inventario son todos arabes, y dejar
         *  la opcion viva significaba prometer algo que el 100% de las
         *  veces acababa en un arabe. El texto lo dice y no se esconde.
         *  `{person}` lo rellena la UI con la respuesta anterior. */
        agotada: 'Ahora mismo no tenemos perfumes {person} de diseñador.' },
      { value: 'none',     label: 'No tengo preferencia',
        hint: 'Te mostramos lo mejor de las dos. Es la opción que más abanico te deja.' }
    ]
  },
  {
    key: 'risk',
    eyebrow: 'La elección',
    /*  Eran tres opciones y ahora son dos.
     *
     *  "Algo menos visto" vivia en medio de "a lo seguro" y "que llame la
     *  atencion", y en medio de un eje no hay nada que elegir: medido sobre
     *  los 3.888 perfiles, las tres opciones devolvian el mismo #1 el 62-64%
     *  de las veces. El dato tenia la culpa -- eran tres etiquetas sueltas y
     *  47 perfumes llevaban dos a la vez -- pero con tres opciones tampoco
     *  se arreglaba: partir 122 perfumes en tres deja 40 por opcion y el
     *  motor ya no puede honrarla a la vez que las otras siete (cumplimiento
     *  66%). Partido en dos: influencia 37% -> 57%, solape 63% -> 43% y el
     *  cumplimiento aguanta en 78%.
     *
     *  Los que pedian "menos visto" caen en "que llame la atencion": es el
     *  lado del catalogo que menos gente lleva, que es lo que pedian. */
    title: '¿Vas a lo seguro o te arriesgas?',
    helper: 'Para regalar conviene algo que le guste a todos. Si es para ti, arriésgate.',
    /*  Enlaces compartidos antes de pasar a dos opciones: el codigo de la
     *  URL es la POSICION de la opcion, asi que al quitar una, el 1 y el 2
     *  viejos apuntarian a otra cosa. Esta tabla traduce los indices de
     *  entonces (0 seguro, 1 menos visto, 2 llama la atencion) y sigue
     *  valiendo para los de ahora. */
    legacy: ['safe', 'strong', 'strong'],
    options: [
      { value: 'safe',    label: 'A lo seguro',
        hint: 'De los que le gustan a todo el mundo. Los ponemos y nadie pregunta qué es, pero a nadie le molesta.' },
      { value: 'strong',  label: 'Que llame la atención',
        hint: 'De los que menos gente lleva. O encantan o no, no hay término medio.' }
    ]
  },
  {
    key: 'avoid',
    multi: true,
    eyebrow: 'Lo que no',
    /*  La unica pregunta en negativo, y va la ULTIMA: es multiple, y el
     *  boton de las multiples dice "Ver mi match". Marcar ninguna vale: es
     *  "me gusta todo".
     *
     *  Con 111 perfumes no hacia falta porque lo que no te gustaba casi nunca
     *  llegaba arriba. Con 1.322 hay decenas de candidatos que cumplen todo,
     *  y basta un acorde que alguien odia para que el match le parezca malo.
     *  Que lleva cada opcion: EVITA en engine.js.
     *
     *  `agotada` salta cuando choca con el olor que pidio: "floral" + "no
     *  soporto las flores" no deja ni uno. `{style}` lo rellena la UI. */
    title: '¿Qué olor no soportas?',
    helper: 'Marca todos los que quieras, o ninguno. Los dejamos fuera.',
    options: [
      { value: 'no-dulce',    label: 'Lo muy dulce',
        hint: 'Vainilla, caramelo, azúcar: lo que empalaga.',
        agotada: 'Con «{style}», que es lo que elegiste, no quedaría ninguno.' },
      { value: 'no-flores',   label: 'Las flores',
        hint: 'Rosa, jazmín, nardo: lo que huele a florería.',
        agotada: 'Con «{style}», que es lo que elegiste, no quedaría ninguno.' },
      { value: 'no-frutal',   label: 'Lo frutal',
        hint: 'Frutos rojos, durazno, piña: la fruta dulce.',
        agotada: 'Con «{style}», que es lo que elegiste, no quedaría ninguno.' },
      { value: 'no-especias', label: 'Las especias',
        hint: 'Pimienta, canela, clavo, cardamomo.',
        agotada: 'Con «{style}», que es lo que elegiste, no quedaría ninguno.' },
      { value: 'no-talco',    label: 'El talco',
        hint: 'Lo atalcado: iris, violeta, a polvo de bebé.',
        agotada: 'Con «{style}», que es lo que elegiste, no quedaría ninguno.' },
      { value: 'no-oscuro',   label: 'Oud, cuero o humo',
        hint: 'Lo oscuro: oud, cuero, tabaco, ahumado. Aunque sea poquito.',
        agotada: 'Con «{style}», que es lo que elegiste, no quedaría ninguno.' }
    ]
  }
];

/** Etiquetas cortas para el resumen de perfil y el texto del resultado. */
/*  Version corta de cada respuesta, para el resumen y para el aviso de lo
 *  que el perfume no cumple. Tiene que decir LO MISMO que la opcion de la
 *  pregunta: aqui ponia "solo para mi" y "marca conocida" cuando la pregunta
 *  ya decia otra cosa, y leerlo distinto en dos sitios confunde. */
const LABELS_ES = {
  men: 'hombre', women: 'mujer', unisex: 'unisex',
  casual: 'día a día', date: 'cita', party: 'noche',
  heat: 'calor', warm: 'ni frío ni calor', cool: 'frío',
  fresh: 'fresco y limpio', sweet: 'dulce', floral: 'floral', woody: 'a madera',
  citrus: 'cítrico',
  light: 'ligero', close: 'de cerca y que aguante', statement: 'que deje estela',
  arabic: 'árabe', designer: 'de diseñador', none: 'sin preferencia',
  safe: 'a lo seguro', strong: 'que llame la atención',
  'no-dulce': 'nada muy dulce', 'no-flores': 'sin flores', 'no-frutal': 'nada frutal',
  'no-especias': 'sin especias', 'no-talco': 'sin talco', 'no-oscuro': 'sin oud ni cuero'
};

/** Nombre de cada pregunta para el desglose del resultado. */
const DIMENSION_LABELS_ES = {
  person: 'Para quién', occasion: 'Momento', climate: 'Clima',
  style: 'El olor', sillage: 'Presencia', school: 'De dónde viene',
  risk: 'La elección', avoid: 'Lo que no soportas'
};


/* ===========================================================================
   LO MISMO, EN INGLÉS

   Sólo el texto. La estructura —las claves, los `value`, el `hard`, el
   `legacy`— vive arriba y no se repite: duplicar el array entero era
   garantizar que un día se añadiera una opción en un idioma y no en el otro.

   Lo que se traduce NO es palabra por palabra. Un hint tiene que sonar a
   alguien de la tienda explicándote algo, y eso en inglés se dice de otra
   manera: "de los que se quedan en la memoria" no es "of those that stay in
   memory". Se traduce la intención, que es lo que el comentario de cada
   opción explica arriba.
   =========================================================================== */
const TEXTOS_EN = {
  person: {
    eyebrow: 'Who for',
    title: 'Who is it for?',
    helper: 'We start here so we don’t show you what won’t work.',
    options: {
      men:    { label: 'Men' },
      women:  { label: 'Women' },
      unisex: { label: 'Unisex' }
    }
  },
  occasion: {
    eyebrow: 'Occasion',
    title: 'Where will you wear it?',
    helper: 'What works at dinner can be too much for the office.',
    options: {
      casual: { label: 'Everyday',
        hint: 'Work counts here. Something easy that won’t crowd a closed room or wear you out by mid-afternoon.' },
      date:   { label: 'For a date',
        hint: 'Warm and enveloping, made to be close. The kind that stays in people’s memory.' },
      party:  { label: 'A night out',
        hint: 'The kind people choose for the night: going out, dancing or a long dinner.' }
    }
  },
  climate: {
    eyebrow: 'Climate',
    title: 'Is it hot or cold where you’ll wear it?',
    helper: 'Heat makes it stronger. Cold makes it last longer.',
    options: {
      heat: { label: 'Hot',
        hint: 'Citrus and fresh notes: the ones heat doesn’t turn heavy.' },
      warm: { label: 'Neither',
        hint: 'Flowers, fruit and spice. This is what serves you best all year round.' },
      cool: { label: 'Cold',
        hint: 'Amber, woods and leather. Cold doesn’t flatten them, they last longer.' }
    }
  },
  style: {
    eyebrow: 'The smell',
    title: 'How do you like it to smell?',
    helper: 'Pick whatever sounds best. You don’t need to know fragrances.',
    options: {
      fresh:  { label: 'Fresh and clean',
        hint: 'Just out of the shower, clean laundry. Sea air, cut grass, lavender.' },
      sweet:  { label: 'Sweet',
        hint: 'Rich and enveloping, the kind that makes people lean in. Vanilla, caramel, fruit.' },
      floral: { label: 'Floral',
        hint: 'Flowers: rose, jasmine, orange blossom.' },
      woody:  { label: 'Woody',
        hint: 'Warm, dry wood. Understated, but they stay.' },
      citrus: { label: 'Citrus',
        hint: 'Lemon, orange, bergamot, grapefruit. Bright and sparkling, like freshly squeezed.' }
    }
  },
  sillage: {
    eyebrow: 'Presence',
    title: 'How much do you want it to show?',
    helper: 'Some people like being smelled from across the room. Some don’t.',
    options: {
      light:     { label: 'Light, to freshen up',
        hint: 'Weightless and fresh. Reapply mid-afternoon and it never piles up or turns cloying.' },
      close:     { label: 'Up close, but lasting',
        hint: 'Whoever comes near you catches it, not the whole room. And it’s still there at night.' },
      statement: { label: 'Leave a trail',
        hint: 'The kind that announces you walked in and leaves a trail behind you. Have people ask what you’re wearing.' }
    }
  },
  school: {
    eyebrow: 'Where it’s from',
    title: 'Arabic or designer?',
    helper: 'It’s about where the house is from, not how it smells. Both have fresh, sweet and woody ones.',
    options: {
      arabic:   { label: 'Arabic',
        hint: 'Middle Eastern houses: Lattafa, Armaf, Afnan, Rasasi. They tend to have more body, though there are fresh and light ones too.' },
      designer: { label: 'Designer',
        hint: 'The usual houses: Armani, Givenchy, Calvin Klein, Paco Rabanne. More fresh and floral options to choose from here.',
        agotada: 'Right now we have no designer fragrances for {person}.' },
      none:     { label: 'No preference',
        hint: 'We’ll show you the best of both. This is the option that leaves you the most choice.' }
    }
  },
  risk: {
    eyebrow: 'The choice',
    title: 'Play it safe or take a risk?',
    helper: 'For a gift, go with something everyone likes. If it’s for you, take the risk.',
    options: {
      safe:   { label: 'Play it safe',
        hint: 'The kind everyone likes. Nobody asks what it is, but nobody minds it either.' },
      strong: { label: 'Turn heads',
        hint: 'The kind fewer people wear. People either love it or they don’t, no middle ground.' }
    }
  },
  avoid: {
    eyebrow: 'Not that',
    title: 'Which smell can’t you stand?',
    helper: 'Pick as many as you like, or none. We’ll leave them out.',
    options: {
      'no-dulce':    { label: 'Very sweet',
        hint: 'Vanilla, caramel, sugar: the cloying kind.',
        agotada: 'With “{style}”, which is what you picked, there would be none left.' },
      'no-flores':   { label: 'Flowers',
        hint: 'Rose, jasmine, tuberose: the flower-shop smell.',
        agotada: 'With “{style}”, which is what you picked, there would be none left.' },
      'no-frutal':   { label: 'Fruity',
        hint: 'Red berries, peach, pineapple: sweet fruit.',
        agotada: 'With “{style}”, which is what you picked, there would be none left.' },
      'no-especias': { label: 'Spices',
        hint: 'Pepper, cinnamon, clove, cardamom.',
        agotada: 'With “{style}”, which is what you picked, there would be none left.' },
      'no-talco':    { label: 'Powdery',
        hint: 'The powdery kind: iris, violet, baby powder.',
        agotada: 'With “{style}”, which is what you picked, there would be none left.' },
      'no-oscuro':   { label: 'Oud, leather or smoke',
        hint: 'The dark side: oud, leather, tobacco, smoke. Even a little.',
        agotada: 'With “{style}”, which is what you picked, there would be none left.' }
    }
  }
};

/** Versión corta de cada respuesta, en inglés. Dice LO MISMO que su opción. */
const LABELS_EN = {
  men: 'men', women: 'women', unisex: 'unisex',
  casual: 'everyday', date: 'a date', party: 'a night out',
  heat: 'hot', warm: 'neither hot nor cold', cool: 'cold',
  fresh: 'fresh and clean', sweet: 'sweet', floral: 'floral', woody: 'woody',
  citrus: 'citrus',
  light: 'light', close: 'up close but lasting', statement: 'leaving a trail',
  arabic: 'Arabic', designer: 'designer', none: 'no preference',
  safe: 'playing it safe', strong: 'turning heads',
  'no-dulce': 'nothing too sweet', 'no-flores': 'no flowers', 'no-frutal': 'nothing fruity',
  'no-especias': 'no spices', 'no-talco': 'nothing powdery', 'no-oscuro': 'no oud or leather'
};

const DIMENSION_LABELS_EN = {
  person: 'Who for', occasion: 'Occasion', climate: 'Climate',
  style: 'The smell', sillage: 'Presence', school: 'Where it’s from',
  risk: 'The choice', avoid: 'What you can’t stand'
};

/**
 * Las preguntas ya en el idioma que toca.
 *
 * Se resuelve UNA vez al cargar el módulo y no en cada pintada: el idioma no
 * cambia sin recargar (ver `cambiarIdioma`), así que recalcularlo sería
 * trabajo por nada, y peor, dejaría la puerta abierta a que dos partes de la
 * pantalla se pintaran con idiomas distintos.
 *
 * Si a una opción le falta traducción se queda la española. No es un caso
 * hipotético: quien añada una opción nueva la va a escribir primero en
 * español, y hasta que la traduzca es mejor que salga en español que vacía.
 */
function traducir() {
  if (IDIOMA !== 'en') return QUESTIONS_ES;
  return QUESTIONS_ES.map(q => {
    const en = TEXTOS_EN[q.key];
    if (!en) return q;
    return {
      ...q,
      eyebrow: en.eyebrow ?? q.eyebrow,
      title:   en.title   ?? q.title,
      helper:  en.helper  ?? q.helper,
      options: q.options.map(o => {
        const oe = en.options?.[o.value];
        if (!oe) return o;
        const out = { ...o, label: oe.label ?? o.label };
        if (oe.hint    !== undefined) out.hint    = oe.hint;
        if (oe.agotada !== undefined) out.agotada = oe.agotada;
        return out;
      })
    };
  });
}

export const QUESTIONS = traducir();
/** Las preguntas siempre en español: la Telemetría solo existe en español, aunque quien la abra haya usado el Match en inglés. */
export const PREGUNTAS_ES = QUESTIONS_ES;
export const LABELS = IDIOMA === 'en' ? LABELS_EN : LABELS_ES;
export const DIMENSION_LABELS = IDIOMA === 'en' ? DIMENSION_LABELS_EN : DIMENSION_LABELS_ES;
