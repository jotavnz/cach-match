/**
 * Formateo de datos del catalogo para presentacion.
 * Compartido por ui.js y por el audit de scripts/names.html, para que la
 * verificacion corra sobre la funcion real y no sobre una copia.
 */

/**
 * Los nombres del CSV traen marca, tamaño, concentracion y genero repetidos.
 *
 * Dos trampas de este inventario:
 *
 *  - El tamaño no siempre lleva unidad: "Turathi Red 3.0 Edp Women". Se
 *    quitan tambien los decimales sueltos, pero solo si van precedidos de
 *    espacio, para no destrozar "L.12.12 Blanc" de Lacoste.
 *
 *  - Hay perfumes que se llaman igual que su marca ("Aramis", "Bentley",
 *    "Joop"). Al quitar el prefijo de marca no queda nada, asi que en ese
 *    caso el nombre ES la marca, no el modelo crudo del CSV.
 */
export function cleanName(p) {
  const brand = String(p.brand || '');
  let n = String(p.model || '');

  // La marca sale primero: hay marcas con "&" (Abercrombie & Fitch,
  // Dolce & Gabbana) y partir antes las decapitaba.
  let strippedBrand = false;
  if (brand && n.toLowerCase().startsWith(brand.toLowerCase())) {
    n = n.slice(brand.length).trim();
    strippedBrand = true;
  }

  // Ahora si: los sets listan su contenido tras un "+" o un "&".
  n = n.split(/\s*[+&]\s*/)[0];
  n = n
    .replace(/\([^)]*\)?/g, ' ')
    // (^|\s) y no solo \s: al quitar la marca el tamaño queda al inicio
    // ("Aramis 3.7 Oz EDT" -> "3.7 Oz EDT") y no lo cazaba.
    .replace(/(^|\s)\d+(\.\d+)?\s*(oz|ml|pcs?)\b\.?/gi, ' ')
    .replace(/(^|\s)\d+\.\d+(?=\s|$)/g, ' ')
    .replace(/\b(eau\s+de\s+)?(parfum|toilette|cologne|edp|edt|edc)\b/gi, ' ')
    .replace(/\bfor\s+(men|women|unisex)\b/gi, ' ')
    .replace(/\bpour\s+(femme|homme)\b/gi, ' ')
    .replace(/\b(men|women|woman|unisex)\s*$/gi, ' ')
    // Codigos de almacen pegados al final: "Ciara 2.3 Oz EDT for Women 100 STR".
    // Salian tal cual en el titular del resultado.
    .replace(/\s\d{2,4}\s*(str|pcs?|set)\b\.?/gi, ' ')
    .replace(/\s(str|sh|uni)\s*$/gi, ' ')
    .replace(/^\s*(oz|ml)\s*$/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s.,\-–—]+|[\s.,\-–—]+$/g, '')
    .trim();

  // Si al quitar la marca no quedo nada, el perfume se llama como su marca
  // ("Aramis", "Bentley", "Joop"): ese es el nombre, no el modelo crudo.
  if (!n && strippedBrand) return titleCase(brand);

  return titleCase(n) || titleCase(brand) || String(p.model || '');
}

/**
 * Capitaliza solo las palabras que vienen enteras en minuscula. Deja
 * intactas las siglas y los nombres ya bien escritos: "212 VIP", "9 PM".
 */
function titleCase(s) {
  return s.replace(/\b[a-záéíóúñ][a-záéíóúñ']*\b/g,
    w => w[0].toUpperCase() + w.slice(1));
}

export function money(n) {
  return Number(n) ? '$' + Number(n).toFixed(2) : 'sin precio';
}

/** Iniciales para la firma olfativa cuando no hay imagen de producto. */
export function initials(p) {
  return cleanName(p).split(/\s+/).slice(0, 2)
    .map(w => w[0] || '').join('').toUpperCase() || 'CM';
}

/**
 * Acorde -> par de color de la firma olfativa.
 *
 * Vive aqui porque la usan la pantalla de resultado (como gradiente CSS) y
 * la tarjeta para compartir (como gradiente de canvas). Estaba duplicada en
 * los dos sitios y ademas rompia el build de archivo unico al aplanarse.
 */
const ACCORD_COLORS = {
  'fresco':     ['#c3ddd4', '#9ec9d8'],
  'limpio':     ['#e2e8e4', '#c2d2cf'],
  'cítrico':    ['#e8e5b0', '#c9dba0'],
  'acuático':   ['#a9ccd6', '#8fb8cf'],
  'amaderado':  ['#cbb89c', '#9d8365'],
  'dulce':      ['#f0d5c8', '#e5b9a8'],
  'elegante':   ['#d6d3c4', '#b0b4a8'],
  'floral':     ['#f0d3dd', '#dcb8cc'],
  'intenso':    ['#a5a7a9', '#6d7174'],
  'ambarado':   ['#eccfa0', '#d9ab6c'],
  'oud':        ['#a89078', '#6f5a4a'],
  'cálido':     ['#f0cda8', '#dda878'],
  'gourmand':   ['#e3c4a2', '#c69a72'],
  'cuero':      ['#b09880', '#7a6250'],
  'ahumado':    ['#adaba6', '#7e7d79'],
  'frutal':     ['#f2d2b4', '#e8ac9c'],
  'tropical':   ['#f0dcb0', '#dcc088'],
  'almizclado': ['#e4e0d6', '#c8c3b5']
};

const SIG_FALLBACK = ['#dfe4c8', '#a9ccd6'];

/** El primer acorde o nota reconocido decide el color del producto. */
export function sigPair(p) {
  for (const a of [...(p.accords || []), ...(p.notes || [])]) {
    const c = ACCORD_COLORS[String(a).toLowerCase()];
    if (c) return c;
  }
  return SIG_FALLBACK;
}
