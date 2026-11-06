/**
 * Caché Match — motor de recomendacion.
 *
 * Portado del prototipo original (reference/deck-v3.html, lineas 89-420) y
 * extendido de 5 a 10 preguntas.
 *
 * Como funciona:
 *   1. `person` filtra duro por genero. Nada mas descarta.
 *   2. Cada respuesta suma o resta puntos buscando terminos en el texto
 *      completo del producto (marca + modelo + tags + notas + acordes).
 *   3. Se aplican bonos y penalizaciones a combinaciones concretas de
 *      respuestas, incluidas las que se contradicen entre si.
 *   4. El score crudo se normaliza a un 61-98 legible y se elige un top con
 *      diversidad forzada de marca y familia olfativa.
 */

import { etiquetaDeNota } from './notas.js';
import { palabra } from './vocabulario.js';
import { IDIOMA, t } from './idioma.js';

let PRODUCTS = [];

export function loadCatalog(products) {
  PRODUCTS = products;
}

export function catalogSize() {
  return PRODUCTS.length;
}

/* ---------------------------------------------------------------- texto ---- */

const textCache = new WeakMap();

/** Todo lo buscable de un producto, en minusculas y cacheado. */
function fullText(p) {
  let t = textCache.get(p);
  if (t === undefined) {
    t = [p.brand, p.model, p.sku, productGender(p), p.conc,
         ...(p.tags || []), ...(p.notes || []), ...(p.accords || [])]
      .join(' ').toLowerCase();
    textCache.set(p, t);
  }
  return t;
}

function hasAny(p, terms) {
  const hay = fullText(p);
  return terms.some(t => hay.includes(t));
}

/** Cuenta cuantos terminos de la lista aparecen. Mas coincidencias, mas peso. */
/**
 * Techo deliberado. Sin el, una lista de 10 terminos con 8 coincidencias
 * aportaba 8 x 7.2 = 57 puntos sobre una base de 28, y las señales con
 * pocos terminos (presupuesto, concentracion) quedaban sepultadas.
 */
const HIT_CAP = 3;

function hits(p, terms) {
  const hay = fullText(p);
  let n = 0;
  for (const t of terms) {
    if (hay.includes(t) && ++n === HIT_CAP) break;
  }
  return n;
}

const addFor = (p, terms, pts) => hits(p, terms) * pts;
const subFor = (p, terms, pts) => hits(p, terms) * pts;

/* --------------------------------------------------------------- genero ---- */

/**
 * El genero ya viene resuelto por scripts/build-catalog.py cruzando nombre,
 * tags y campo. Antes se inferia aqui del nombre del modelo, y eso hacia
 * que 11 productos con "Unisex" en el titulo pero tags de un genero
 * concreto salieran al genero equivocado.
 */
export function productGender(p) {
  return p.gender || 'unisex';
}

/**
 * El genero vuelve a ser filtro estricto.
 *
 * Se probo como compatibilidad (un unisex valia para hombre y mujer, plan
 * 2.4). Medido, no aportaba: los 23 unisex que nunca aparecian siguieron
 * sin aparecer y la cobertura bajaba del 58% al 54%. Y en pruebas con
 * personas reales salio peor todavia, porque los unisex de este catalogo
 * incluyen perfumes claramente de un genero.
 */
function eligibleGenders(a) {
  if (!a.person) return null;
  /*  Un unisex sirve a cualquiera por definicion, asi que entra tambien en
   *  las busquedas de hombre y de mujer. Excluirlo solo tiraba catalogo: al
   *  pedir "mujer" competian 40 perfumes de 111, y con tan pocos candidatos
   *  dos personas con respuestas distintas acababan en el mismo perfume.
   *  Pedir "unisex" sigue devolviendo solo unisex: ahi es una eleccion. */
  return a.person === 'unisex' ? ['unisex'] : [a.person, 'unisex'];
}

/*  Cuantos candidatos hacen falta para que filtrar por escuela no deje la
 *  eleccion en nada. Por debajo de esto se ignora el filtro y la escuela
 *  vuelve a puntuar como una dimension mas. */
const MINIMO_ESCUELA = 12;

/**
 * La escuela se trata como el genero: filtro, no puntuacion.
 *
 * Es una eleccion categorica que se verifica de un vistazo —o es arabe o es
 * de diseñador— igual que pedir un perfume de hombre. Como dimension blanda,
 * el 10% de las veces el ganador era de la otra escuela: alguien pedia "de
 * diseñador" y recibia un arabe, y eso se ve. Medido: el cumplimiento sube
 * del 34% al 38% y el fallo de escuela baja a cero.
 *
 * Si el filtro dejara menos de MINIMO_ESCUELA candidatos no se aplica: mas
 * vale fallar la escuela que no tener entre que elegir.
 */
function schoolEligible(p, a) {
  if (!a.school || a.school === 'none') return true;
  return p.school === a.school;
}

/*  Cuantos hay de la escuela pedida, ya cribados por genero y existencia.
 *
 *  El resultado se cachea por (escuela, persona) y por catalogo cargado: sin
 *  esto se recorria el catalogo entero UNA VEZ POR PRODUCTO al puntuar, o
 *  sea n^2. Con 111 no se nota; con el catalogo grande son 57 millones de
 *  comprobaciones por cada match. */
let escuelaCache = new Map();
let escuelaCacheDe = null;

function hayEscuelaSuficiente(a) {
  if (!a.school || a.school === 'none') return false;
  if (escuelaCacheDe !== PRODUCTS) { escuelaCache = new Map(); escuelaCacheDe = PRODUCTS; }
  const clave = a.school + '|' + (a.person || '');
  if (escuelaCache.has(clave)) return escuelaCache.get(clave);

  let n = 0;
  for (const p of PRODUCTS) {
    if (p.school === a.school && baseEligible(p, a)) n++;
    if (n >= MINIMO_ESCUELA) break;
  }
  const hay = n >= MINIMO_ESCUELA;
  escuelaCache.set(clave, hay);
  return hay;
}

function baseEligible(p, a) {
  if (Number(p.stock || 0) <= 0) return false;      // sin existencia, fuera
  /*  Solo compite lo que se puede comprar hoy (nov. 2026; antes los agotados
   *  competian igual y el 60% de los #1 salia agotado). `available` lo pone
   *  al dia tienda.js en cada visita, asi que un perfume que se agota deja
   *  de salir y vuelve solo cuando le entra stock. Fuera de la tienda vale
   *  lo que traia el catalogo al armarse. Las referencias de Fragrantica
   *  (`externo`) no traen `available` y no se ven afectadas. */
  if (p.available === false) return false;
  if (p.kind && p.kind !== 'perfume') return false;  // ni sets ni body sprays
  // Ficha demasiado pobre para juzgarla: con un solo acorde el reparto de
  // credito le da la especificidad maxima sin haberla ganado.
  if ((p.accords || []).length < 2) return false;
  const ok = eligibleGenders(a);
  return !ok || ok.includes(productGender(p));
}

function personEligible(p, a) {
  if (!baseEligible(p, a)) return false;
  return !hayEscuelaSuficiente(a) || schoolEligible(p, a);
}

/* ------------------------------------------------------------- desempate ---- */

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
  }
  return Math.abs(h >>> 0);
}

function answerKey(a) {
  return Object.keys(a).sort().map(k => k + ':' + a[k]).join('|');
}

/** Variacion determinista: dos perfiles casi iguales no dan lo mismo. */
function microTieBreaker(p, a) {
  return (hashString((p.sku || p.model) + '|' + answerKey(a)) % 1000) / 1000 * 2.4;
}

/* --------------------------------------------------------------- señales ---- */

/**
 * Ya no hay señal de stock ni comercial.
 *
 * Con el inventario de Venezuela, 268 de los 280 productos tienen 1 unidad:
 * stockSignal daba +0.5 a todos, o sea una constante que no ordenaba nada.
 * Y commercialSignal premiaba los tags `high-stock` / `rotation`, que vienen
 * del almacen de Miami y no dicen nada de lo que hay aqui.
 *
 * La variacion entre perfiles parecidos la da microTieBreaker.
 */

function genderSignal(p, a) {
  if (!a.person) return 0;
  return productGender(p) === a.person ? 13 : 0;
}

function occasionSignal(p, a) {
  let s = 0;
  if (a.occasion === 'casual') {
    s += addFor(p, ['daily', 'office', 'fresh', 'clean', 'soft', 'medium', 'safe', 'citrus', 'aquatic', 'musk', 'floral', 'woody'], 4.8);
    s -= subFor(p, ['party', 'night', 'strong', 'intense', 'oud', 'leather', 'smoky', 'tobacco'], 5.6);
  }
  if (a.occasion === 'date') {
    s += addFor(p, ['date', 'night', 'sweet', 'sensual', 'floral', 'amber', 'vanilla', 'woody', 'medium'], 5.2);
    s -= subFor(p, ['sport', 'gym'], 5);
  }
  if (a.occasion === 'party') {
    s += addFor(p, ['party', 'night', 'strong', 'intense', 'sweet', 'gourmand', 'amber', 'oud', 'leather', 'smoky', 'tobacco'], 5.3);
    s -= subFor(p, ['soft', 'sport', 'gym'], 3.7);
  }
  return s;
}

function climateSignal(p, a) {
  let s = 0;
  if (a.climate === 'heat') {
    s += addFor(p, ['heat', 'fresh', 'clean', 'citrus', 'aquatic', 'green', 'soft', 'medium', 'musk', 'floral'], 5.3);
    s -= subFor(p, ['gourmand', 'oud', 'leather', 'smoky', 'coffee', 'tobacco', 'caramel', 'tonka', 'strong', 'intense'], 5.8);
    if (hasAny(p, ['fresh', 'citrus', 'aquatic', 'clean']) && hasAny(p, ['sweet'])) s += 3;
  }
  if (a.climate === 'warm') {
    // Terreno medio: nada que se derrumbe con el calor ni que necesite frio.
    s += addFor(p, ['medium', 'soft', 'floral', 'woody', 'musk', 'clean', 'daily'], 5.0);
    s -= subFor(p, ['beast', 'overpowering'], 4.0);
  }
  if (a.climate === 'cool') {
    s += addFor(p, ['gourmand', 'coffee', 'vanilla', 'caramel', 'amber', 'oud', 'leather', 'tobacco', 'smoky', 'spicy', 'strong'], 5.4);
    s -= subFor(p, ['aquatic', 'sport', 'gym'], 4.5);
  }
  return s;
}

function styleSignal(p, a) {
  let s = 0;
  if (a.style === 'fresh') {
    s += addFor(p, ['fresh', 'clean', 'citrus', 'aquatic', 'green', 'sport', 'musk', 'cítrico', 'fresco', 'acuático', 'verde'], 7.2);
    s -= subFor(p, ['gourmand', 'oud', 'leather', 'coffee', 'smoky', 'tobacco', 'caramel', 'tonka'], 7.4);
  }
  if (a.style === 'citrus') {
    // las notas vienen en español, asi que se buscan por su nombre
    s += addFor(p, ['citrico', 'limón', 'bergamota', 'naranja', 'toronja', 'mandarina', 'lima', 'yuzu', 'neroli'], 7.2);
    s -= subFor(p, ['gourmand', 'oud', 'leather', 'cuero', 'vainilla', 'caramelo', 'tonka'], 7.4);
  }
  if (a.style === 'sweet') {
    s += addFor(p, ['sweet', 'fruity', 'frutal', 'vanilla', 'vainilla', 'creamy', 'cremoso', 'dulce', 'caramel', 'caramelo', 'gourmand', 'coffee', 'café', 'chocolate', 'cacao', 'tonka'], 7.2);
    if (!hasAny(p, ['sweet', 'fruity', 'frutal', 'vanilla', 'vainilla', 'creamy', 'cremoso', 'dulce', 'gourmand'])) s -= 12;
  }
  if (a.style === 'floral') {
    s += addFor(p, ['floral', 'flower', 'rose', 'rosa', 'jasmine', 'jazmín', 'iris', 'atalcado', 'muguete', 'peonía', 'violeta'], 7.0);
    s -= subFor(p, ['oud', 'leather', 'cuero', 'smoky', 'ahumado', 'tobacco', 'tabaco'], 5.0);
  }
  if (a.style === 'woody') {
    s += addFor(p, ['woody', 'amaderado', 'madera', 'sándalo', 'cedro', 'vetiver', 'amber', 'ámbar', 'ambarado', 'oud', 'leather', 'cuero', 'incienso', 'tabaco', 'patchouli', 'pachulí'], 7.2);
    s -= subFor(p, ['candy', 'bubblegum', 'sport', 'gym'], 4.2);
  }
  return s;
}

/**
 * Riesgo. Un eje, no tres banderas.
 *
 * Antes leia keywords: `safe` puntuaba `rotation` y `high-stock`, que son
 * niveles del almacen de Miami y no dicen nada de aqui; y `premium`
 * puntuaba una lista de marcas de la que OCHO DE NUEVE no existen en este
 * inventario (tom ford, versace, dior, chanel, prada, mancera, creed,
 * carolina) -- ademas de premiar como "menos visto" justo a las marcas mas
 * vistas del mundo, que es al reves de lo que dice la opcion.
 *
 * Ahora lo resuelve `p.risk`, que build-catalog.py calcula partiendo el
 * catalogo por la mediana del consenso. El signo se queda en la escala de
 * las demas señales.
 */
function riskSignal(p, a) {
  if (!a.risk || !p.risk) return 0;
  return p.risk === a.risk ? 12 : -9;
}

/* ------------------------------------------------------ señales nuevas ---- */

/** Presencia / estela. Respaldo: soft 351, medium 462, strong 225, intense 157. */
function sillageSignal(p, a) {
  let s = 0;
  if (a.sillage === 'close') {
    s += addFor(p, ['soft', 'medium', 'clean', 'musk', 'almizcle', 'limpio'], 6.4);
    s -= subFor(p, ['intense', 'strong', 'oud', 'beast', 'intenso'], 7.2);
  }
  if (a.sillage === 'statement') {
    s += addFor(p, ['intense', 'intenso', 'strong', 'oud', 'leather', 'cuero', 'smoky', 'ahumado', 'tobacco'], 6.8);
    s -= subFor(p, ['soft', 'body mist', 'splash', 'clean'], 6.2);
  }
  return s;
}

/**
 * Escuela olfativa. La bifurcacion comercial real del catalogo:
 * arabe 260 productos vs diseñador 153, con Lattafa y Armaf como
 * marcas #1 y #2 del inventario disponible.
 */
/**
 * Escuela olfativa. La clasificacion la hace scripts/build-catalog.py y
 * viaja en `p.school`: el motor no debe llevar una lista de 89 marcas que
 * se desactualiza cada vez que entra inventario nuevo.
 *
 * Reparto actual: arabe 186, diseñador 94, ninguna sin clasificar.
 */
/*
 * Pesos elegidos midiendo, no a ojo (scripts/school-sweep.html). Con el
 * +12/-6 inicial, pedir "diseñador" devolvia un arabe como #1 el 37% de las
 * veces: hay 186 arabes contra 94 de diseñador, y los Armaf/Lattafa traen
 * tags mas ricos, asi que ganaban en todo lo demas.
 *
 *   +12/-6   -> el #1 respeta la escuela  63%
 *   +26/-20  -> 89%, y el 100% de los tops llevan al menos uno   <- elegido
 *   +32/-24  -> 99%, pero ya es un filtro duro disfrazado
 */
function schoolSignal(p, a) {
  if (!a.school || a.school === 'none' || !p.school) return 0;
  return p.school === a.school ? 26 : -20;
}

/** Concentracion, precalculada en build-catalog.py. Cobertura ~90%. */
/**
 * La pregunta ofrece solo Ligero / Que dure.
 *
 * "Maxima concentracion" era una tercera opcion, pero el inventario tiene
 * 4 extrait entre 146 perfumes: cumplia el 22% de las veces, o sea que
 * prometia algo que casi nunca podia dar. Los extrait y elixir siguen
 * marcados como `max` en el dato y cuentan como "que dure", que es lo que
 * el usuario quiere decir al pedirlo.
 */
function concentrationSignal(p, a) {
  if (!a.concentration || a.concentration === 'any') return 0;
  const c = p.conc || 'unknown';
  if (c === 'unknown') return 0;            // sin dato no penaliza
  if (c === 'mist') return a.concentration === 'light' ? 2 : -12;
  if (a.concentration === 'lasting') return (c === 'lasting' || c === 'max') ? 13 : -5;
  if (a.concentration === 'light') return c === 'light' ? 13 : (c === 'max' ? -18 : -5);
  return 0;
}

/* ----------------------------------------------------------------- score ---- */

/**
 * Neutraliza respuestas que se contradicen. Sin esto, alguien que pide
 * "solo para mi" + "maxima concentracion" + "alto impacto" sumaria los tres
 * bonos como si fueran independientes y el score saldria inflado.
 */
function contradictionPenalty(a) {
  let s = 0;
  /*  Riesgo y estela ya no se contradicen: desde oct. 2026 el riesgo es el
   *  OLOR (comun o polarizante) y no cuanto se nota, asi que "seguro y que se
   *  note" (un Eros, un Sauvage) es una peticion normal. Las dos reglas que
   *  lo castigaban se quitaron.
   *
   *  Tampoco queda "que se note mucho + ligero": eran dos preguntas y ahora
   *  son una (ver presencia()), asi que ya no se puede pedir. */
  return s;
}

export function scoreProduct(p, a) {
  if (!personEligible(p, a)) return -9999;

  /*  Las señales de estela y concentracion se escribieron para dos
   *  preguntas. Ahora es una sola y se les traduce la respuesta. */
  const pres = PRESENCIA_PEDIDA[a.sillage] || {};

  let score = 28;
  score += genderSignal(p, a);
  score += occasionSignal(p, a);
  score += climateSignal(p, a);
  score += styleSignal(p, a);
  score += sillageSignal(p, pres);
  score += schoolSignal(p, a);
  score += riskSignal(p, a);
  score += concentrationSignal(p, pres);
  score += microTieBreaker(p, a);

  /*  Bonos de combinacion, heredados del prototipo.
   *
   *  Habia seis. Cuatro apuntaban a respuestas que dejaron de existir cuando
   *  se fusionaron las preguntas —'office', 'daily', 'gourmand', el
   *  concentrado 'max'— asi que llevaban tiempo sin dispararse nunca. Se
   *  borraron en vez de repararse: reparados cambian el ganador en el 0% de
   *  los 4.860 perfiles, porque desde que el orden lo decide cuantas
   *  respuestas cumple, esta puntuacion es ya el tercer criterio y estos
   *  +-10 no llegan a mover nada. */
  if (a.climate === 'heat' && a.risk === 'strong') score -= 8;
  if (a.occasion === 'date' && a.style === 'sweet' && hasAny(p, ['sweet', 'dulce', 'vainilla', 'floral', 'frutal', 'gourmand'])) score += 8;
  if (a.occasion === 'party' && a.risk === 'strong' && hasAny(p, ['strong', 'intense', 'night', 'oud', 'leather', 'gourmand'])) score += 10;

  score += contradictionPenalty(a);

  return Math.round(score * 10) / 10;
}

/* ------------------------------------------------------------- encaje ---- */

/**
 * Vocabulario: que etiquetas del catalogo corresponden a cada respuesta.
 *
 * Es la unica definicion de "que significa cada opcion". De aqui salen
 * tanto el orden del ranking como la explicacion de lo que no se cumplio,
 * asi que no pueden desincronizarse.
 */
const VOCAB = {
  /**
   * "Dia a dia" y "trabajo" eran una sola opcion disfrazada de dos: para
   * mucha gente son literalmente el mismo momento, y el dato lo confirmaba
   * -- se pisaban el 55% de las veces, "dia a dia" no llevaba a ningun
   * perfume propio y "trabajo" solo se cumplia la mitad de las veces.
   * Fusionadas: el peor solape de la pregunta baja al 42%, la opcion pasa a
   * cumplirse el 83% de las veces y la pregunta aporta mas al conjunto
   * (quitarla cambiaria el 42% de los resultados, antes el 38%).
   *
   * Las etiquetas `daily` y `office` siguen existiendo en el catalogo: son
   * dos formas de ganarse la misma opcion.
   */
  occasion: {
    casual: ['daily', 'office'],
    date:   ['date'],
    party:  ['party', 'night']
  },
  climate: {
    heat: ['heat'],
    warm: ['warm'],
    cool: ['cool']
  },
  /*  La estela ya no vive aqui: desde que estela y concentracion son una
   *  sola pregunta, cada perfume cae en un escalon y se resuelve como el
   *  genero, con presencia(). */
  /**
   * Cuatro familias olfativas, no cuatro juicios. "Elegante" y "Calido"
   * salieron de aqui porque no describen como huele un perfume sino como lo
   * valoras: "Elegante" leia `elegant` + `woody` y acababa abarcando 76 de
   * los 111 perfumes, solapando un 50% con "Fresco". Y "Dulce" y "Calido"
   * daban el mismo perfume el 62% de las veces, porque los dos son el
   * registro goloso. Ahora lo goloso vive entero dentro de "Dulce".
   *
   * OJO: esta dimension NO se resuelve con estas etiquetas. Ver
   * ACORDES_ESTILO, justo debajo. Se quedan porque `hasAny()` las lee en
   * los bonos de combinacion.
   */
  style: {
    fresh:  ['fresh', 'clean'],
    citrus: ['fresh', 'citrus'],
    sweet:  ['sweet', 'fruity', 'gourmand'],
    floral: ['floral'],
    woody:  ['woody', 'amber']
  },
  /*
   * El riesgo ya no vive aqui. Era `safe:['safe']`, `premium:['premium']`,
   * `strong:['bold']`, tres etiquetas que se pisaban -- 47 perfumes de 122
   * llevaban `safe` y `premium` a la vez -- y por eso las tres opciones
   * devolvian el mismo #1 el 62-64% de las veces. Ahora es un campo unico,
   * `p.risk`, y se resuelve en singleValueCredit como el genero o la
   * escuela: o esta de ese lado del catalogo o no lo esta.
   */
};

/**
 * "A que huele" se resuelve con los ACORDES, no con las etiquetas.
 *
 * Esto salio de una prueba real: con "a madera" el motor devolvia Agua
 * Brava, que es un aromatico fresco. No era un fallo del ranking -- cumplia
 * las ocho respuestas -- sino de la fuente del dato. Las etiquetas de estilo
 * se derivan en frag_merge.estilos() con `set(accords)`, y un `set` tira el
 * orden: Agua Brava lleva `amaderado` el TERCERO, detras de `aromatico` y
 * `fresco`, y salia reclamando madera con la misma fuerza que un perfume
 * cuyo acorde principal es la madera.
 *
 * Los acordes vienen de Fragrantica ORDENADOS POR DOMINANCIA, que es
 * justamente el dato que hacia falta y que el `set` tiraba. Comprobado
 * contra el catalogo: Odyssey Marshmallow abre con `dulce, gourmand`, Amber
 * Oud Ruby con `ambarado`, First Instinct Blue con `frutal, fresco`.
 *
 * Medido sobre los 3.888 perfiles que piden un olor concreto: el ganador NO
 * llevaba el olor pedido en ningun acorde el 19,7% de las veces, y la
 * pantalla lo daba por cumplido igual.
 */
/*  "Cítrico" se separa de "Fresco y limpio" (oct. 2026).
 *
 *  Con el catalogo completo "fresco" lo reclamaban 650 de 1.322 perfumes, la
 *  mitad, y el 39% de las veces quien lo pedia recibia un citrico: limon y
 *  bergamota cuando habia pensado en mar o ropa limpia, o al reves. Citrico
 *  es el acorde dominante mas comun del catalogo (311 en los dos primeros),
 *  asi que hay de sobra para una opcion propia en cada genero y escuela.
 *  Separados, el ganador de "fresco" es citrico el 5% de las veces y el de
 *  "citrico" el 99%. */
export const ACORDES_ESTILO = {
  fresh:  ['fresco', 'acuatico', 'verde', 'aromatico',
           'limpio', 'atalcado', 'salado'],
  citrus: ['citrico'],
  sweet:  ['dulce', 'gourmand', 'frutal', 'cremoso', 'cereza', 'caramelo',
           'vainilla', 'cafe', 'café', 'cacao', 'almendra', 'coco',
           'tropical'],
  floral: ['floral', 'rosa'],
  /*  "A madera" es madera, no todo lo oscuro. La derivacion metia aqui
   *  `cuero`, `tabaco` y `ahumado`, que nunca estuvieron en la definicion
   *  original de la opcion (era `woody` + `amber`), y por ahi ganaba un
   *  cuero cuando lo que se pedia era madera. Cuesta 6 perfumes de 34:
   *  quedan 28 que pueden servir la respuesta, de sobra para 111. Los
   *  cueros y tabacos siguen saliendo por las otras siete preguntas; lo
   *  que ya no hacen es presentarse como madera. */
  woody:  ['amaderado', 'oud', 'ambarado', 'calido']
};

/*  Cuantos acordes cuentan como "a esto huele".
 *
 *  Con 2 el catalogo deja 49 frescos, 57 dulces, 34 amaderados y 21
 *  florales: suficiente para las cuatro opciones. Con 3 entrarian 61
 *  amaderados, pero tambien Agua Brava, que es el caso que abrio esto. Un
 *  acorde en tercera posicion esta ahi, no se huele. */
export const OLOR_DOMINANTE = 2;

/** En que posicion asoma el olor `estilo` dentro de los acordes. -1 si no esta. */
export function rangoDelOlor(p, estilo) {
  const ac = p.accords || [];
  const lista = ACORDES_ESTILO[estilo] || [];
  let mejor = -1;
  for (const a of lista) {
    const i = ac.indexOf(a);
    if (i >= 0 && (mejor < 0 || i < mejor)) mejor = i;
  }
  return mejor;
}

/** Que valores reclama este perfume en una dimension. */
function claims(p, dim) {
  if (dim === 'style') {
    return Object.keys(ACORDES_ESTILO)
      .filter(v => { const r = rangoDelOlor(p, v); return r >= 0 && r < OLOR_DOMINANTE; });
  }
  const vocab = VOCAB[dim];
  if (!vocab) return [];
  const tags = p.tags || [];
  return Object.keys(vocab).filter(v => vocab[v].some(t => tags.includes(t)));
}

/**
 * Respuestas que significan "me da igual": la dimension no se evalua.
 */
const NEUTRAL = { school: 'none', style: 'any' };
// Una multiple sin nada marcado ("no hay ningun olor que no soporte") tampoco
const isNeutral = (key, v) => !v || NEUTRAL[key] === v || (Array.isArray(v) && !v.length);

/**
 * Credito por honrar una dimension, DIVIDIDO entre cuantos valores reclama
 * el perfume en ella.
 *
 * Esto es el corazon del ranking y sale de una medicion, no de una
 * intuicion. Antes cada dimension valia 0 o 1, y el resultado era que
 * ganaban los perfumes que reclamaban servir para todo: 44 de los 146
 * dicen valer para las cuatro ocasiones, y esos eran justo los que se
 * llevaban el primer puesto. Amber Oud Ruby ganaba el 20% de los perfiles
 * reclamando cinco valores de ocasion, dos de clima y con 20 etiquetas.
 *
 * Reclamar solo "cita" vale 1. Reclamar las cuatro ocasiones vale 1/4 al
 * pedir cita: es informacion, no cobertura. Medido sobre el banco
 * exhaustivo, esto sube el cumplimiento real del 35% al 52%, la cobertura
 * del 66% al 77% y baja el share del producto mas repetido del 20% al 6%.
 */
function dimensionCredit(p, dim, v) {
  /*  El olor no se reparte por cuantos reclama sino por DONDE cae: oler
   *  principalmente a madera vale mas que olerlo de refilon. Asi el
   *  reparto sale solo, sin normalizar: un perfume que abre con `fresco` y
   *  sigue con `amaderado` se lleva 0,65 en madera y 1 en fresco. */
  if (dim === 'style') {
    const r = rangoDelOlor(p, v);
    if (r < 0 || r >= OLOR_DOMINANTE) return 0;
    return r === 0 ? 1 : 0.65;
  }
  const rec = claims(p, dim);
  if (!rec.length) return 0;                 // sin dato en esa dimension
  /*  Se reparte por la RAIZ del numero de valores, no por el numero.
   *
   *  Dividir por `n` premiaba tanto la especificidad que, con un catalogo
   *  grande, acababa premiando la ficha incompleta: medido sobre 7.541
   *  perfumes, uno con un solo acorde registrado ganaba 22 veces mas a
   *  menudo que uno documentado a fondo. Con la raiz se sigue premiando al
   *  especifico sin castigar al que simplemente tiene mas datos. */
  return rec.includes(v) ? 1 / Math.sqrt(rec.length) : 0;
}

/**
 * Cuanto se nota y cuanto pesa, en UNA respuesta.
 *
 * Eran dos preguntas: "¿quieres que se note mucho?" y "¿ligero o con
 * presencia?". Medido sobre el catalogo completo preguntaban casi lo mismo:
 * el 98% de los que se notan mucho salian tambien "con presencia", y quien
 * contestaba "que se note mucho" + "ligero" tenia 6 perfumes de 1.322. La
 * propia encuesta le ponia la contradiccion delante.
 *
 * Juntas en tres escalones, cada perfume cae en uno solo:
 *   statement  proyecta (strong o intense)
 *   light      no proyecta y dura poco segun los votos (`lasts`)
 *   close      no proyecta pero aguanta
 * Lo que dura viene de `lasts`, la duracion votada en Fragrantica; sin
 * votos, de la etiqueta del frasco, como antes.
 */
export function presencia(p) {
  const tags = p.tags || [];
  if (tags.includes('strong') || tags.includes('intense')) return 'statement';
  const d = p.lasts || (p.conc === 'max' ? 'lasting' : p.conc);
  return d === 'light' || d === 'mist' ? 'light' : 'close';
}

/** Lo que cada escalon significaba en las dos preguntas de antes. */
const PRESENCIA_PEDIDA = {
  light:     { sillage: 'close',     concentration: 'light' },
  close:     { sillage: 'close',     concentration: 'lasting' },
  statement: { sillage: 'statement', concentration: 'lasting' }
};

/**
 * "¿Qué olor no soportas?" -- la unica pregunta en negativo.
 *
 * Con 111 perfumes no hacia falta: lo que no te gustaba casi nunca llegaba
 * arriba. Con 1.322 la mayoria de perfiles tiene decenas de candidatos que
 * lo cumplen todo, y basta un acorde que alguien odia para que el match le
 * parezca malo aunque cumpla las ocho respuestas.
 *
 * Se mira en los TRES primeros acordes, no solo en los dos que deciden a que
 * huele (OLOR_DOMINANTE): quien no soporta la vainilla la nota tambien en
 * tercer lugar. Lo oscuro va mas lejos -- cualquier acorde o una nota de oud
 * o cuero -- porque es lo que mas divide y se nota aunque sea poco.
 *
 * Lo que quita de los 1.322 (oct. 2026): dulce 39%, especias 30%, frutal
 * 29%, flores 28%, talco 10%, oscuro 7%.
 */
export const EVITA = {
  'no-dulce':    { acordes: ['dulce', 'gourmand', 'caramelo', 'vainilla', 'cacao'] },
  'no-flores':   { acordes: ['floral', 'rosa'] },
  'no-oscuro':   { acordes: ['oud', 'cuero', 'ahumado', 'tabaco'], todos: true,
                   notas: ['oud', 'cuero'] },
  'no-talco':    { acordes: ['atalcado'] },
  'no-especias': { acordes: ['especiado'] },
  'no-frutal':   { acordes: ['frutal', 'tropical', 'cereza'] }
};
const OLOR_EVITADO = 3;

/** De lo que no soportas, que lleva este perfume. Vacio si nada. */
export function evitadosQueTiene(p, evitar) {
  if (!Array.isArray(evitar)) return [];
  const ac = p.accords || [];
  return evitar.filter(v => {
    const e = EVITA[v];
    if (!e) return false;
    const mira = e.todos ? ac : ac.slice(0, OLOR_EVITADO);
    if (mira.some(x => e.acordes.includes(x))) return true;
    return !!e.notas && (p.notes || []).some(n => e.notas.some(x => n.includes(x)));
  });
}

/** Dimensiones de valor unico: no admiten vaguedad, se cumplen o no. */
function singleValueCredit(p, key, v) {
  if (key === 'person')  return productGender(p) === v ? 1 : 0;
  if (key === 'school')  return p.school === v ? 1 : 0;
  if (key === 'risk')    return p.risk === v ? 1 : 0;
  if (key === 'sillage') return presencia(p) === v ? 1 : 0;
  if (key === 'avoid')   return evitadosQueTiene(p, v).length ? 0 : 1;
  return 0;
}

/**
 * Cuanto vale cada dimension.
 *
 * Escuela pesa doble porque es la unica eleccion categorica que el usuario
 * verifica de un vistazo. El olor pesa doble por lo contrario: es la unica
 * que decide si el perfume le va a gustar, y valiendo 1 salia en el desglose
 * como la respuesta que MENOS habia pesado, por detras del clima.
 *
 * Medido sobre el banco exhaustivo, subirlo de 1 a 2 baja del 22,6% al 11,9%
 * los resultados que no llevan el olor pedido. A 3 solo baja otro 2,4% y
 * cuesta lo mismo en estela, asi que 2 es donde para. Lo que cuesta: estela
 * 84% -> 77% y duracion 86% -> 83%.
 */
/*
 * La estela sube de 1 a 2.
 *
 * Con peso 1, "que te pregunten que traes" se cumplia el 45% de las veces:
 * son 29 perfumes de 111 contra los 82 del otro lado, y cada vez que
 * chocaba con el olor -- que pesa 2 -- perdia la estela. O sea que el motor
 * le quitaba en silencio lo que habia marcado.
 *
 * Medido sobre los 2.304 perfiles alcanzables, al pasar a 2:
 *   - cumplimiento de la estela      45% -> 66%
 *   - influencia de la pregunta      41% -> 66%
 *   - solape entre sus dos opciones  59% -> 34%
 *   - fallos medios del ganador    1,17 -> 1,17   (no sube)
 *
 * Lo que cuesta: 88 perfiles pierden el olor pedido. Los 88 ganan a cambio
 * la estela: nadie lo pierde gratis, y otros 225 ganan la estela sin pagar
 * nada. Y esta concentrado donde debe -- quien pidio "que se note de cerca"
 * pasa de 97,7% a 96,2% en olor; el precio lo paga quien pidio proyeccion,
 * a cambio de proyeccion.
 *
 * A 3 llegaria al 83%, pero el olor cae al 85% y el olor es lo que decide
 * si le va a gustar. Ahi no se va.
 *
 * Donde sigue doliendo y no es cosa del peso: floral baja de 92% a 83%,
 * porque de los 21 florales del inventario SOLO DOS proyectan. Eso se
 * arregla comprando, no ponderando.
 */
/*
 * Lo que no soportas pesa 3, mas que el olor que pediste: un perfume que no
 * huele exactamente a lo que querias te puede gustar; uno que lleva lo que
 * odias, no. Con 3 solo pierde cuando NINGUN candidato puede evitarlo.
 *
 * La presencia se queda en 2: es la suma de la estela (2) y la
 * concentracion (1) de antes, pero ahora es una sola respuesta.
 */
const WEIGHTS = { person: 1, school: 2,
                  occasion: 1, climate: 1, sillage: 2, style: 2, risk: 1,
                  avoid: 3 };

/** Los mismos pesos, para que la pantalla sepa cual falla mas grave. */
export const PESOS = WEIGHTS;

const SINGLE_VALUE = ['person', 'school', 'risk', 'sillage', 'avoid'];

/** Encaje total, ya ponderado. Es lo que ordena el ranking. */
export function fitCount(p, a) {
  let total = 0;
  for (const key of Object.keys(WEIGHTS)) {
    const v = a[key];
    if (isNeutral(key, v)) continue;
    const credit = SINGLE_VALUE.includes(key)
      ? singleValueCredit(p, key, v)
      : dimensionCredit(p, key, v);
    total += credit * WEIGHTS[key];
  }
  return total;
}

/** Encaje maximo alcanzable para estas respuestas. */
export function maxFit(a) {
  let m = 0;
  for (const key of Object.keys(WEIGHTS)) {
    if (isNeutral(key, a[key])) continue;
    m += WEIGHTS[key];
  }
  return m;
}

/** Cuantas dimensiones honra, sin ponderar. Para medir, no para ordenar. */
export function fitDimensions(p, a) {
  let n = 0;
  for (const key of Object.keys(WEIGHTS)) {
    const v = a[key];
    if (isNeutral(key, v)) continue;
    const credit = SINGLE_VALUE.includes(key)
      ? singleValueCredit(p, key, v)
      : (claims(p, key).includes(v) ? 1 : 0);
    if (credit > 0) n++;
  }
  return n;
}

/**
 * Que respuestas NO honra, para poder explicarlo en pantalla.
 * `vago: true` marca las que cumple pero reclamando media dimension.
 */
export function unmet(p, a) {
  const out = [];
  for (const key of Object.keys(WEIGHTS)) {
    const v = a[key];
    if (isNeutral(key, v)) continue;
    if (SINGLE_VALUE.includes(key)) {
      if (!singleValueCredit(p, key, v)) out.push(key);
      continue;
    }
    if (!claims(p, key).includes(v)) out.push(key);
  }
  return out;
}

/**
 * Por que no pudimos darte esto.
 *
 * `unmet()` dice QUE falla; esto dice POR QUE, y la diferencia importa: un
 * "no lo cumple" a secas se lee como que el motor se equivoco. Con el motivo
 * delante -- tenemos 21 florales pero solo 2 proyectan -- se entiende que es
 * el inventario y no un capricho, y ademas es comprobable.
 *
 * Devuelve:
 *   { hay, total }                      cuantos cumplen esa respuesta y de cuantos
 *   { hay: 0 }                          no tenemos ninguno, punto
 *   { choque: { clave, quedan } }       los hay, pero otra respuesta los deja en `quedan`
 *
 * El choque es la OTRA respuesta que mas estrangula: si pediste floral y que
 * se note, no sirve decir "no hay florales" (hay 21), sirve decir que
 * cruzados con la estela quedan dos.
 */
export function porQueNo(key, a) {
  const v = a[key];
  if (isNeutral(key, v)) return null;

  const pool = PRODUCTS.filter(p => personEligible(p, a));
  const honra = (p, k) => !unmet(p, { [k]: a[k] }).includes(k);
  const cumplen = pool.filter(p => honra(p, key));

  if (!cumplen.length) return { hay: 0, total: pool.length };

  let choque = null;
  for (const otra of Object.keys(WEIGHTS)) {
    if (otra === key || isNeutral(otra, a[otra])) continue;
    const quedan = cumplen.filter(p => honra(p, otra)).length;
    if (!choque || quedan < choque.quedan) choque = { clave: otra, quedan };
  }
  return { hay: cumplen.length, total: pool.length, choque };
}

/* ------------------------------------------------------------- ranking ---- */

/** Agrupa variantes del mismo perfume (Yara / Yara Elixir / set de Yara). */
function familyKey(p) {
  const txt = String(p.model || '').toLowerCase()
    .replace(String(p.brand || '').toLowerCase(), '')
    .replace(/\b(oz|edp|edt|edc|for|men|women|woman|man|unisex|spray|tester|new|brand|by|de|la|le|el|para|perfume|intense|edition|limited|eau|toilette|parfum|set|travel|elixir|vintage|\d+(\.\d+)?|ml)\b/g, ' ')
    .replace(/[^a-z0-9áéíóúñ]+/g, ' ')
    .trim();
  const parts = txt.split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).join('-') || String(p.sku || p.model);
}

/**
 * Escala absoluta del porcentaje mostrado.
 *
 * Dos reglas, aprendidas rompiendolas:
 *
 * 1. No se normaliza contra el propio resultado. La primera version lo
 *    hacia y el primer puesto SIEMPRE salia 98%, o sea que el numero no
 *    informaba nada.
 *
 * 2. El porcentaje sigue el MISMO orden que el ranking. Cuando el ranking
 *    paso a ordenar por encaje y el % se seguia calculando solo con los
 *    puntos, el #1 mostraba menos porcentaje que el #2 en el 18% de los
 *    perfiles: un 69% arriba y un 89% debajo. Se veia roto.
 *
 * Asi que el encaje manda en el porcentaje igual que en el orden, y los
 * puntos solo mueven dentro de su escalon: su aporte se limita al 90% de un
 * escalon de encaje para que no pueda invertirlo.
 *
 * Los limites de puntos se miden con scripts/calib.html y hay que
 * remedirlos cada vez que cambia el inventario o el peso de una señal.
 * Medicion vigente (155 SKUs, 146 al match): el crudo del #1 cae entre 39
 * y 168, con mediana 113.
 */
const SCORE_MIN = 61;
const SCORE_SPAN = 36;

/**
 * El porcentaje sale SOLO del encaje.
 *
 * Antes los puntos de keyword movian el numero dentro de su escalon, y con
 * el encaje entero eso funcionaba. Al pasar a encaje fraccionario dos
 * perfumes pueden diferir en 0.05, menos de lo que movian los puntos, y el
 * #1 volvia a mostrar menos porcentaje que el #2 en el 1% de los perfiles.
 *
 * Ahora dos perfumes que encajan igual muestran el mismo porcentaje, que
 * ademas es lo honesto: encajan igual. Los puntos siguen decidiendo el
 * orden entre empatados, pero no se ven.
 */
/**
 * El numero que se le enseña a quien hace el test.
 *
 * El grueso son las respuestas que el perfume cumple de verdad; el encaje
 * fino solo mueve los ultimos quince puntos.
 *
 * Antes era un ratio comprimido en la banda 61-97, y eso hacia que el numero
 * no significara nada: nunca bajaba de 73 y la mediana era 87, asi que un
 * perfume que fallaba dos de las tres cosas que le habian pedido salia con
 * un 84% igual de convincente que uno que las cumplia todas. Alguien lo
 * probo en una sesion con clientes y lo dijo con estas palabras: pidio
 * fresco y limpio para el dia a dia y le dieron un pastel de cereza.
 */
function displayScore(fit, max, cumplidas, pedidas) {
  if (pedidas > 0) {
    const base = 100 * (cumplidas / pedidas);
    const fino = max > 0 ? Math.max(0, Math.min(1, fit / max)) : 0;
    return Math.max(12, Math.min(99, Math.round(base * 0.85 + fino * 15)));
  }
  const ratio = max > 0 ? fit / max : 0;
  return Math.max(SCORE_MIN, Math.min(97, Math.round(SCORE_MIN + ratio * SCORE_SPAN)));
}

/**
 * Cuantos perfumes podrian cumplir `key = value` con lo ya contestado.
 *
 * Cero significa que la opcion no tiene catalogo detras: preguntarla es
 * hacer elegir algo que no podemos servir. Sale de aqui y no de una lista
 * fija de casos porque el inventario cambia: hoy no hay ningun unisex de
 * diseñador (los 21 unisex son arabes), y el dia que entre uno la opcion
 * se enciende sola.
 */
export function catalogoDe(key, value, a = {}) {
  const base = { ...a, [key]: value };
  /*  Lo que no soportas se cruza con el olor que pediste: "floral" + "no
   *  soporto las flores" deja cero, y eso es lo que hay que detectar. Con
   *  las demas preguntas no se cruza nada, como siempre. */
  const pide = key === 'avoid'
    ? { avoid: [value], ...(a.style ? { style: a.style } : {}) }
    : { [key]: value };
  let n = 0;
  for (const p of PRODUCTS) {
    if (!baseEligible(p, base)) continue;
    if (key === 'person') { n++; continue; }
    if (!unmet(p, pide).length) n++;
  }
  return n;
}

export function candidateCount(a) {
  return PRODUCTS.filter(p => personEligible(p, a)).length;
}

/**
 * Devuelve los productos ordenados con score normalizado.
 * `limit` recorta el top con diversidad de marca y familia forzada.
 */
/**
 * Igual que rank(), pero sobre una lista que se le pasa.
 *
 * Lo usa el catalogo de referencia de Fragrantica: los perfumes que NO
 * tenemos se puntuan con exactamente el mismo criterio que los propios, que
 * es la unica forma de que la comparacion signifique algo.
 */
export function rankList(products, a, limit = 3) {
  const antes = PRODUCTS;
  try {
    PRODUCTS = products;
    return rank(a, limit);
  } finally {
    PRODUCTS = antes;
  }
}

/** Cuantos de una lista dada pasan el filtro de genero. */
export function countIn(products, a) {
  return products.filter(p => personEligible(p, a)).length;
}

/**
 * Cuanto gusta el perfume, de 0 a 1, segun Fragrantica.
 *
 * Con 111 perfumes no hacia falta: todos habian pasado por la mano de
 * alguien de la tienda. Con 1.322 hay muchos que cumplen lo mismo, y entre
 * ellos el encaje fino elegia por especificidad -- quien reclama menos
 * etiquetas --, que en un catalogo grande es la ficha mas pobre, no el mejor
 * perfume. Medido: el #1 tenia una mediana de 590 votos contra 760 del
 * catalogo, y el 34% de las veces menos de 300. Recomendabamos lo raro por
 * accidente.
 *
 * Dos partes:
 *   - la nota, encogida hacia la media (bayesiana): un 4,6 con 40 votos no
 *     vale lo que un 4,4 con 20.000.
 *   - la fama, en escala logaritmica: de 100 a 30.000 votos.
 *
 * Quien pide "que llame la atencion" pidio "de los que menos gente lleva",
 * asi que a el solo se le aplica la nota: bueno, pero no el de todos.
 *
 * Sin ficha de Fragrantica (la mayoria son los revisados a mano de
 * Venezuela) queda en el medio: ni premio ni castigo por no tener votos.
 */
const NOTA_MEDIA = 4.0;      // media del catalogo elegible, oct. 2026
const VOTOS_PRIOR = 400;

export function calidad(p, a = {}) {
  if (!p.votos || !p.rating) return 0.4;
  const nota = (p.votos * p.rating + VOTOS_PRIOR * NOTA_MEDIA) / (p.votos + VOTOS_PRIOR);
  const gusta = Math.max(0, Math.min(1, (nota - 3.6) / 0.8));
  if (a.risk === 'strong') return gusta;
  const fama = Math.max(0, Math.min(1, (Math.log10(p.votos) - 2) / 2.5));
  return 0.6 * gusta + 0.4 * fama;
}

/*  Cuanto pesa la calidad frente al encaje fino. Vale lo que una respuesta
 *  de peso 1, y solo decide DENTRO del escalon de respuestas cumplidas: un
 *  perfume famoso nunca le gana a uno que cumple mas.
 *
 *  Medido sobre el banco exhaustivo (scripts/calidad.mjs):
 *    0  -> #1 con nota 4,02 y 590 votos de mediana, 602 ganadores
 *    1  -> nota 4,09 y 1.054 votos, 539 ganadores   <- elegido
 *    2  -> nota 4,12 y 1.191 votos, 511 ganadores
 *  El cumplimiento no se mueve en ninguno (55%). Por encima de 1 se gana
 *  poco y se pierde variedad. */
const PESO_CALIDAD = 1;

export function rank(a, limit = 4) {
  // El encaje manda sobre los puntos: primero los que honran mas respuestas,
  // y dentro de cada nivel decide la puntuacion. Al reves el motor elegia
  // productos que sumaban mas pero cumplian menos.
  const scored = PRODUCTS
    .map(p => ({ ...p, raw: scoreProduct(p, a), fit: fitCount(p, a), cal: calidad(p, a), family: familyKey(p) }))
    .filter(p => p.raw > -9999)
    /*  Primero CUANTAS respuestas cumple, y solo despues el encaje fino.
     *
     *  Ordenando solo por `fit` se mezclaban dos cosas distintas —cuantas
     *  cumple y cuan especificamente las reclama— y el resultado era que un
     *  perfume que fallaba una respuesta se ponia por delante de otro que no
     *  fallaba ninguna. Pasaba en el 17% de los perfiles. */
    /*  Se suma el PESO de lo que falla, no cuantas cosas fallan.
     *
     *  Contando a secas, fallar el olor costaba lo mismo que fallar el
     *  clima, y ganaba el perfume con las etiquetas mas promiscuas: 14 de
     *  los 111 reclaman los tres climas y 13 los tres caracteres, asi que
     *  no fallaban nunca nada y se llevaban el primer puesto por no
     *  mojarse. Con el peso, fallar el olor cuesta el doble. */
    .map(p => ({ ...p, cumple: -unmet(p, a).reduce((t, k) => t + WEIGHTS[k], 0) }))
    /*  A igualdad de peso incumplido, gana el que SI huele a lo que se
     *  pidio. Sale de una prueba real: con "a madera" empataban Agua Brava
     *  —que falla el olor y acierta lo demas— y Guess —que huele a madera y
     *  falla estela y caracter—, y decidia el encaje fino a favor del que no
     *  olia. Un perfume que no huele a lo que pediste no te sirve; uno que
     *  proyecta menos de lo que querias, si. Medido: los resultados que no
     *  llevan el olor pedido caen del 7,5% al 3,0%. */
    .map(p => ({ ...p, huele: unmet(p, a).includes('style') ? 0 : 1 }))
    .sort((x, y) => y.cumple - x.cumple
                 || y.huele - x.huele
                 || (y.fit + PESO_CALIDAD * y.cal) - (x.fit + PESO_CALIDAD * x.cal)
                 || y.raw - x.raw
                 || String(x.model).localeCompare(String(y.model)));

  if (!scored.length) return [];

  const mf = maxFit(a);
  const pedidas = Object.keys(WEIGHTS).filter(k => !isNeutral(k, a[k])).length;
  scored.forEach(p => {
    p.score = displayScore(p.fit, mf, pedidas + p.cumple, pedidas);
  });

  // Tres pasadas relajando restricciones hasta llenar el top.
  const pool = scored.slice(0, 120);
  const picked = [];
  const brandCount = {};
  const families = new Set();

  const tryAdd = (item, maxBrand, strictFamily) => {
    if (picked.some(x => x.sku === item.sku)) return;
    if ((brandCount[item.brand] || 0) >= maxBrand) return;
    if (strictFamily && families.has(item.family)) return;
    picked.push(item);
    brandCount[item.brand] = (brandCount[item.brand] || 0) + 1;
    families.add(item.family);
  };

  for (const it of pool) if (picked.length < limit) tryAdd(it, 1, true);
  for (const it of pool) if (picked.length < limit) tryAdd(it, 2, true);
  for (const it of pool) if (picked.length < limit) tryAdd(it, 3, false);

  return picked;
}

/* --------------------------------------------------------------- razones ---- */

/**
 * Desglose de por que gano este perfume: cuanto aporto cada respuesta.
 *
 * Devuelve, por cada pregunta contestada, el credito que el perfume se gano
 * (entre 0 y 1), su peso, los puntos resultantes y el porcentaje del total.
 * Es la misma aritmetica que ordena el ranking, no una explicacion aparte:
 * si aqui sale 0, es que el perfume NO cumplio esa respuesta.
 */
export function contributions(p, a) {
  const filas = [];
  let total = 0;
  for (const key of Object.keys(WEIGHTS)) {
    const v = a[key];
    if (isNeutral(key, v)) { filas.push({ key, value: v, neutral: true, credit: 0, puntos: 0 }); continue; }
    const credit = SINGLE_VALUE.includes(key)
      ? singleValueCredit(p, key, v)
      : dimensionCredit(p, key, v);
    const puntos = credit * WEIGHTS[key];
    filas.push({ key, value: v, neutral: false, credit, weight: WEIGHTS[key], puntos });
    total += puntos;
  }
  return filas
    .map(f => ({ ...f, share: total ? f.puntos / total : 0 }))
    .sort((x, y) => y.puntos - x.puntos || (x.neutral ? 1 : -1));
}

/**
 * Explica el match en lenguaje de cliente, no en nombres de variable.
 *
 * Cada razon es una clausula encadenable: en minuscula, y sin comas, dos
 * puntos ni conjunciones dentro. Asi la capa de presentacion las cose en un
 * parrafo ("es ligero para llevarlo a diario, dura mas por ser de perfumeria
 * arabe y no se vuelve pesado aunque haga calor") en lugar de escupir una
 * lista de vinetas, que se lee como ficha tecnica y no como un consejo.
 *
 * Lo de las conjunciones no es capricho: con un "y" dentro de una clausula,
 * el "y" que une la ultima choca con el ("mas duradero y no se vuelve...") y
 * el parrafo acumulaba cuatro conjunciones seguidas.
 */
/*  Cada clausula tiene mas de una forma de decirse.
 *
 *  Con una sola por motivo, el parrafo salia clonado entre perfiles
 *  parecidos: "viene de perfumeria arabe, como querias" aparecia en el 38%
 *  de los resultados con esas mismas seis palabras. Quien prueba el test dos
 *  veces lo nota, y lo que nota es que hay una plantilla detras.
 *
 *  La variante se elige con un hash de (perfume + respuestas + clausula), asi
 *  que es estable -- recargar da el mismo texto -- pero distinta entre
 *  clausulas del mismo parrafo, que es lo que evitaba que salieran todas de
 *  la misma "columna". */
const DICHOS_ES = {
  casual: ['es ligero para llevarlo a diario',
           'aguanta una jornada de oficina sin cansar',
           'se lleva bien todos los días'],
  /*  "funciona de cerca" y "no se apaga a mitad de la noche" prometian
   *  estela y duracion que la ocasion no garantiza: desde oct. 2026 la cita
   *  es un perfil calido y la noche sale de los votos. Cuanto se nota y
   *  cuanto dura lo dice la clausula de presencia, si se cumple. */
  date:   ['es de los que se quedan en la memoria',
           'tiene la calidez que pide una cita',
           'tiene ese punto que se recuerda'],
  party:  ['es de los que la gente elige para salir',
           'es para cuando la noche pinta larga',
           'está pensado para las horas en que todo sube de tono'],
  heat:   ['no se vuelve pesado aunque haga calor',
           'el calor no lo empalaga',
           'se sostiene fresco cuando aprieta el sol'],
  cool:   ['se abre mejor cuando baja la temperatura',
           'con frío rinde más',
           'el aire frío le sienta bien'],
  close:  ['se queda cerca de la piel',
           'lo huele quien se te acerca, no la sala entera',
           'se mantiene en tu espacio'],
  proyecta: ['deja estela cuando pasas',
             'entra antes que tú en cualquier sitio',
             'se nota desde lejos, que es lo que pediste'],
  arabic: ['viene de perfumería árabe, como querías',
           'es de casa árabe, como pediste',
           'sale del lado árabe del catálogo, que es donde miraste'],
  designer: ['es de una casa de diseñador, como querías',
             'es de perfumería de diseñador, como pediste',
             'viene del lado de diseñador, que es donde miraste'],
  light:  ['lo puedes repetir a media tarde sin que se acumule',
           'se deja refrescar a media tarde sin empalagar',
           'no se te acumula encima por mucho que lo repitas'],
  lasting: ['te acompaña toda la jornada',
            'sigue puesto cuando acaba el día',
            'no hay que reponerlo a media tarde']
};

/*  Lo mismo en inglés, y con la misma regla: cada cláusula en minúscula, sin
 *  comas ni conjunciones dentro. La regla no es decorativa —la capa de
 *  presentación las cose con "and"— y en inglés aprieta más: basta un "and"
 *  dentro para que la frase final tenga dos seguidos.
 *
 *  Van sin sujeto y esa es la regla dura del bloque. El español la aguanta
 *  solo —"es ligero para llevarlo a diario" ya se entiende— pero el ingles
 *  no: sin sujeto delante, "is light enough to wear every day" es un
 *  fragmento, no una frase. Por eso `advice()` antepone "It" al encadenarlas,
 *  y por eso ninguna puede traer el suyo: "heat does not make it cloying"
 *  daba "It heat does not make it cloying". */
const DICHOS_EN = {
  casual: ['is light enough to wear every day',
           'holds up through an office day without wearing you out',
           'works any day of the week'],
  date:   ['is the kind people remember',
           'has the warmth a date calls for',
           'has that something that stays with people'],
  party:  ['is the kind people pick for going out',
           'calls for a night out',
           'is built for the hours when everything picks up'],
  heat:   ['does not turn heavy in the heat',
           'shrugs off the heat',
           'stays fresh when the sun is punishing'],
  cool:   ['opens up better once the temperature drops',
           'gives more in the cold',
           'takes to cold air'],
  close:  ['stays close to the skin',
           'is caught by whoever comes near you, not the whole room',
           'keeps to your own space'],
  proyecta: ['leaves a trail as you pass',
             'walks into a room before you do',
             'carries across a room, which is what you asked for'],
  arabic: ['comes from Arabian perfumery, just as you wanted',
           'is from an Arabic house, as you asked',
           'comes from the Arabic side of the catalogue, which is where you looked'],
  designer: ['is from a designer house, just as you wanted',
             'is designer perfumery, as you asked',
             'comes from the designer side, which is where you looked'],
  light:  ['can be topped up mid-afternoon without building up',
           'takes a mid-afternoon refresh without turning cloying',
           'never piles up on you however often you reapply'],
  lasting: ['stays with you all day',
            'is still there when the day ends',
            'needs no topping up mid-afternoon']
};

const DICHOS = IDIOMA === 'en' ? DICHOS_EN : DICHOS_ES;

/**
 * Explica el match en lenguaje de cliente, no en nombres de variable.
 *
 * Cada razon es una clausula encadenable: en minuscula, y sin comas, dos
 * puntos ni conjunciones dentro. Asi la capa de presentacion las cose en un
 * parrafo en lugar de escupir una lista de vinetas, que se lee como ficha
 * tecnica y no como un consejo.
 *
 * Lo de las conjunciones no es capricho: con un "y" dentro de una clausula,
 * el "y" que une la ultima choca con el y el parrafo acumula conjunciones.
 *
 * La PRIMERA clausula habla siempre del perfume, no de la respuesta: dice a
 * que huele. Antes todas las frases eran sobre lo que el cliente pidio
 * ("como querias", "para llevarlo a diario") y se podian pegar igual a
 * cualquier otro frasco que cumpliera lo mismo. Con el acorde delante, el
 * parrafo dice algo que solo vale para ESTE.
 */
export function reasons(p, a) {
  const out = [];
  const semilla = (p.sku || p.model) + '|' + answerKey(a);
  const di = clave => {
    const v = DICHOS[clave];
    return v[hashString(semilla + '|' + clave) % v.length];
  };

  /**
   * Una razon NUNCA puede presumir de algo que unmet() da por incumplido.
   *
   * Esto salio de una pantalla real: 87% de afinidad, el parrafo decia
   * "aguanta una jornada de oficina sin cansar" y dos lineas mas abajo
   * "Pediste dia a dia. Este no lo cumple". El perfume se llevaba el elogio
   * de justo lo que le acababan de negar.
   *
   * Pasaba porque cada clausula traia su propia prueba casera en vez de
   * preguntarle al motor: la de momento se disparaba si el perfume tenia
   * CUALQUIER etiqueta de ocasion (uno de noche recibia el elogio de
   * diario), la de clima miraba a que huele y no su etiqueta de clima, y la
   * de concentracion leia `conc` —lo que dice el frasco— mientras unmet()
   * lee `lasts`, que es la duracion medida. Medido: el parrafo contradecia
   * al aviso en el 21% de los perfiles.
   *
   * Ahora la condicion es la misma que usa el ranking y el aviso. Si algun
   * dia se añade una clausula, va detras de este mismo `cumple()`.
   */
  const falla = new Set(unmet(p, a));
  const cumple = dim => a[dim] && !falla.has(dim);

  /*  A que huele, con sus propias palabras. Los acordes vienen de Fragrantica
   *  ordenados por dominancia, asi que los dos primeros son lo que se huele.
   *  `etiquetaDeNota` les pone la tilde que el catalogo no trae. */
  if (cumple('occasion') && DICHOS[a.occasion])  out.push(di(a.occasion));
  if (cumple('climate') && DICHOS[a.climate])   out.push(di(a.climate));
  if (cumple('sillage')) out.push(di({ statement: 'proyecta', close: 'lasting', light: 'light' }[a.sillage]));
  /*  Se dice que es de la escuela que pidio, y nada mas. Antes ponia "dura
   *  mas por ser de perfumeria arabe" y "es un clasico de diseñador de los
   *  que nunca fallan": las dos atribuyen a la procedencia una cualidad que
   *  el catalogo no respalda. Si dura, ya lo dice la clausula de cuerpo. */
  if (cumple('school') && DICHOS[a.school])     out.push(di(a.school));

  /*  La clausula del acorde se antepone AL FINAL del armado, no al principio,
   *  para poder mirar cual va a ir detras: de sus tres formas se descarta la
   *  que empiece con el mismo verbo que la siguiente. Sin esto salia "Es
   *  amaderado con aromatico debajo y ES ligero para llevarlo a diario" en el
   *  8% de los parrafos. */
  /*  `palabra` traduce el acorde si toca. El dato sigue en español —es la
   *  clave del color y de la ilustracion— y solo cambia lo que se lee. */
  const ac = (p.accords || []).slice(0, 2)
    .map(x => palabra(etiquetaDeNota(x), IDIOMA, true));
  if (ac.length >= 2) {
    /*  Sin "y" ni comas dentro: es la regla de todas las clausulas y esta la
     *  rompia. Salia "abre fresco Y se asienta en limpio Y se lleva bien
     *  todos los dias", tres conjunciones en una linea. */
    const formas = IDIOMA === 'en' ? [
      `opens ${ac[0]} over a ${ac[1]} base`,
      `is ${ac[0]} with ${ac[1]} underneath`,
      `smells ${ac[0]} over ${ac[1]}`
    ] : [
      `abre ${ac[0]} sobre un fondo ${ac[1]}`,
      `es ${ac[0]} con ${ac[1]} debajo`,
      `huele ${ac[0]} sobre ${ac[1]}`
    ];
    const primeraPalabra = f => f.split(' ')[0];
    const choca = out.length ? primeraPalabra(out[0]) : null;
    const libres = formas.filter(f => primeraPalabra(f) !== choca);
    const pool = libres.length ? libres : formas;
    out.unshift(pool[hashString(semilla + '|acorde') % pool.length]);
  } else if (ac.length === 1) {
    out.unshift(IDIOMA === 'en'
      ? `smells mostly ${ac[0]}`
      : `huele sobre todo ${ac[0]}`);
  }

  // Ningun resultado puede aparecer sin una explicacion.
  if (!out.length) out.push(IDIOMA === 'en'
    ? 'fits the whole of what you told us'
    : 'encaja por el conjunto de tus respuestas');

  return out.slice(0, 4);
}

/**
 * Las dos burbujas que salen sobre la tarjeta.
 *
 * Antes eran dos frases fijas —"Huele carisimo." y "Lo necesito."— escritas
 * por mi: prueba social inventada sobre un producto real. Ahora cada una
 * dice algo que ESTE perfume cumple de verdad, en el orden que importa:
 * primero cuanto dura y despues para que momento es.
 *
 * Regla que no se rompe: no se presume de nada que el perfume no traiga en
 * sus datos. Un perfume ligero no dice que dura muchisimo; dice que no
 * cansa, que tambien es verdad y tambien es una virtud.
 *
 * El momento se resuelve mirando PRIMERO lo que pidio quien contesta: si
 * pidio noche y el perfume es de noche, la burbuja se lo confirma. Si el
 * perfume no cumple lo que pidio, se dice para que es el perfume y no para
 * que lo queria, porque la burbuja habla del frasco, no del deseo.
 */
export function bubbles(p, a = {}) {
  const tags = p.tags || [];
  const tiene = t => tags.includes(t);
  const out = [];
  const add = f => { if (f && !out.includes(f)) out.push(f); };

  // --- 1. duracion ---
  // `lasts` es la duracion medida; `conc` es lo que dice el frasco. Se
  // prefiere la medida, igual que hace el motor al puntuar.
  const dura = p.lasts || (p.conc === 'max' ? 'lasting' : p.conc);
  if (p.conc === 'max')          add(t('bRinde'));
  else if (dura === 'lasting')   add(t('bDura'));
  else if (dura === 'light')     add(t('bLigero'));

  // --- 2. momento ---
  const DEL_MOMENTO = {
    party:  { etiquetas: ['night', 'party'],    frase: t('bNoche') },
    date:   { etiquetas: ['date'],              frase: t('bCita') },
    casual: { etiquetas: ['daily', 'office'],   frase: t('bDiario') }
  };
  const pedido = DEL_MOMENTO[a.occasion];
  if (pedido && pedido.etiquetas.some(tiene)) add(pedido.frase);
  else {
    const propio = Object.values(DEL_MOMENTO).find(m => m.etiquetas.some(tiene));
    if (propio) add(propio.frase);
  }

  // --- 3. lo que quede, si alguna de las dos anteriores no salio ---
  if (tiene('strong') || tiene('intense')) add(t('bEstela'));
  if (tiene('soft'))                       add(t('bCerca'));
  if (tiene('premium'))                    add(t('bCarisimo'));
  if (tiene('heat'))                       add(t('bCalor'));
  if (p.school === 'arabic')               add(t('bArabe'));
  /*  El acorde se traduce al pintarlo, como en todas partes: el dato de
   *  `p.accords` sigue en español porque es la clave de su color. */
  if (p.accords && p.accords[0])
    add(t('bHuele', { a: palabra(etiquetaDeNota(p.accords[0]), IDIOMA, true) }));

  return out.slice(0, 2);
}

