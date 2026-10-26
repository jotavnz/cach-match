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
  'ambar gris': 'ambergris',

  /*  Catálogo completo de la tienda (oct. 2026): las que entraron con las
   *  fichas de Fragrantica. El nombre inglés es el de Fragrantica, igual que
   *  arriba; data/notas.tsv tiene la tabla al revés, de Fragrantica al
   *  catálogo. */
  acacia: 'acacia', acai: 'açaí', genciana: 'gentian', junco: 'bulrush', 'aceite de cade': 'cade oil',
  'agua tonica': 'tonic water', akigalawood: 'akigalawood',
  alcaravea: 'caraway', 'algodon de azucar': 'cotton candy',
  'aloe vera': 'aloe vera', amapola: 'poppy', ambreta: 'ambrette',
  amyris: 'amyris', angelica: 'angelica', arroz: 'rice', avellana: 'hazelnut',
  azucar: 'sugar', 'balsamo de gurjun': 'gurjan balsam',
  'balsamo de tolu': 'tolu balsam', boronia: 'boronia', brioche: 'brioche',
  calamo: 'calamus', calypsone: 'calypsone', camelia: 'camellia',
  campanilla: 'bellflower', caoba: 'mahogany', caqui: 'persimmon',
  carambola: 'star fruit', carbon: 'coal', castana: 'chestnut',
  caviar: 'caviar', cebada: 'barley', 'cera de abejas': 'beeswax',
  champaca: 'champaca', champana: 'champagne', chicle: 'bubble gum',
  chile: 'chili pepper', chinotto: 'chinotto', ciclamen: 'cyclamen',
  cidra: 'citron', civeta: 'civet', clearwood: 'clearwood', coca: 'coca',
  cola: 'cola', 'creme brulee': 'crème brûlée', cupcake: 'cupcake',
  curcuma: 'turmeric', cypriol: 'cypriol', dalia: 'dahlia', datura: 'datura',
  dreamwood: 'dreamwood', ebano: 'ebony', endrino: 'blackthorn',
  escaramujo: 'rose hip', 'espino blanco': 'hawthorn', estragon: 'tarragon',
  eucalipto: 'eucalyptus', 'flor de albaricoque': 'apricot blossom',
  'flor de albizia': 'silk tree blossom', 'flor de algodon': 'cotton flower',
  'flor de cactus': 'cactus flower', 'flor de cerezo': 'cherry blossom',
  'flor de durazno': 'peach blossom', 'flor de frambuesa': 'raspberry bloom',
  'flor de jengibre': 'ginger flower', 'flor de limon': 'lemon blossom',
  'flor de moringa': 'moringa blossom', 'flor de pera': 'pear blossom',
  'flor de pomelo': 'grapefruit blossom', 'flor de tabaco': 'tobacco blossom',
  frangipani: 'frangipani', galleta: 'biscuit', glicinia: 'wisteria',
  goji: 'goji berry', 'grosella blanca': 'white currant', guayaba: 'guava',
  hedione: 'hedione', helado: 'ice cream', helecho: 'fern', heno: 'hay',
  hibisco: 'hibiscus', hiedra: 'ivy', hielo: 'ice', hierba: 'grass',
  higo: 'fig', hinojo: 'fennel', 'hoja de mandarina': 'mandarin leaf',
  'hoja de manzano': 'apple leaf', 'hoja de palma': 'palm leaf',
  'hoja de pera': 'pear leaf', 'hoja de platano': 'banana leaf',
  'hoja de tomate': 'tomato leaf', humo: 'smoke', 'iso e super': 'iso e super',
  'jarabe de arce': 'maple syrup', kephalis: 'kephalis', knafeh: 'knafeh',
  kumquat: 'kumquat', leche: 'milk', lentisco: 'mastic', licor: 'liquor',
  lino: 'flax', macarons: 'macarons', mahonia: 'mahonia', mani: 'peanut',
  maninka: 'maninka', manzanilla: 'chamomile', mate: 'mate',
  merengue: 'meringue', mimosa: 'mimosa', mirra: 'myrrh', mirto: 'myrtle',
  moepel: 'moepel', mystikal: 'mystikal', nectar: 'nectar',
  nectarina: 'nectarine', nieve: 'snow', 'notas aromaticas': 'aromatic notes',
  'notas cremosas': 'creamy notes', 'notas de lluvia': 'rain notes',
  'notas de piel': 'skin notes', 'notas dulces': 'sweet notes',
  'notas frescas': 'fresh notes', 'notas gourmand': 'gourmand notes',
  'notas metalicas': 'metallic notes', 'notas minerales': 'mineral notes',
  'notas orientales': 'oriental notes', 'notas solares': 'solar notes',
  nuez: 'walnut', olivo: 'olive tree', osmanto: 'osmanthus',
  palomitas: 'popcorn', 'pan de jengibre': 'gingerbread',
  'panna cotta': 'panna cotta', papiro: 'papyrus', pepino: 'cucumber',
  pepperwood: 'pepperwood', petalia: 'petalia',
  'pimiento verde': 'green bell pepper', pistacho: 'pistachio',
  platano: 'banana', pomarose: 'pomarose', raices: 'roots',
  regaliz: 'licorice', reseda: 'mignonette', retama: 'broom', roble: 'oak',
  rosyfolia: 'rosyfolia', salvado: 'bran', sauco: 'black elder', seda: 'silk',
  serenolide: 'serenolide', sesamo: 'sesame', shiso: 'shiso',
  sicomoro: 'sycamore', siempreviva: 'immortelle', sylkolide: 'sylkolide',
  te: 'tea', teca: 'teak wood', terracota: 'terracotta', tiare: 'tiare',
  tierra: 'earthy notes', trufa: 'truffle', uvas: 'grapes',
  'vino tinto': 'red wine', wolfwood: 'wolfwood', zanahoria: 'carrot'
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
