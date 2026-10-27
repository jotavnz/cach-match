/**
 * Caché Match — en español o en inglés.
 *
 * De dónde sale el idioma, por orden:
 *
 *   1. `?lang=en` en la URL. Manda siempre. Es lo que pone Shopify en el
 *      `src` del iframe de la página inglesa, y lo que deja probar las dos
 *      versiones sin tocar nada.
 *   2. Lo que el visitante eligió antes con el selector, guardado en
 *      localStorage. Sólo cuenta si la URL no dice nada.
 *   3. Dentro de la tienda, el idioma que pone la sección de Shopify.
 *   4. El idioma del navegador. Sólo sirve para decidir la PRIMERA visita de
 *      quien entra directo al Match suelto.
 *   5. Español.
 *
 * La URL va por delante del gusto guardado a propósito: si la página que nos
 * embebe es la inglesa, se ve en inglés aunque el visitante hubiera elegido
 * español en otra pestaña. Manda el sitio, no la memoria.
 *
 * ---
 *
 * El diccionario NO traduce el catálogo. Las notas y los acordes viven en
 * español dentro de data/catalog.json y se traducen al pintar, en
 * vocabulario.js. Aquí sólo está lo que escribimos nosotros.
 *
 * Una clave que falte en `en` cae al español. Es a propósito: si alguien
 * añade una pantalla y se olvida de traducirla, sale en español y se nota,
 * que es mejor que salir vacía.
 */

import { SHOPIFY } from './recursos.js';

const GUARDADO = 'cm_idioma';

/** Los que existen. Cualquier otra cosa cae a español. */
const IDIOMAS = ['es', 'en'];

function resolver() {
  let pedido = null;
  try {
    pedido = new URLSearchParams(location.search).get('lang');
  } catch { /* URL rara: se sigue por los otros caminos */ }
  if (pedido) {
    const l = String(pedido).slice(0, 2).toLowerCase();
    if (IDIOMAS.includes(l)) return l;
  }

  try {
    const g = localStorage.getItem(GUARDADO);
    if (g && IDIOMAS.includes(g)) return g;
  } catch { /* modo privado */ }

  /*  Dentro de la tienda manda el idioma de la pagina que nos contiene (lo
   *  pone la seccion de Shopify), no el del navegador: es lo que hacia el
   *  `?lang=` del iframe. */
  if (SHOPIFY && IDIOMAS.includes(SHOPIFY.idioma)) return SHOPIFY.idioma;

  try {
    const nav = (navigator.language || '').slice(0, 2).toLowerCase();
    if (IDIOMAS.includes(nav)) return nav;
  } catch { /* nada */ }

  return 'es';
}

export const IDIOMA = resolver();

/** Cambia el idioma y recarga: media pantalla ya está pintada en la otra lengua. */
export function cambiarIdioma(l) {
  if (!IDIOMAS.includes(l) || l === IDIOMA) return;
  try { localStorage.setItem(GUARDADO, l); } catch { /* modo privado */ }
  const u = new URL(location.href);
  u.searchParams.set('lang', l);
  location.href = u.toString();
}

/* ===========================================================================
   EL DICCIONARIO
   =========================================================================== */

const ES = {
  /* --- cabecera y navegación --- */
  volver:            'Volver',
  progreso:          'Progreso del test',
  saltar:            'Saltar',
  cerrar:            'Cerrar',
  idiomaOtro:        'English',
  idiomaCambiar:     'Ver en inglés',

  /* --- portada --- */
  tituloPagina:      'Caché Match · Encuentra tu perfume en {n} preguntas',
  metaDescripcion:   'Ocho preguntas y te decimos qué perfume es el tuyo. Sin catálogos infinitos: cruzamos momento, clima, presencia y familia contra el inventario real de Caché Perfume.',

  /* --- el nombre --- */
  nombreEyebrow:     'Antes de empezar',
  nombreTitulo:      '¿Cómo te llamas?',
  nombreAyuda:       'Para guardar tu resultado y que no se mezcle con el de otra persona.',
  nombrePlaceholder: 'Tu nombre',

  /* --- preguntas --- */
  verMiMatch:        'Ver mi match',
  continuar:         'Continuar',
  queSignifica:      'Qué significa {que}',

  /* --- resultado: cabecera --- */
  tuMatch:           'Tu match',
  cuentaInstagram:   'cacheperfumes en Instagram',
  loQueBuscabamos:   'Esto es lo que buscábamos.',
  consiguelo:        'Consíguelo en Caché',
  /* en un tótem de la tienda, en vez de abrir la ficha */
  pideloAdentro:     'Pídelo adentro',
  /* el boton del tótem: abre el plano de la tienda (mapa.js) */
  consigueloTienda:  'Consíguelo en la tienda',
  preguntaloTienda:  'Pregunta por él en la tienda',
  vitrina:           'Vitrina {v}',
  /* el plano de la tienda (mapa.js), al tocar la vitrina en el tótem */
  mapaVer:           'Ver en el plano dónde está',
  mapaEyebrow:       'Dónde está',
  mapaEyebrowDe:     'Dónde está tu {p}',
  mapaEstasAqui:     'Estás aquí',
  mapaEntrada:       'Entrada',
  mapaCaja:          'Caja',
  mapaListo:         'Listo',
  mapaAlt:           'Plano de la tienda con la {v} marcada',
  mapaDir1:          'A tu izquierda, cerca de la entrada.',
  mapaDir2:          'A tu izquierda, hacia el fondo.',
  mapaDir3:          'Al fondo, del lado izquierdo.',
  mapaDir4:          'Al fondo, del lado derecho.',
  mapaDir5:          'A tu derecha, hacia el fondo.',
  mapaDir6:          'A tu derecha, cerca de la entrada.',
  mapaAsesor:        'Tómalo de la vitrina o habla con uno de nuestros asesores: te lo enseñan y te recomiendan más perfumes que van contigo.',
  mapaAsesorAgotado: 'Ahora mismo se nos acabó, pero uno de nuestros asesores te ayuda a conseguirlo y te recomienda otros que van contigo.',
  /* el QR del plano y la pagina del celular (llevar.js, movil.js) */
  mapaLlevar:        'Llévatelo en tu celular',
  mapaLlevarAyuda:   'Escanéalo con la cámara. El mapa dura {min} minutos.',
  llevarLang:        'es',
  llevarVence:       'Vence en {t}',
  llevarCargando:    'Abriendo tu mapa…',
  llevarVencido:     'Este mapa ya venció',
  llevarVencidoAyuda: 'Los mapas del tótem duran {min} minutos. Haz tu Match otra vez en el tótem o pregúntale a uno de nuestros asesores.',
  llevarSinRed:      'No pudimos abrir tu mapa',
  llevarSinRedAyuda: 'Revisa tu conexión e inténtalo otra vez.',
  llevarReintentar:  'Reintentar',
  llevarComprar:     'Consíguelo en cacheperfumes.com',
  llevarVerWeb:      'Verlo en cacheperfumes.com',
  llevarTambien:     'También te queda',
  /* en la lista, corto: con «Agotado por ahora» las pastillas no cabian */
  llevarAgotado:     'Agotado',
  llevarMasOpciones: 'Tus otras opciones',
  preguntaloAdentro: 'Pregunta por él adentro',
  pideloAdentroAyuda: 'Entra a la tienda y pídelo: ya saben cuál es el tuyo.',
  /*  Los agotados compiten igual que los disponibles (decision de negocio,
      oct. 2026); se dice en pantalla y el boton no promete comprarlo. */
  verEnCache:        'Verlo en Caché',
  agotado:           'Agotado por ahora',
  porQueEste:        '¿Por qué este?',
  porQueEsteYNoOtro: 'Por qué este y no otro',
  tambienTeQuedan:   'Estos también te quedan',
  otrasNota:         'Cada uno huele distinto y es de otra marca. Toca el que quieras para verlo arriba.',
  otrosQueQuedan:    'Otros {n} que también te quedan',
  verOtras:          'Ver las otras propuestas',
  loQueMasSeNota:    'Lo que más se nota de {que}',
  acordes:           'Acordes',
  acordesTip:        'A qué huele en conjunto, no sus ingredientes sueltos. Van del que más se nota al que menos.',

  /* --- resultado: sin candidatos --- */
  sinNadaTitulo:     'No encontramos nada con ese perfil.',
  sinNadaTexto:      'El filtro de género dejó muy pocos candidatos. Cambia esa respuesta y volvemos a calcular.',

  /* --- lo que no cumple --- */
  esUnisex:          'Pediste <b>{persona}</b> y este es <b>unisex</b>, así que también te puede servir.',
  pediste:           'Pediste {lista}. {cola}',
  colaUna:           'Este no lo cumple, pero acierta en todo lo demás.',
  colaDos:           'Este no cumple ninguna de las dos, pero acierta en el resto.',
  colaVarias:        'Este no cumple esas, pero es lo más cercano que tenemos.',
  noTenemosNada:     'Ahora mismo no tenemos nada <b>{que}</b> para <b>{persona}</b>.',
  noVanJuntos:       'En lo que tenemos, <b>{a}</b> y <b>{b}</b> {casi} juntos.',
  casiNoVan:         'no van',
  casiNuncaVan:      'casi nunca van',

  /* --- el aviso de escuela --- */
  /*  Tres formas, una por cardinalidad. En español las tres dicen lo mismo
   *  —es la plantilla de siempre con su cifra— y estan separadas por el
   *  ingles, donde "one Arabic that meet" no es una frase: el numero arrastra
   *  el plural del sustantivo y del verbo. */
  escuelaUno:        'Nuestra selección {pedido} es más reducida, así que completamos con uno {otros} que cumple todo lo demás que nos pediste. <b>Sigue encajando con tu perfil</b>, pero es del otro tipo de casa.',
  escuelaVarios:     'Nuestra selección {pedido} es más reducida, así que completamos con {cuantos} {otros} que cumplen todo lo demás que nos pediste. <b>Siguen encajando con tu perfil</b>, pero son del otro tipo de casa.',
  escuelaTodos:      'Nuestra selección {pedido} es más reducida, así que los que te enseñamos son todos {otros} y cumplen todo lo demás que nos pediste. <b>Siguen encajando con tu perfil</b>, pero son del otro tipo de casa.',
  /*  Cada escuela en dos formas porque la frase las usa en dos sitios que no
   *  concuerdan igual: una modifica a «selección» —femenino singular, siempre
   *  «árabe»— y la otra va detrás de un número y sigue a ese número. Con una
   *  sola forma salía «Nuestra selección árabes» y «completamos con uno
   *  árabes». «De diseñador» es invariable y por eso repite. */
  escDisenadorSing:  'de diseñador',
  escDisenadorPlur:  'de diseñador',
  escArabeSing:      'árabe',
  escArabePlur:      'árabes',

  /* --- lo que no tenemos --- */
  gapTitulo:         'Lo que pide tu perfil y no tenemos',
  gapPie:            'Estos tres también irían contigo, pero ahora mismo no los tenemos aquí. Ábrelos si quieres leer más sobre cada uno, y si alguno te interesa, dínoslo y vemos cómo conseguírtelo.',

  /* --- lo que nos dijiste --- */
  crumbsTitulo:      'Lo que nos dijiste',
  crumbsPie:         'toca para cambiar',

  /* --- el desglose --- */
  bdIntro:           'Esto es lo que pesó cada cosa que nos dijiste.',
  bdNota:            'Si eso que no cumple te importa, cambia esa respuesta abajo, en «lo que nos dijiste», y buscamos otra vez.',
  bdNeutras:         'No marcaste preferencia en {lista}. Ahí miramos de todo.',

  /* --- el voto --- */
  votoLimpio:        '¿Qué te parece este match?',
  deAfinidad:        'de afinidad',
  votoGuardando:     'Guardando tu voto…',
  votoGuardado:      'Votación guardada',
  votoFallo:         'No se pudo guardar tu voto',
  votoModificar:     'Modificar',
  votoReintentar:    'Reintentar',
  votoValora:        'Valora este match',

  /* --- el comentario --- */
  comentarioPlaceholder: 'Añade un comentario…',
  comentarioTuyo:    'Tu comentario',
  comentarioPublicar: 'Publicar comentario',
  comentarioDeja:    'Deja tu feedback',
  comentarioGracias: 'Gracias, lo leemos todo.',
  comentarioFallo:   'No se pudo enviar. Inténtalo de nuevo.',

  /* --- compartir --- */
  compartir:         'Compartir',
  compartirMiMatch:  'Compartir mi match',
  hacerOtroMatch:    'Hacer otro match',
  empezarDeNuevo:    'Empezar de nuevo',
  compartirListo:    'Tu match, listo para compartir',
  compartirAlt:      'Tu match',
  compartirConImagen: 'Compartir con la imagen',
  enviarConImagen:   'Enviar con la imagen',
  compartirJunto:    'Se envía la imagen junto al mensaje',
  compartirAdjunta:  'Guarda la imagen y adjúntala donde quieras',
  compartirAparte:   'Se abre aparte para poder enviar la imagen',
  compartirSinArchivos: 'Tu navegador no deja compartir archivos. Guarda la imagen y adjúntala en WhatsApp.',
  guardarImagen:     'Guardar imagen',
  enlaceCopiado:     'Enlace copiado',
  noSePudoCopiar:    'No se pudo copiar el enlace',
  imagenGuardada:    'Imagen guardada',
  creando:           'Creando…',
  noSePudoCrear:     'No se pudo crear',
  copiarEnlace:      'Copiar enlace',
  historiaDijiste:   'Lo que nos dijiste',

  /* --- el mensaje que se comparte --- */
  mensajeSinNombre:  'Descubre cuál es tu match en {url}',
  mensajeConFicha:   ', lo puedes conseguir en Caché {ficha}',
  mensaje:           'Conseguí mi match ideal, es el {nombre}{ficha}. Descubre cuál es el tuyo en {url}',

  /* --- las burbujas de la tarjeta --- */
  bRinde:            'Rinde muchísimo.',
  bDura:             'Dura muchísimo.',
  bLigero:           'Ligero, no cansa.',
  bNoche:            'Ideal para la noche.',
  bCita:             'Ideal para una cita.',
  bDiario:           'Ideal para el día a día.',
  bEstela:           'Deja estela.',
  bCerca:            'Se queda cerca.',
  bCarisimo:         'Huele carísimo.',
  bCalor:            'Aguanta el calor.',
  bArabe:            'Perfumería árabe.',
  bHuele:            'Huele {a}.',

  /* --- números escritos --- */
  n2: 'dos', n3: 'tres', n4: 'cuatro', n5: 'cinco', n6: 'seis',
  n7: 'siete', n8: 'ocho', n9: 'nueve', n10: 'diez', n11: 'once', n12: 'doce'
};

const EN = {
  /* --- cabecera y navegación --- */
  volver:            'Back',
  progreso:          'Quiz progress',
  saltar:            'Skip',
  cerrar:            'Close',
  idiomaOtro:        'Español',
  idiomaCambiar:     'View in Spanish',

  /* --- portada --- */
  tituloPagina:      'Caché Match · Find your fragrance in {n} questions',
  metaDescripcion:   'Eight questions and we tell you which fragrance is yours. No endless catalogues: we match occasion, climate, presence and family against what Caché Perfume actually has in stock.',

  /* --- el nombre --- */
  nombreEyebrow:     'Before we start',
  nombreTitulo:      'What’s your name?',
  nombreAyuda:       'So we can save your result and not mix it up with someone else’s.',
  nombrePlaceholder: 'Your name',

  /* --- preguntas --- */
  verMiMatch:        'See my match',
  continuar:         'Continue',
  queSignifica:      'What {que} means',

  /* --- resultado: cabecera --- */
  tuMatch:           'Your match',
  cuentaInstagram:   'cacheperfumes on Instagram',
  loQueBuscabamos:   'This is what we were looking for.',
  consiguelo:        'Get it at Caché',
  pideloAdentro:     'Ask for it inside',
  consigueloTienda:  'Get it in store',
  preguntaloTienda:  'Ask about it in store',
  vitrina:           'Display {v}',
  mapaVer:           'See where it is on the map',
  mapaEyebrow:       'Where it is',
  mapaEyebrowDe:     'Where your {p} is',
  mapaEstasAqui:     'You are here',
  mapaEntrada:       'Entrance',
  mapaCaja:          'Checkout',
  mapaListo:         'Got it',
  mapaAlt:           'Store map with {v} highlighted',
  mapaDir1:          'On your left, near the entrance.',
  mapaDir2:          'On your left, towards the back.',
  mapaDir3:          'At the back, on the left.',
  mapaDir4:          'At the back, on the right.',
  mapaDir5:          'On your right, towards the back.',
  mapaDir6:          'On your right, near the entrance.',
  mapaAsesor:        'Pick it up from the display or talk to one of our advisors: they’ll show it to you and recommend more fragrances that suit you.',
  mapaAsesorAgotado: 'It’s out of stock right now, but one of our advisors can help you get it and recommend others that suit you.',
  mapaLlevar:        'Take it on your phone',
  mapaLlevarAyuda:   'Scan it with your camera. The map lasts {min} minutes.',
  llevarLang:        'en',
  llevarVence:       'Expires in {t}',
  llevarCargando:    'Opening your map…',
  llevarVencido:     'This map has expired',
  llevarVencidoAyuda: 'Kiosk maps last {min} minutes. Take the Match again at the kiosk or ask one of our advisors.',
  llevarSinRed:      'We couldn’t open your map',
  llevarSinRedAyuda: 'Check your connection and try again.',
  llevarReintentar:  'Try again',
  llevarComprar:     'Get it at cacheperfumes.com',
  llevarVerWeb:      'See it at cacheperfumes.com',
  llevarTambien:     'Also suits you',
  llevarAgotado:     'Sold out',
  llevarMasOpciones: 'Your other options',
  preguntaloAdentro: 'Ask about it inside',
  pideloAdentroAyuda: 'Come inside and ask for it: they already know which one is yours.',
  verEnCache:        'See it at Caché',
  agotado:           'Out of stock for now',
  porQueEste:        'Why this one?',
  porQueEsteYNoOtro: 'Why this one and not another',
  tambienTeQuedan:   'These also suit you',
  otrasNota:         'Each one smells different and is from another brand. Tap any of them to see it above.',
  otrosQueQuedan:    '{n} more that also suit you',
  verOtras:          'See the other picks',
  loQueMasSeNota:    'What stands out most in {que}',
  acordes:           'Accords',
  acordesTip:        'What it smells like as a whole, not its separate ingredients. Listed from most noticeable to least.',

  /* --- resultado: sin candidatos --- */
  sinNadaTitulo:     'We couldn’t find anything for that profile.',
  sinNadaTexto:      'The gender filter left too few candidates. Change that answer and we’ll work it out again.',

  /* --- lo que no cumple --- */
  esUnisex:          'You asked for <b>{persona}</b> and this one is <b>unisex</b>, so it can work for you too.',
  pediste:           'You asked for {lista}. {cola}',
  colaUna:           'This one misses that, but gets everything else right.',
  colaDos:           'This one misses both, but gets the rest right.',
  colaVarias:        'This one misses those, but it’s the closest we have.',
  noTenemosNada:     'Right now we have nothing <b>{que}</b> for <b>{persona}</b>.',
  noVanJuntos:       'In what we carry, <b>{a}</b> and <b>{b}</b> {casi} together.',
  casiNoVan:         'never go',
  casiNuncaVan:      'almost never go',

  /* --- el aviso de escuela --- */
  escuelaUno:        'Our {pedido} selection is smaller, so we have added one {otros} fragrance that meets everything else you asked for. <b>It still fits your profile</b>, it just comes from the other kind of house.',
  escuelaVarios:     'Our {pedido} selection is smaller, so we have added {cuantos} {otros} fragrances that meet everything else you asked for. <b>They still fit your profile</b>, they just come from the other kind of house.',
  escuelaTodos:      'These are all {otros} fragrances: our {pedido} selection is smaller, and they meet everything else you asked for. <b>They still fit your profile</b>, they just come from the other kind of house.',
  /*  En inglés las cuatro formas coinciden: el plural lo lleva «fragrances»
   *  dentro de la plantilla, no el adjetivo. Se declaran igual para que la
   *  frase se arme en los dos idiomas sin preguntar en cuál está. */
  escDisenadorSing:  'designer',
  escDisenadorPlur:  'designer',
  escArabeSing:      'Arabic',
  escArabePlur:      'Arabic',

  /* --- lo que no tenemos --- */
  gapTitulo:         'What your profile asks for and we don’t carry',
  gapPie:            'These three would suit you too, but we don’t have them here right now. Open them if you want to read more about each one, and if any catches your eye, tell us and we’ll see how to get it for you.',

  /* --- lo que nos dijiste --- */
  crumbsTitulo:      'What you told us',
  crumbsPie:         'tap to change',

  /* --- el desglose --- */
  bdIntro:           'This is how much each thing you told us weighed.',
  bdNota:            'If what it misses matters to you, change that answer below, under “what you told us”, and we’ll look again.',
  bdNeutras:         'You didn’t set a preference for {lista}. We looked at everything there.',

  /* --- el voto --- */
  votoLimpio:        'What do you think of this match?',
  deAfinidad:        'match',
  votoGuardando:     'Saving your rating…',
  votoGuardado:      'Rating saved',
  votoFallo:         'We couldn’t save your rating',
  votoModificar:     'Change',
  votoReintentar:    'Retry',
  votoValora:        'Rate this match',

  /* --- el comentario --- */
  comentarioPlaceholder: 'Add a comment…',
  comentarioTuyo:    'Your comment',
  comentarioPublicar: 'Post comment',
  comentarioDeja:    'Leave your feedback',
  comentarioGracias: 'Thanks, we read every one.',
  comentarioFallo:   'Couldn’t send. Try again.',

  /* --- compartir --- */
  compartir:         'Share',
  compartirMiMatch:  'Share my match',
  hacerOtroMatch:    'Take it again',
  empezarDeNuevo:    'Start over',
  compartirListo:    'Your match, ready to share',
  compartirAlt:      'Your match',
  compartirConImagen: 'Share with the image',
  enviarConImagen:   'Send with the image',
  compartirJunto:    'The image goes with the message',
  compartirAdjunta:  'Save the image and attach it wherever you like',
  compartirAparte:   'Opens in a new tab so the image can be sent',
  compartirSinArchivos: 'Your browser won’t share files. Save the image and attach it in WhatsApp.',
  guardarImagen:     'Save image',
  enlaceCopiado:     'Link copied',
  noSePudoCopiar:    'Couldn\u2019t copy the link',
  imagenGuardada:    'Image saved',
  creando:           'Creating\u2026',
  noSePudoCrear:     'Couldn\u2019t create it',
  copiarEnlace:      'Copy link',
  historiaDijiste:   'What you told us',

  /* --- el mensaje que se comparte --- */
  mensajeSinNombre:  'Find out which fragrance is yours at {url}',
  mensajeConFicha:   ', you can get it at Caché {ficha}',
  mensaje:           'I found my perfect match, it’s {nombre}{ficha}. Find out which one is yours at {url}',

  /* --- las burbujas de la tarjeta --- */
  bRinde:            'A little goes a long way.',
  bDura:             'Lasts forever.',
  bLigero:           'Light, never tiring.',
  bNoche:            'Perfect for the night.',
  bCita:             'Perfect for a date.',
  bDiario:           'Perfect for every day.',
  bEstela:           'Leaves a trail.',
  bCerca:            'Stays close.',
  bCarisimo:         'Smells expensive.',
  bCalor:            'Holds up in the heat.',
  bArabe:            'Arabian perfumery.',
  bHuele:            'Smells {a}.',

  /* --- números escritos --- */
  n2: 'Two', n3: 'Three', n4: 'Four', n5: 'Five', n6: 'Six',
  n7: 'Seven', n8: 'Eight', n9: 'Nine', n10: 'Ten', n11: 'Eleven', n12: 'Twelve'
};

const TABLA = { es: ES, en: EN };

/**
 * Un texto, con sus huecos rellenos.
 *
 * `{clave}` se sustituye por `vars.clave`. Si la clave no existe en el idioma
 * activo cae al español, y si tampoco está ahí devuelve la propia clave: en
 * pantalla se ve el nombre de la variable, que es feo y se arregla enseguida.
 */
export function t(clave, vars) {
  const s = TABLA[IDIOMA]?.[clave] ?? ES[clave] ?? clave;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/**
 * Une una lista como la une cada lengua: "a, b y c" / "a, b and c".
 *
 * El inglés lleva coma de Oxford. No es purismo: los elementos que se unen
 * aquí son respuestas del test y dos de ellas llevan "and" dentro ("fresh
 * and clean", "light and fresh"), así que sin la coma el final se lee como
 * una sola cosa.
 */
export function unir(partes) {
  if (partes.length <= 1) return partes[0] || '';
  const y = IDIOMA === 'en' ? 'and' : 'y';
  if (partes.length === 2) return `${partes[0]} ${y} ${partes[1]}`;
  const ult = partes[partes.length - 1];
  const coma = IDIOMA === 'en' ? ',' : '';
  return partes.slice(0, -1).join(', ') + `${coma} ${y} ` + ult;
}

/** El número escrito, para la portada. `cap` lo devuelve con mayúscula inicial. */
export function numero(n, cap = false) {
  const s = t('n' + n);
  if (s === 'n' + n) return String(n);
  return cap ? s.charAt(0).toUpperCase() + s.slice(1) : s.toLowerCase();
}
