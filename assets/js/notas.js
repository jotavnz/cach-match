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
import { recurso } from './recursos.js';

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
export const pelado = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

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
  //  --- fotos de verdad (208) -----------------------------------
  //
  //  Salen de assets/notas/ (los masters, 900x1125) pasadas por
  //  scripts/optimizar-notas.mjs: 340x425 en WebP, que es lo que hace falta
  //  para la pieza mas grande de la tira (97x112 CSS) en una pantalla 3x.
  //  De 35 MB a 4,5, o sea 22 KB por imagen.
  //
  //  La CLAVE lleva espacios y el ARCHIVO guiones ('nuez moscada' ->
  //  nuez-moscada.webp): la clave es lo que devuelve pelado() sobre el
  //  nombre de la nota, y por eso este bloque se genera desde
  //  data/catalog.json y no a mano.
  'musgo':                 'assets/img/notas/musgo.webp',
  'pimienta negra':        'assets/img/notas/pimienta-negra.webp',
  'azahar':                'assets/img/notas/azahar.webp',
  'caramelo':              'assets/img/notas/caramelo.webp',
  'incienso':              'assets/img/notas/incienso.webp',
  'pimienta rosa':         'assets/img/notas/pimienta-rosa.webp',
  'salvia':                'assets/img/notas/salvia.webp',
  'geranio':               'assets/img/notas/geranio.webp',
  'manzana':               'assets/img/notas/manzana.webp',
  'naranja':               'assets/img/notas/naranja.webp',
  'praline':               'assets/img/notas/praline.webp',
  'azafran':               'assets/img/notas/azafran.webp',
  'benjui':                'assets/img/notas/benjui.webp',
  'lirio':                 'assets/img/notas/lirio.webp',
  'muguete':               'assets/img/notas/muguete.webp',
  'cafe':                  'assets/img/notas/cafe.webp',
  'especias':              'assets/img/notas/especias.webp',
  'iris':                  'assets/img/notas/iris.webp',
  'miel':                  'assets/img/notas/miel.webp',
  'nardo':                 'assets/img/notas/nardo.webp',
  'romero':                'assets/img/notas/romero.webp',
  'tabaco':                'assets/img/notas/tabaco.webp',
  'cacao':                 'assets/img/notas/cacao.webp',
  'cipres':                'assets/img/notas/cipres.webp',
  'flores blancas':        'assets/img/notas/flores-blancas.webp',
  'fresa':                 'assets/img/notas/fresa.webp',
  'grosella negra':        'assets/img/notas/grosella-negra.webp',
  'hoja de violeta':       'assets/img/notas/hoja-de-violeta.webp',
  'manzana roja':          'assets/img/notas/manzana-roja.webp',
  'melocoton':             'assets/img/notas/melocoton.webp',
  'menta':                 'assets/img/notas/menta.webp',
  'musgo de roble':        'assets/img/notas/musgo-de-roble.webp',
  'neroli':                'assets/img/notas/neroli.webp',
  'orquidea':              'assets/img/notas/orquidea.webp',
  'peonia':                'assets/img/notas/peonia.webp',
  'pina':                  'assets/img/notas/pina.webp',
  'violeta':               'assets/img/notas/violeta.webp',
  'albaricoque':           'assets/img/notas/albaricoque.webp',
  'almendra':              'assets/img/notas/almendra.webp',
  'almizcle blanco':       'assets/img/notas/almizcle-blanco.webp',
  'ambroxan':              'assets/img/notas/ambroxan.webp',
  'cashmeran':             'assets/img/notas/cashmeran.webp',
  'ciruela':               'assets/img/notas/ciruela.webp',
  'coco':                  'assets/img/notas/coco.webp',
  'enebro':                'assets/img/notas/enebro.webp',
  'haba tonka':            'assets/img/notas/haba-tonka.webp',
  'jazmin sambac':         'assets/img/notas/jazmin-sambac.webp',
  'labdano':               'assets/img/notas/labdano.webp',
  'lima':                  'assets/img/notas/lima.webp',
  'naranja sanguina':      'assets/img/notas/naranja-sanguina.webp',
  'notas acuaticas':       'assets/img/notas/notas-acuaticas.webp',
  'pomelo':                'assets/img/notas/pomelo.webp',
  'ylang-ylang':           'assets/img/notas/ylang-ylang.webp',
  'ante':                  'assets/img/notas/ante.webp',
  'cilantro':              'assets/img/notas/cilantro.webp',
  'conac':                 'assets/img/notas/conac.webp',
  'fresia':                'assets/img/notas/fresia.webp',
  'galbano':               'assets/img/notas/galbano.webp',
  'heliotropo':            'assets/img/notas/heliotropo.webp',
  'laurel':                'assets/img/notas/laurel.webp',
  'mango':                 'assets/img/notas/mango.webp',
  'notas florales':        'assets/img/notas/notas-florales.webp',
  'oud':                   'assets/img/notas/oud.webp',
  'toffee':                'assets/img/notas/toffee.webp',
  'ambar gris':            'assets/img/notas/ambar-gris.webp',
  'albahaca':              'assets/img/notas/albahaca.webp',
  'aldehidos':             'assets/img/notas/aldehidos.webp',
  'balsamo de peru':       'assets/img/notas/balsamo-de-peru.webp',
  'cachemira':             'assets/img/notas/cachemira.webp',
  'cereza':                'assets/img/notas/cereza.webp',
  'clavel':                'assets/img/notas/clavel.webp',
  'clavo':                 'assets/img/notas/clavo.webp',
  'cumarina':              'assets/img/notas/cumarina.webp',
  'elemi':                 'assets/img/notas/elemi.webp',
  'frambuesa':             'assets/img/notas/frambuesa.webp',
  'frutas confitadas':     'assets/img/notas/frutas-confitadas.webp',
  'frutas tropicales':     'assets/img/notas/frutas-tropicales.webp',
  'frutos rojos':          'assets/img/notas/frutos-rojos.webp',
  'gardenia':              'assets/img/notas/gardenia.webp',
  'guayacan':              'assets/img/notas/guayacan.webp',
  'labdanum':              'assets/img/notas/labdanum.webp',
  'lactonas':              'assets/img/notas/lactonas.webp',
  'lichi':                 'assets/img/notas/lichi.webp',
  'madera seca':           'assets/img/notas/madera-seca.webp',
  'madreselva':            'assets/img/notas/madreselva.webp',
  'magnolia':              'assets/img/notas/magnolia.webp',
  'manzana verde':         'assets/img/notas/manzana-verde.webp',
  'maracuya':              'assets/img/notas/maracuya.webp',
  'narciso':               'assets/img/notas/narciso.webp',
  'notas amaderadas':      'assets/img/notas/notas-amaderadas.webp',
  'notas frutales':        'assets/img/notas/notas-frutales.webp',
  'notas marinas':         'assets/img/notas/notas-marinas.webp',
  'notas ozonicas':        'assets/img/notas/notas-ozonicas.webp',
  'notas verdes':          'assets/img/notas/notas-verdes.webp',
  'olibano':               'assets/img/notas/olibano.webp',
  'palo de rosa':          'assets/img/notas/palo-de-rosa.webp',
  'pimienta':              'assets/img/notas/pimienta.webp',
  'pimienta de jamaica':   'assets/img/notas/pimienta-de-jamaica.webp',
  'pino':                  'assets/img/notas/pino.webp',
  'pomelo rosa':           'assets/img/notas/pomelo-rosa.webp',
  'ron':                   'assets/img/notas/ron.webp',
  'sal':                   'assets/img/notas/sal.webp',
  'te verde':              'assets/img/notas/te-verde.webp',
  'yuzu':                  'assets/img/notas/yuzu.webp',
  'abedul':                'assets/img/notas/abedul.webp',
  'abeto':                 'assets/img/notas/abeto.webp',
  'acuatico':              'assets/img/notas/acuatico.webp',
  'ajenjo':                'assets/img/notas/ajenjo.webp',
  'alerce':                'assets/img/notas/alerce.webp',
  'alga roja':             'assets/img/notas/alga-roja.webp',
  'algas marinas':         'assets/img/notas/algas-marinas.webp',
  'almendra amarga':       'assets/img/notas/almendra-amarga.webp',
  'anis':                  'assets/img/notas/anis.webp',
  'arena':                 'assets/img/notas/arena.webp',
  'artemisa':              'assets/img/notas/artemisa.webp',
  'arandano':              'assets/img/notas/arandano.webp',
  'bambu':                 'assets/img/notas/bambu.webp',
  'bourbon':               'assets/img/notas/bourbon.webp',
  'cannabis':              'assets/img/notas/cannabis.webp',
  'cana de azucar':        'assets/img/notas/cana-de-azucar.webp',
  'cereza negra':          'assets/img/notas/cereza-negra.webp',
  'chocolate blanco':      'assets/img/notas/chocolate-blanco.webp',
  'chocolate negro':       'assets/img/notas/chocolate-negro.webp',
  'comino':                'assets/img/notas/comino.webp',
  'crema batida':          'assets/img/notas/crema-batida.webp',
  //  El catalogo escribe esta nota de las dos formas: "cítrico" 7 veces y
  //  "cítricos" 1. Es la misma cosa y la misma foto; sin esta linea la
  //  singular caia al marcador de familia.
  'citrico':                       'assets/img/notas/citricos.webp',
  'citricos':              'assets/img/notas/citricos.webp',
  'davana':                'assets/img/notas/davana.webp',
  'dulce de leche':        'assets/img/notas/dulce-de-leche.webp',
  'datiles':               'assets/img/notas/datiles.webp',
  'estoraque':             'assets/img/notas/estoraque.webp',
  'flor blanca':           'assets/img/notas/flor-blanca.webp',
  'flor de almendro':      'assets/img/notas/flor-de-almendro.webp',
  'flor de la pasion':     'assets/img/notas/flor-de-la-pasion.webp',
  'flor de manzano':       'assets/img/notas/flor-de-manzano.webp',
  'flores':                'assets/img/notas/flores.webp',
  'frutas secas':          'assets/img/notas/frutas-secas.webp',
  'geranio bourbon':       'assets/img/notas/geranio-bourbon.webp',
  'granada':               'assets/img/notas/granada.webp',
  'grosella roja':         'assets/img/notas/grosella-roja.webp',
  'guayaco':               'assets/img/notas/guayaco.webp',
  'hoja de higuera':       'assets/img/notas/hoja-de-higuera.webp',
  'hoja de pina':          'assets/img/notas/hoja-de-pina.webp',
  'hojas verdes':          'assets/img/notas/hojas-verdes.webp',
  'jabon':                 'assets/img/notas/jabon.webp',
  'jacinto':               'assets/img/notas/jacinto.webp',
  'jacinto de agua':       'assets/img/notas/jacinto-de-agua.webp',
  'jara':                  'assets/img/notas/jara.webp',
  'jazmin acuatico':       'assets/img/notas/jazmin-acuatico.webp',
  'kiwi':                  'assets/img/notas/kiwi.webp',
  'lavandin':              'assets/img/notas/lavandin.webp',
  'leche de almendra':     'assets/img/notas/leche-de-almendra.webp',
  'leche de coco':         'assets/img/notas/leche-de-coco.webp',
  'lila':                  'assets/img/notas/lila.webp',
  'limoncillo':            'assets/img/notas/limoncillo.webp',
  'limon azucarado':       'assets/img/notas/limon-azucarado.webp',
  'limon italiano':        'assets/img/notas/limon-italiano.webp',
  'lirio blanco':          'assets/img/notas/lirio-blanco.webp',
  'longoza':               'assets/img/notas/longoza.webp',
  'loto':                  'assets/img/notas/loto.webp',
  'madera de deriva':      'assets/img/notas/madera-de-deriva.webp',
  'maderas ambaradas':     'assets/img/notas/maderas-ambaradas.webp',
  'maderas preciosas':     'assets/img/notas/maderas-preciosas.webp',
  'malvavisco':            'assets/img/notas/malvavisco.webp',
  'mandarina verde':       'assets/img/notas/mandarina-verde.webp',
  'mascarpone':            'assets/img/notas/mascarpone.webp',
  'melon':                 'assets/img/notas/melon.webp',
  'membrillo rojo':        'assets/img/notas/membrillo-rojo.webp',
  'mirabel':               'assets/img/notas/mirabel.webp',
  'mora':                  'assets/img/notas/mora.webp',
  'mousse de leche':       'assets/img/notas/mousse-de-leche.webp',
  'naranja amarga':        'assets/img/notas/naranja-amarga.webp',
  'naranja dulce':         'assets/img/notas/naranja-dulce.webp',
  'nenufar':               'assets/img/notas/nenufar.webp',
  'notas atalcadas':       'assets/img/notas/notas-atalcadas.webp',
  'notas balsamicas':      'assets/img/notas/notas-balsamicas.webp',
  'notas de frutos secos': 'assets/img/notas/notas-de-frutos-secos.webp',
  'notas lactonicas':      'assets/img/notas/notas-lactonicas.webp',
  'notas saladas':         'assets/img/notas/notas-saladas.webp',
  'opoponax':              'assets/img/notas/opoponax.webp',
  'oregano':               'assets/img/notas/oregano.webp',
  'palmarosa':             'assets/img/notas/palmarosa.webp',
  'palo santo':            'assets/img/notas/palo-santo.webp',
  'papaya':                'assets/img/notas/papaya.webp',
  'pensamiento':           'assets/img/notas/pensamiento.webp',
  'pera':                  'assets/img/notas/pera.webp',
  'pera asiatica':         'assets/img/notas/pera-asiatica.webp',
  'petitgrain':            'assets/img/notas/petitgrain.webp',
  'pimienta blanca':       'assets/img/notas/pimienta-blanca.webp',
  'pimienta roja':         'assets/img/notas/pimienta-roja.webp',
  'pitahaya':              'assets/img/notas/pitahaya.webp',
  'ralladura de naranja':  'assets/img/notas/ralladura-de-naranja.webp',
  'rosa bulgara':          'assets/img/notas/rosa-bulgara.webp',
  'rosa de taif':          'assets/img/notas/rosa-de-taif.webp',
  'ruibarbo':              'assets/img/notas/ruibarbo.webp',
  'sal marina':            'assets/img/notas/sal-marina.webp',
  'salvia sclarea':        'assets/img/notas/salvia-sclarea.webp',
  'sandia':                'assets/img/notas/sandia.webp',
  'sorbete':               'assets/img/notas/sorbete.webp',
  'sorbete de manzana':    'assets/img/notas/sorbete-de-manzana.webp',
  'tagete':                'assets/img/notas/tagete.webp',
  'tamarindo':             'assets/img/notas/tamarindo.webp',
  'tilo':                  'assets/img/notas/tilo.webp',
  'tomillo':               'assets/img/notas/tomillo.webp',
  'vainilla bourbon':      'assets/img/notas/vainilla-bourbon.webp',
  'verbena':               'assets/img/notas/verbena.webp',
  'vodka':                 'assets/img/notas/vodka.webp',
  'whisky':                'assets/img/notas/whisky.webp',

  //  --- marcadores, aun sin foto (20) --------------------------------------
  //  Generados, no fotos. Son las notas MAS repetidas del catalogo -- almizcle
  //  57 veces, vainilla 47, ambar 47 -- asi que son las que mas se ganarian
  //  sustituyendo. Para cambiarlas: dejar la foto en assets/notas/ con el
  //  mismo nombre y correr scripts/optimizar-notas.mjs.
  'almizcle':      'assets/img/notas/almizcle.webp',
  'vainilla':      'assets/img/notas/vainilla.webp',
  'ambar':         'assets/img/notas/ambar.webp',
  'sandalo':       'assets/img/notas/sandalo.webp',
  'pachuli':       'assets/img/notas/pachuli.webp',
  'bergamota':     'assets/img/notas/bergamota.webp',
  'jazmin':        'assets/img/notas/jazmin.webp',
  'lavanda':       'assets/img/notas/lavanda.webp',
  'cedro':         'assets/img/notas/cedro.webp',
  'mandarina':     'assets/img/notas/mandarina.webp',
  'madera':        'assets/img/notas/madera.webp',
  'vetiver':       'assets/img/notas/vetiver.webp',
  'tonka':         'assets/img/notas/tonka.webp',
  'cardamomo':     'assets/img/notas/cardamomo.webp',
  'limon':         'assets/img/notas/limon.webp',
  'canela':        'assets/img/notas/canela.webp',
  'jengibre':      'assets/img/notas/jengibre.webp',
  'rosa':          'assets/img/notas/rosa.webp',
  'nuez moscada':  'assets/img/notas/nuez-moscada.webp',
  'cuero':         'assets/img/notas/cuero.webp',

  //  --- catalogo completo de la tienda (oct. 2026): 118 mas ----------
  //  Las notas que faltaban al entrar los 1.844 productos de Shopify con
  //  sus fichas de Fragrantica. Mismo proceso: masters en assets/notas/
  //  y scripts/optimizar-notas.mjs.
  'acacia':                'assets/img/notas/acacia.webp',
  'acai':                  'assets/img/notas/acai.webp',
  'aceite de cade':        'assets/img/notas/aceite-de-cade.webp',
  'alcaravea':             'assets/img/notas/alcaravea.webp',
  'algodon de azucar':     'assets/img/notas/algodon-de-azucar.webp',
  'aloe vera':             'assets/img/notas/aloe-vera.webp',
  'amapola':               'assets/img/notas/amapola.webp',
  'amarilis':              'assets/img/notas/amarilis.webp',
  'ambreta':               'assets/img/notas/ambreta.webp',
  'angelica':              'assets/img/notas/angelica.webp',
  'arroz':                 'assets/img/notas/arroz.webp',
  'avellana':              'assets/img/notas/avellana.webp',
  'azucar':                'assets/img/notas/azucar.webp',
  'balsamo de gurjun':     'assets/img/notas/balsamo-de-gurjun.webp',
  'balsamo de tolu':       'assets/img/notas/balsamo-de-tolu.webp',
  'boronia':               'assets/img/notas/boronia.webp',
  'calamansi':             'assets/img/notas/calamansi.webp',
  'calamo':                'assets/img/notas/calamo.webp',
  'camelia':               'assets/img/notas/camelia.webp',
  'campanilla':            'assets/img/notas/campanilla.webp',
  'caoba':                 'assets/img/notas/caoba.webp',
  'carambola':             'assets/img/notas/carambola.webp',
  'carbon':                'assets/img/notas/carbon.webp',
  'castana':               'assets/img/notas/castana.webp',
  'caviar':                'assets/img/notas/caviar.webp',
  'cebada':                'assets/img/notas/cebada.webp',
  'cera de abejas':        'assets/img/notas/cera-de-abejas.webp',
  'champana':              'assets/img/notas/champana.webp',
  'chicle':                'assets/img/notas/chicle.webp',
  'chile':                 'assets/img/notas/chile.webp',
  'chinotto':              'assets/img/notas/chinotto.webp',
  'ciclamen':              'assets/img/notas/ciclamen.webp',
  'cidra':                 'assets/img/notas/cidra.webp',
  'civeta':                'assets/img/notas/civeta.webp',
  'creme brulee':          'assets/img/notas/creme-brulee.webp',
  'cupcake':               'assets/img/notas/cupcake.webp',
  'curcuma':               'assets/img/notas/curcuma.webp',
  'cypriol':               'assets/img/notas/cypriol.webp',
  'dalia':                 'assets/img/notas/dalia.webp',
  'datura':                'assets/img/notas/datura.webp',
  'escaramujo':            'assets/img/notas/escaramujo.webp',
  'espino blanco':         'assets/img/notas/espino-blanco.webp',
  'estragon':              'assets/img/notas/estragon.webp',
  'eucalipto':             'assets/img/notas/eucalipto.webp',
  'flor de albaricoque':   'assets/img/notas/flor-de-albaricoque.webp',
  'flor de algodon':       'assets/img/notas/flor-de-algodon.webp',
  'flor de cactus':        'assets/img/notas/flor-de-cactus.webp',
  'flor de cerezo':        'assets/img/notas/flor-de-cerezo.webp',
  'flor de durazno':       'assets/img/notas/flor-de-durazno.webp',
  'flor de frambuesa':     'assets/img/notas/flor-de-frambuesa.webp',
  'flor de limon':         'assets/img/notas/flor-de-limon.webp',
  'flor de mandarina':     'assets/img/notas/flor-de-mandarina.webp',
  'flor de pera':          'assets/img/notas/flor-de-pera.webp',
  'flor de pomelo':        'assets/img/notas/flor-de-pomelo.webp',
  'flor de tabaco':        'assets/img/notas/flor-de-tabaco.webp',
  'frangipani':            'assets/img/notas/frangipani.webp',
  'glicinia':              'assets/img/notas/glicinia.webp',
  'goji':                  'assets/img/notas/goji.webp',
  'guayaba':               'assets/img/notas/guayaba.webp',
  'guisante de olor':      'assets/img/notas/guisante-de-olor.webp',
  'helado':                'assets/img/notas/helado.webp',
  'heno':                  'assets/img/notas/heno.webp',
  'hibisco':               'assets/img/notas/hibisco.webp',
  'hiedra':                'assets/img/notas/hiedra.webp',
  'hielo':                 'assets/img/notas/hielo.webp',
  'hierba':                'assets/img/notas/hierba.webp',
  'higo':                  'assets/img/notas/higo.webp',
  'hinojo':                'assets/img/notas/hinojo.webp',
  'hoja de mandarina':     'assets/img/notas/hoja-de-mandarina.webp',
  'hoja de manzano':       'assets/img/notas/hoja-de-manzano.webp',
  'hoja de palma':         'assets/img/notas/hoja-de-palma.webp',
  'hoja de pera':          'assets/img/notas/hoja-de-pera.webp',
  'hoja de platano':       'assets/img/notas/hoja-de-platano.webp',
  'hoja de tomate':        'assets/img/notas/hoja-de-tomate.webp',
  'humo':                  'assets/img/notas/humo.webp',
  'junco':                 'assets/img/notas/junco.webp',
  'kumquat':               'assets/img/notas/kumquat.webp',
  'leche':                 'assets/img/notas/leche.webp',
  'licor':                 'assets/img/notas/licor.webp',
  'lino':                  'assets/img/notas/lino.webp',
  'macarons':              'assets/img/notas/macarons.webp',
  'mahonia':               'assets/img/notas/mahonia.webp',
  'mangostan':             'assets/img/notas/mangostan.webp',
  'mani':                  'assets/img/notas/mani.webp',
  'manzanilla':            'assets/img/notas/manzanilla.webp',
  'massoia':               'assets/img/notas/massoia.webp',
  'merengue':              'assets/img/notas/merengue.webp',
  'mimosa':                'assets/img/notas/mimosa.webp',
  'mirra':                 'assets/img/notas/mirra.webp',
  'mirto':                 'assets/img/notas/mirto.webp',
  'nectarina':             'assets/img/notas/nectarina.webp',
  'nomeolvides':           'assets/img/notas/nomeolvides.webp',
  'olivo':                 'assets/img/notas/olivo.webp',
  'osmanto':               'assets/img/notas/osmanto.webp',
  'pan de jengibre':       'assets/img/notas/pan-de-jengibre.webp',
  'panna cotta':           'assets/img/notas/panna-cotta.webp',
  'papiro':                'assets/img/notas/papiro.webp',
  'pepino':                'assets/img/notas/pepino.webp',
  'pistacho':              'assets/img/notas/pistacho.webp',
  'polygonum':             'assets/img/notas/polygonum.webp',
  'regaliz':               'assets/img/notas/regaliz.webp',
  'resinas':               'assets/img/notas/resinas.webp',
  'retama':                'assets/img/notas/retama.webp',
  'roble':                 'assets/img/notas/roble.webp',
  'salvado':               'assets/img/notas/salvado.webp',
  'sesamo':                'assets/img/notas/sesamo.webp',
  'shiso':                 'assets/img/notas/shiso.webp',
  'sicomoro':              'assets/img/notas/sicomoro.webp',
  'siempreviva':           'assets/img/notas/siempreviva.webp',
  'te':                    'assets/img/notas/te.webp',
  'teca':                  'assets/img/notas/teca.webp',
  'terracota':             'assets/img/notas/terracota.webp',
  'thanaka':               'assets/img/notas/thanaka.webp',
  'tiare':                 'assets/img/notas/tiare.webp',
  'tierra':                'assets/img/notas/tierra.webp',
  'trebol':                'assets/img/notas/trebol.webp',
  'trufa':                 'assets/img/notas/trufa.webp',
  'uvas':                  'assets/img/notas/uvas.webp',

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
 * La foto de una NOTA, o null.
 *
 * Solo notas. Los acordes no llevan foto: son abstracciones —"cítrico",
 * "amaderado", "dulce"— y ponerles una imagen concreta es mentir sobre lo
 * que significan. Ademas salia desigual: catorce acordes se llamaban igual
 * que una nota, asi que 54 de los 420 circulos del catalogo pescaban su
 * foto y el resto quedaban en color plano. El circulo de acorde lleva el
 * color de su familia y ya esta.
 *
 * Devuelve null y no un respaldo: antes caia en una imagen de familia y al
 * final en una neutra, asi que NUNCA devolvia nada falso y los
 * `.filter(n => imagenDeNota(n))` que hay en ui.js no filtraban nada. La
 * tira de la imagen compartible se llenaba de manchas grises creyendo que
 * eran fotos.
 */
export function imagenDeNota(nombre) {
  const ruta = IMAGENES[pelado(nombre)];
  return ruta ? recurso(ruta) : null;
}

/* ===========================================================================
   LOS ACORDES

   Van en su propio mapa y no dentro de IMAGENES, aunque las dos cosas
   devuelvan una imagen por un nombre. Son cosas distintas: una NOTA es un
   ingrediente y su foto es ese ingrediente; un ACORDE es a que huele el
   conjunto, y su imagen es una ilustracion hecha a proposito para el.

   Y hay siete nombres que son las dos cosas a la vez —cereza, rosa, coco,
   vainilla, cacao, almendra, cafe—. En un solo mapa, esos devolverian la foto
   del ingrediente o la ilustracion del acorde segun el orden de las claves,
   que es justo el tipo de detalle que se rompe solo meses despues.

   Los archivos salen de assets/acordes/ (los masters, 1254px) pasados por
   scripts/acordes-a-webp.ps1: 224px en WebP, que es lo que hace falta para
   verlos a 60-110px en pantallas al doble de densidad.
   =========================================================================== */
const ACORDES = new Set([
  'acuatico', 'ahumado', 'almendra', 'amaderado', 'ambarado', 'aromatico',
  'atalcado', 'cacao', 'cafe', 'calido', 'caramelo', 'cereza',
  'chipre', 'citrico', 'coco', 'cremoso', 'cuero', 'dulce',
  'elegante', 'especiado', 'floral', 'fresco', 'frutal', 'gourmand',
  'incienso', 'intenso', 'limpio', 'oud', 'rosa', 'salado',
  'tabaco', 'tropical', 'vainilla', 'verde'
]);

/** La ilustracion de un acorde, o null si no la tiene. */
export function imagenDeAcorde(nombre) {
  const n = pelado(nombre);
  return ACORDES.has(n) ? recurso('assets/img/acordes/' + n + '.webp') : null;
}
