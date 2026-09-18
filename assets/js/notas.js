/**
 * Caché Match — las notas, una a una.
 *
 * Cada nota del perfume se pinta como un circulo con su nombre debajo. La
 * idea es que lleve su imagen; mientras no la haya, el circulo se tiñe con
 * el color de su FAMILIA olfativa, que se deduce del propio nombre. Un
 * circulo ambar para la vainilla y uno verde para la menta dicen algo,
 * aunque sea poco; doce circulos grises iguales no dicen nada.
 *
 * Las familias y sus palabras clave cubren las 240 notas del catalogo. El
 * orden de la lista importa: se devuelve la PRIMERA que casa, asi que lo
 * especifico va antes que lo general ("hoja de violeta" es verde, no floral;
 * "te verde" es verde, no frutal).
 */

/*  Una clave que empieza por "=" exige coincidencia EXACTA. Hace falta para
 *  las notas de nombre corto: con "sal" como subcadena, "salvia" caia en
 *  marino, y con "ron", cualquier nota que llevara esas tres letras. */
const FAMILIAS = [
  ['verde',     '#c9d0bb', ['hoja', 'verde', 'menta', 'albahaca', 'salvia', 'romero', 'gálbano', 'galbano',
                            'hierba', 'tomillo', 'eucalipto', 'té verde', 'matcha', 'ajenjo', 'artemisa',
                            'davana', 'orégano', 'verbena', 'cannabis', 'citronela',
                            'aromátic', 'aromatic']],
  ['marino',    '#c3ced2', ['acuátic', 'acuatic', 'marin', 'ozónic', 'ozonic', 'alga', 'brisa', 'salad',
                            '=sal', '=arena']],
  ['limpio',    '#d9d8d1', ['aldehíd', 'aldehid', 'jabón', 'jabon', 'atalcad', 'talco', '=limpio',
                            '=fresco', 'lino']],
  ['citrico',   '#e6d5a0', ['bergamot', 'limón', 'limon', 'lima', 'mandarin', 'naranja', 'pomelo', 'cítric',
                            'citric', 'yuzu', 'neroli', 'petitgrain', 'azahar', 'cidra', 'kumquat']],
  ['frutal',    '#e7c4ad', ['manzana', 'pera', 'piña', 'pina', 'fresa', 'melocotón', 'melocoton', 'grosella',
                            'ciruela', 'albaricoque', 'mango', 'cereza', 'frambuesa', 'lichi', 'melón', 'melon',
                            'coco', 'frut', 'higo', 'uva', 'papaya', 'maracuyá', 'maracuya', 'mora', 'sandía',
                            'tropical',
                            'pitahaya', 'kiwi', 'membrillo', 'mirabel', 'granada', 'ruibarbo', 'arándano',
                            'arandano', 'sorbete', 'dátil', 'datil']],
  ['floral',    '#e4c9cb', ['jazmín', 'jazmin', 'rosa', 'muguete', 'lirio', 'geranio', 'peonía', 'peonia',
                            'nardo', 'iris', 'violeta', 'orquídea', 'orquidea', 'flor', 'ylang', 'fresia',
                            'madreselva', 'clavel', 'narciso', 'heliotropo', 'magnolia', 'mimosa', 'tiaré',
                            'lavand', 'gardenia', 'osmanto', 'nenúfar', 'nenufar', 'jacinto', 'loto', 'tilo',
                            'lila', 'longoza', 'tagete', 'pensamiento']],
  ['especiado', '#d7b095', ['canela', 'jengibre', 'cardamomo', 'nuez moscada', 'pimienta', 'azafrán', 'azafran',
                            'clavo', 'cilantro', 'laurel', 'comino', 'anís', 'anis', 'especia', 'cúrcuma']],
  ['dulce',     '#dcc096', ['vainilla', 'tonka', 'caramelo', 'praliné', 'praline', 'miel', 'cacao', 'chocolate',
                            'café', 'cafe', 'toffee', 'almendra', 'azúcar', 'azucar', 'malvavisco', 'dulce',
                            'lacton', 'leche', 'crem', 'mascarpone', 'gourmand']],
  ['ambar',     '#dcc49b', ['ámbar', 'ambar', 'incienso', 'benjuí', 'benjui', 'labdan', 'ambroxan', 'bálsam',
                            'balsam', 'mirra', 'olíbano', 'olibano', 'resina', 'copal', 'elemí', 'elemi',
                            'estoraque', 'opoponax', 'jara', 'cálido', 'calido']],
  ['amaderado', '#c8b69c', ['sándalo', 'sandalo', 'cedro', 'madera', 'vetiver', 'pachulí', 'pachuli', 'oud',
                            'agar', 'guayac', 'ciprés', 'cipres', 'pino', 'enebro', 'musgo', 'cashmeran',
                            'amaderad', 'abeto', 'bambú', 'cachemira', 'abedul', 'alerce', 'palo santo',
                            'chipre']],
  ['animal',    '#c6b8a8', ['almizcle', 'musk', 'cuero', '=ante', 'tabaco', 'coñac', 'conac', 'whisky',
                            'castóreo', 'castoreo', 'civeta', 'ahumad', 'humo', 'alquitrán', 'brea',
                            '=ron', 'vodka', 'bourbon']]
];

const NEUTRA = '#d6cec1';

/** Minusculas y sin acentos, para que el cotejo no dependa de la tilde. */
const pelado = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const casa = (n, clave) => clave.startsWith('=')
  ? n === pelado(clave.slice(1))
  : n.includes(pelado(clave));

export function familiaDeNota(nombre) {
  const n = pelado(nombre);
  for (const [familia, , claves] of FAMILIAS) {
    if (claves.some(k => casa(n, k))) return familia;
  }
  return null;
}

export function colorDeNota(nombre) {
  const f = familiaDeNota(nombre);
  const fila = FAMILIAS.find(x => x[0] === f);
  return fila ? fila[1] : NEUTRA;
}

/**
 * Imagenes propias por nota, cuando las haya.
 *
 * Esta vacio a proposito. Fragrantica sirve las suyas en fimgs.net y el CDN
 * responde, pero el mapa de nombre a numero vive en sus fichas y esas
 * devuelven 403: no hay forma de construirlo desde aqui. Y aunque la
 * hubiera, serian imagenes suyas colgando de una tienda que vende. En
 * cuanto haya una fuente propia, se rellena esto con
 *     'bergamota': 'https://cdn.shopify.com/.../bergamota.png'
 * y el circulo de color pasa a ser el respaldo de lo que falte.
 */
export const IMAGENES = {
  //  PROVISIONAL: las 20 de aqui son marcadores generados, no fotos. Sirven
  //  para ver la composicion; hay que sustituirlas por las de verdad con el
  //  mismo nombre de archivo y ya esta.
  'almizcle':      'assets/img/notas/almizcle.jpg',
  'vainilla':      'assets/img/notas/vainilla.jpg',
  'ambar':         'assets/img/notas/ambar.jpg',
  'sandalo':       'assets/img/notas/sandalo.jpg',
  'pachuli':       'assets/img/notas/pachuli.jpg',
  'bergamota':     'assets/img/notas/bergamota.jpg',
  'jazmin':        'assets/img/notas/jazmin.jpg',
  'lavanda':       'assets/img/notas/lavanda.jpg',
  'cedro':         'assets/img/notas/cedro.jpg',
  'mandarina':     'assets/img/notas/mandarina.jpg',
  'madera':        'assets/img/notas/madera.jpg',
  'vetiver':       'assets/img/notas/vetiver.jpg',
  'tonka':         'assets/img/notas/tonka.jpg',
  'cardamomo':     'assets/img/notas/cardamomo.jpg',
  'limon':         'assets/img/notas/limon.jpg',
  'canela':        'assets/img/notas/canela.jpg',
  'jengibre':      'assets/img/notas/jengibre.jpg',
  'rosa':          'assets/img/notas/rosa.jpg',
  'nuez moscada':  'assets/img/notas/nuez-moscada.jpg',
  'cuero':         'assets/img/notas/cuero.jpg',

  //  Y la red de abajo: una por FAMILIA. Cubre los 37 acordes y cualquier
  //  nota que no tenga foto propia, asi que nunca queda una pieza vacia.
  'citrico':       'assets/img/notas/f-citrico.jpg',
  'floral':        'assets/img/notas/f-floral.jpg',
  'frutal':        'assets/img/notas/f-frutal.jpg',
  'dulce':         'assets/img/notas/f-dulce.jpg',
  'ambar':         'assets/img/notas/f-ambar.jpg',
  'amaderado':     'assets/img/notas/f-amaderado.jpg',
  'animal':        'assets/img/notas/f-animal.jpg',
  'verde':         'assets/img/notas/f-verde.jpg',
  'especiado':     'assets/img/notas/f-especiado.jpg',
  'marino':        'assets/img/notas/f-marino.jpg',
  'limpio':        'assets/img/notas/f-limpio.jpg',
  'neutra':        'assets/img/notas/f-neutra.jpg',
};

/**
 * Ortografia de los terminos que el catalogo trae sin tilde.
 *
 * No es un capricho: el mismo termino convive escrito de las dos formas
 * —"citrico" 15 veces y "cítrico" 12, "calido" 13 y "cálido" 1— porque la
 * TSV se llena a mano. Aqui se arregla al PINTAR, no en los datos: el motor
 * cuenta las dos grafias como la misma cosa (compara sin tildes) y tocar el
 * catalogo para esto obligaria a regenerarlo.
 */
const ORTOGRAFIA = {
  citrico: 'cítrico',
  acuatico: 'acuático',
  aromatico: 'aromático',
  calido: 'cálido',
  elemi: 'elemí'
};

/** Como se escribe una nota o un acorde en pantalla. */
export function etiquetaDeNota(nombre) {
  return ORTOGRAFIA[pelado(nombre)] || nombre;
}

/**
 * La foto de una nota o de un acorde, si la tenemos.
 *
 *  Las imagenes viven en assets/img/notas/<nombre-pelado>.jpg y se declaran
 *  en IMAGENES. El plan es en dos tiempos, medido sobre el catalogo:
 *
 *    32 imagenes de ACORDE  -> todos los perfumes muestran 3 piezas
 *    + 20 imagenes de NOTA  -> el 99% muestra 4, y las mas concretas
 *
 *  Por eso el acorde hace de red: si una nota no tiene foto, la pieza cae al
 *  acorde de esa familia, y si tampoco lo hay, al color. Nunca queda un
 *  hueco vacio, asi que se pueden ir subiendo imagenes de una en una sin que
 *  la pantalla se rompa en ningun momento.
 */
export function imagenDeNota(nombre) {
  const p = pelado(nombre);
  if (IMAGENES[p]) return IMAGENES[p];
  const fam = familiaDeNota(nombre);
  if (fam && IMAGENES[fam]) return IMAGENES[fam];
  // "elegante" e "intenso" figuran como acordes sin ser familias olfativas:
  // no tienen a donde caer, y una pieza en blanco se lee como un fallo.
  return IMAGENES.neutra || null;
}
