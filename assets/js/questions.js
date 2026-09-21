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
 * `multi: true` -> multi-seleccion.
 * `hint`        -> lo que el cliente ve al tocar el signo de interrogacion.
 *                  Dicen que va a recibir, en su idioma, no en el nuestro.
 *                  Las tienen TODAS las opciones: la que no la lleva es la
 *                  que nadie revisa, y ahi es donde se cuela lo que promete
 *                  de mas. Si una cifra aparece en un hint, tiene que salir
 *                  de data/catalog.json y no de la cabeza de nadie.
 */
export const QUESTIONS = [
  {
    key: 'person',
    hard: true,
    eyebrow: 'Para quién',
    title: '¿Para quién es?',
    helper: 'Empezamos por aquí para no enseñarte lo que no va.',
    /*  Esta pregunta no llevaba hints: "ahi no hay nada que aclarar", decia
     *  el comentario. Si lo hay, y es lo que mas condiciona el resto.
     *  Hombre y mujer abren su cajon MAS los unisex (71 y 56 perfumes de
     *  111). "Unisex" es la unica que estrecha de verdad: deja 16, y los 16
     *  son de perfumeria arabe, que es justo por lo que la opcion "de
     *  diseñador" se apaga despues. Quien lo marca sin saberlo se queda con
     *  un septimo del catalogo creyendo que amplia. */
    options: [
      { value: 'men',    label: 'Hombre',
        hint: 'Los de hombre y también los unisex, que sirven igual. Son 71 de los 111 que tenemos.' },
      { value: 'women',  label: 'Mujer',
        hint: 'Los de mujer y también los unisex, que sirven igual. Son 56 de los 111 que tenemos.' },
      { value: 'unisex', label: 'Unisex',
        hint: 'Solo los que no son ni de hombre ni de mujer: 16 perfumes, y los 16 son árabes. Es la opción que menos abanico deja. Si lo que quieres es ver más, marca hombre o mujer, que ahí los unisex también entran.' }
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
      /*  El hint decia "Oud, cuero, tabaco, cafe". Esos cuatro acordes son
       *  dominantes en NUEVE perfumes de 122, y medido sobre los 1.296
       *  perfiles que piden noche solo el 8% recibia alguno. El daño no era
       *  solo prometer de mas: quien no quiere cuero leia eso y no marcaba
       *  "noche" aunque fuera su respuesta. El hint no describia mal la
       *  salida, corrompia la entrada.
       *
       *  Lo que la opcion mueve de verdad, comparada con "dia a dia": la
       *  presencia (proyecta fuerte 29% -> 39%, con cuerpo 59% -> 71%), no
       *  las notas. Y lo que llega son maderas, dulces y ambarados, que de
       *  esos si hay: 28, 36 y 6. Este hint se cumple el 67% de las veces;
       *  el que prometia oud y cuero, el 8%.
       *
       *  Las cifras son de despues de subir la estela a peso 2. Si se
       *  vuelve a tocar un peso, hay que remedirlas. */
      { value: 'party',  label: 'Para salir de noche',
        hint: 'Tu versión de noche: con más cuerpo y que se note más. Maderas, ámbar y dulces densos.' }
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
        hint: 'De los que le gustan a todo el mundo. Una apuesta segura, y la mitad del catálogo está aquí.' },
      { value: 'strong',  label: 'Que llame la atención',
        hint: 'La otra mitad: los que menos gente lleva. O encantan o no, no hay término medio.' }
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
  safe: 'a lo seguro', strong: 'que llame la atención',
  light: 'ligero y fresco', lasting: 'con presencia'
};

/**
 * Cada respuesta dicha como sustantivo contable, para poder ponerle un
 * numero delante: "Tenemos 2 florales".
 *
 * Hace falta aparte de LABELS porque LABELS es la respuesta tal cual se
 * marco ("floral", "calor", "hombre") y eso detras de una cifra suena a
 * telegrama: "Tenemos 2 floral", "Tenemos 21 calor". Es el mismo dato
 * dicho para otro hueco de la frase.
 */
export const PLURALES = {
  men: 'de hombre', women: 'de mujer', unisex: 'unisex',
  casual: 'para el día a día', date: 'para una cita', party: 'para salir de noche',
  heat: 'para el calor', warm: 'para tiempo templado', cool: 'para el frío',
  fresh: 'frescos y limpios', sweet: 'dulces', floral: 'florales', woody: 'amaderados',
  close: 'que se quedan cerca', statement: 'que se notan mucho',
  arabic: 'árabes', designer: 'de diseñador',
  safe: 'de apuesta segura', strong: 'que llaman la atención',
  light: 'ligeros', lasting: 'con presencia'
};

/** Nombre de cada pregunta para el desglose del resultado. */
export const DIMENSION_LABELS = {
  person: 'Para quién', occasion: 'Momento', climate: 'Clima',
  style: 'El olor', sillage: 'Cuánto se nota', school: 'De dónde viene',
  risk: 'La elección', concentration: 'Presencia'
};
