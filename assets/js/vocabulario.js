/**
 * Caché Match — las notas y los acordes en inglés.
 *
 * El catálogo guarda las notas EN ESPAÑOL y eso no cambia. Son la clave
 * canónica de todo lo demás: `familiaDeNota` deduce el color buscando
 * "jazmín" dentro del nombre, `imagenDeNota` abre `assets/img/notas/jazmin.webp`
 * y el motor cruza acordes contra esas mismas cadenas. Traducir el dato en
 * origen habría obligado a duplicar las tres cosas.
 *
 * Así que aquí sólo se traduce AL PINTAR. El dato sigue diciendo "bergamota"
 * y la pantalla inglesa dice "bergamot"; el color y la foto los sigue
 * eligiendo la palabra española, que es la que conoce el resto del código.
 *
 * La clave es lo que devuelve `pelado()` sobre el nombre del catálogo:
 * minúsculas y sin tildes. Por eso "citrico" y "cítrico" —que en el catálogo
 * aparecen los dos— caen en la misma entrada y no hay que repetirla.
 *
 * Los nombres ingleses son los de Fragrantica, que es de donde salen los
 * datos: quien reconozca "ambroxan" o "cashmeran" los va a leer igual.
 */

/*  La normalizacion viene de notas.js y no se copia aqui: si las claves de
 *  este mapa se pelaran distinto que las de las fotos, una nota tendria foto
 *  y no traduccion, o al reves, y el fallo solo se veria en pantalla. */
import { pelado } from './notas.js';

/* ---------------------------------------------------------------- acordes */
/*  Los 37 del catálogo. Un acorde es a qué huele el conjunto, así que se
 *  traduce por el adjetivo que usa Fragrantica en su barra de acordes
 *  ("woody", "amber"), no por el sustantivo del ingrediente. */
const ACORDES_EN = {
  acuatico:  'aquatic',   ahumado:   'smoky',     almendra:  'almond',
  amaderado: 'woody',     ambarado:  'amber',     aromatico: 'aromatic',
  atalcado:  'powdery',   cacao:     'cacao',     cafe:      'coffee',
  calido:    'warm spicy', caramelo: 'caramel',   cereza:    'cherry',
  chipre:    'chypre',    citrico:   'citrus',    coco:      'coconut',
  cremoso:   'creamy',    cuero:     'leather',   dulce:     'sweet',
  elegante:  'elegant',   especiado: 'spicy',     floral:    'floral',
  fresco:    'fresh',     frutal:    'fruity',    gourmand:  'gourmand',
  incienso:  'incense',   intenso:   'intense',   limpio:    'clean',
  oud:       'oud',       rosa:      'rose',      salado:    'salty',
  tabaco:    'tobacco',   tropical:  'tropical',  vainilla:  'vanilla',
  verde:     'green'
};

/* ----------------------------------------------------------------- notas */
/*  Las 240 del catálogo. Se escriben en minúscula: quien las pinta decide si
 *  van en versalita (la tira de la imagen) o tal cual (los círculos). */
const NOTAS_EN = {
  abedul: 'birch', abeto: 'fir', acuatico: 'aquatic notes', ahumado: 'smoke',
  ajenjo: 'wormwood', albahaca: 'basil', albaricoque: 'apricot',
  aldehidos: 'aldehydes', alerce: 'larch', 'alga roja': 'red algae',
  'algas marinas': 'seaweed', almendra: 'almond', 'almendra amarga': 'bitter almond',
  almizcle: 'musk', 'almizcle blanco': 'white musk', amaderado: 'woody notes',
  ambroxan: 'ambroxan', ante: 'suede', anis: 'anise', arena: 'sand',
  artemisa: 'mugwort', arandano: 'cranberry', azafran: 'saffron',
  azahar: 'orange blossom', bambu: 'bamboo', benjui: 'benzoin',
  bergamota: 'bergamot', bourbon: 'bourbon', 'balsamo de peru': 'peru balsam',
  cacao: 'cacao', cachemira: 'cashmere wood', cafe: 'coffee', canela: 'cinnamon',
  cannabis: 'cannabis', caramelo: 'caramel', cardamomo: 'cardamom',
  cashmeran: 'cashmeran', 'cana de azucar': 'sugar cane', cedro: 'cedar',
  cereza: 'cherry', 'cereza negra': 'black cherry',
  'chocolate blanco': 'white chocolate', 'chocolate negro': 'dark chocolate',
  cilantro: 'coriander', cipres: 'cypress', ciruela: 'plum', clavel: 'carnation',
  clavo: 'clove', coco: 'coconut', comino: 'cumin', conac: 'cognac',
  'crema batida': 'whipped cream',
  cremoso: 'creamy notes', cuero: 'leather', cumarina: 'coumarin',
  citrico: 'citrus', citricos: 'citruses', davana: 'davana', dulce: 'sweet notes',
  'dulce de leche': 'dulce de leche', datiles: 'dates', elegante: 'elegant notes',
  elemi: 'elemi', enebro: 'juniper', especias: 'spices', estoraque: 'styrax',
  'flor blanca': 'white flower', 'flor de almendro': 'almond blossom',
  'flor de la pasion': 'passionflower', 'flor de manzano': 'apple blossom',
  floral: 'floral notes', flores: 'flowers', 'flores blancas': 'white flowers',
  frambuesa: 'raspberry', fresa: 'strawberry', fresco: 'fresh notes',
  fresia: 'freesia', frutal: 'fruity notes', 'frutas confitadas': 'candied fruits',
  'frutas secas': 'dried fruits', 'frutas tropicales': 'tropical fruits',
  'frutos rojos': 'red berries', gardenia: 'gardenia', geranio: 'geranium',
  'geranio bourbon': 'bourbon geranium', granada: 'pomegranate',
  'grosella negra': 'blackcurrant', 'grosella roja': 'redcurrant',
  guayaco: 'guaiac wood', guayacan: 'guaiac wood', galbano: 'galbanum',
  'haba tonka': 'tonka bean', heliotropo: 'heliotrope', 'hoja de higuera': 'fig leaf',
  'hoja de pina': 'pineapple leaf', 'hoja de violeta': 'violet leaf',
  'hojas verdes': 'green leaves', incienso: 'incense', iris: 'iris', jabon: 'soap',
  jacinto: 'hyacinth', 'jacinto de agua': 'water hyacinth', jara: 'cistus',
  jazmin: 'jasmine', 'jazmin acuatico': 'water jasmine',
  'jazmin sambac': 'jasmine sambac', jengibre: 'ginger', kiwi: 'kiwi',
  labdano: 'labdanum', labdanum: 'labdanum', lactonas: 'lactones', laurel: 'laurel',
  lavanda: 'lavender', lavandin: 'lavandin', 'leche de almendra': 'almond milk',
  'leche de coco': 'coconut milk', lichi: 'lychee', lila: 'lilac', lima: 'lime',
  limoncillo: 'lemongrass', limpio: 'clean notes', limon: 'lemon',
  'limon azucarado': 'sugared lemon', 'limon italiano': 'italian lemon',
  lirio: 'lily', 'lirio blanco': 'white lily', longoza: 'longoza', loto: 'lotus',
  madera: 'wood', 'madera de deriva': 'driftwood', 'madera seca': 'dry wood',
  'maderas ambaradas': 'amberwood', 'maderas preciosas': 'precious woods',
  madreselva: 'honeysuckle', magnolia: 'magnolia', malvavisco: 'marshmallow',
  mandarina: 'mandarin', 'mandarina verde': 'green mandarin', mango: 'mango',
  manzana: 'apple', 'manzana roja': 'red apple', 'manzana verde': 'green apple',
  maracuya: 'passion fruit', mascarpone: 'mascarpone', melocoton: 'peach',
  melon: 'melon', 'membrillo rojo': 'red quince', menta: 'mint', miel: 'honey',
  mirabel: 'mirabelle', mora: 'blackberry', 'mousse de leche': 'milk mousse',
  muguete: 'lily of the valley', musgo: 'moss', 'musgo de roble': 'oakmoss',
  naranja: 'orange', 'naranja amarga': 'bitter orange', 'naranja dulce': 'sweet orange',
  'naranja sanguina': 'blood orange', narciso: 'narcissus', nardo: 'tuberose',
  nenufar: 'water lily', neroli: 'neroli', 'notas acuaticas': 'aquatic notes',
  'notas amaderadas': 'woody notes', 'notas atalcadas': 'powdery notes',
  'notas balsamicas': 'balsamic notes', 'notas de frutos secos': 'nutty notes',
  'notas florales': 'floral notes', 'notas frutales': 'fruity notes',
  'notas lactonicas': 'lactonic notes', 'notas marinas': 'marine notes',
  'notas ozonicas': 'ozonic notes', 'notas saladas': 'salty notes',
  'notas verdes': 'green notes', 'nuez moscada': 'nutmeg', olibano: 'frankincense',
  opoponax: 'opoponax', orquidea: 'orchid', oregano: 'oregano', oud: 'oud',
  pachuli: 'patchouli', palmarosa: 'palmarosa', 'palo de rosa': 'rosewood',
  'palo santo': 'palo santo', papaya: 'papaya', pensamiento: 'pansy',
  peonia: 'peony', pera: 'pear', 'pera asiatica': 'nashi pear',
  petitgrain: 'petitgrain', pimienta: 'pepper', 'pimienta blanca': 'white pepper',
  'pimienta de jamaica': 'allspice', 'pimienta negra': 'black pepper',
  'pimienta roja': 'red pepper', 'pimienta rosa': 'pink pepper', pino: 'pine',
  pitahaya: 'dragon fruit', pina: 'pineapple', pomelo: 'grapefruit',
  'pomelo rosa': 'pink grapefruit', praline: 'praline',
  'ralladura de naranja': 'orange zest', resinas: 'resins', romero: 'rosemary',
  ron: 'rum', rosa: 'rose', 'rosa bulgara': 'bulgarian rose',
  'rosa de taif': 'taif rose', ruibarbo: 'rhubarb', sal: 'salt',
  'sal marina': 'sea salt', salvia: 'sage', 'salvia sclarea': 'clary sage',
  sandia: 'watermelon', sorbete: 'sorbet', 'sorbete de manzana': 'apple sorbet',
  sandalo: 'sandalwood', tabaco: 'tobacco', tagete: 'marigold',
  tamarindo: 'tamarind', tilo: 'linden', toffee: 'toffee', tomillo: 'thyme',
  tonka: 'tonka', 'te verde': 'green tea', vainilla: 'vanilla',
  'vainilla bourbon': 'bourbon vanilla', verbena: 'verbena', verde: 'green notes',
  vetiver: 'vetiver', violeta: 'violet', vodka: 'vodka', whisky: 'whiskey',
  'ylang-ylang': 'ylang-ylang', yuzu: 'yuzu', ambar: 'amber',
  'ambar gris': 'ambergris'
};

/**
 * Cómo se escribe una nota o un acorde en el idioma que se esté pintando.
 *
 * En español devuelve lo que ya devolvía `etiquetaDeNota`: el nombre del
 * catálogo con su tilde. En inglés busca primero entre los acordes y después
 * entre las notas, porque siete palabras —cereza, rosa, coco, vainilla,
 * cacao, almendra, café— son las dos cosas y como acorde significan otra:
 * el acorde "cereza" es el olor del conjunto ("cherry" a secas) y la nota
 * cereza es el ingrediente. Quien llama pasa `esAcorde` cuando lo sabe.
 *
 * Si una nota nueva llega sin traducir se devuelve tal cual, en español. Es
 * feo pero es honesto: mejor una palabra sola en español que inventarse una
 * traducción o dejar el círculo en blanco.
 */
export function palabra(nombre, idioma, esAcorde = false) {
  if (idioma !== 'en') return nombre;
  const k = pelado(nombre);
  if (esAcorde) return ACORDES_EN[k] || NOTAS_EN[k] || nombre;
  return NOTAS_EN[k] || ACORDES_EN[k] || nombre;
}
