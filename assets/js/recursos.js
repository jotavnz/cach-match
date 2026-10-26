/**
 * Caché Match — donde vive lo que no es codigo.
 *
 * El Match corre en dos sitios y cada uno guarda las cosas a su manera:
 *
 *   - Suelto (index.html, servir.py, el standalone): con sus carpetas de
 *     siempre, `assets/img/notas/rosa.webp`, `data/catalog.json`.
 *
 *   - Dentro del theme de Shopify (sections/cache-match-app.liquid): el
 *     theme no admite subcarpetas en `assets/`, asi que scripts/
 *     build-shopify.py aplana cada ruta con el prefijo `cm-`. La seccion
 *     declara `window.CACHE_MATCH` ANTES de cargar este codigo, con la base
 *     de los assets y las URLs (versionadas) de los datos.
 *
 * Todo el que pida un archivo pasa por `recurso()`, y asi el resto del codigo
 * no sabe en cual de los dos esta. La regla de aplanado vive aqui y en
 * build-shopify.py (`aplanar_ruta`): si se toca una, se toca la otra.
 */

/** La configuracion que deja la seccion de Shopify, o null si va suelto. */
export const SHOPIFY = (typeof window !== 'undefined' && window.CACHE_MATCH) || null;

/** `assets/img/notas/rosa.webp` -> `cm-nota-rosa.webp`. En minusculas: el
 *  theme exige los nombres de archivo asi. */
export function rutaAplanada(ruta) {
  const r = String(ruta).replace(/^\.?\//, '');
  const regla = [
    ['assets/img/notas/',   'cm-nota-'],
    ['assets/img/acordes/', 'cm-acorde-'],
    ['assets/img/',         'cm-img-'],
    ['assets/',             'cm-']
  ].find(([de]) => r.startsWith(de));
  return (regla ? regla[1] + r.slice(regla[0].length) : r).toLowerCase();
}

/**
 * La URL de un archivo del Match.
 *
 * Los datos (`data/…`) traen su URL propia en la configuracion porque
 * cambian con cada catalogo y necesitan el `?v=` de Shopify para no servir
 * uno viejo de cache. Las fotos no cambian, y van contra la base.
 */
export function recurso(ruta) {
  if (!SHOPIFY || !ruta) return ruta;
  const r = String(ruta);
  if (/^(https?:)?\/\//.test(r) || r.startsWith('data:') || r.startsWith('blob:')) return r;
  if (SHOPIFY.datos && SHOPIFY.datos[r]) return SHOPIFY.datos[r];
  if (r.startsWith('assets/')) return SHOPIFY.base + rutaAplanada(r);
  return r;
}

/**
 * El elemento que contiene el Match.
 *
 * Suelto es el `body`. Dentro de una pagina de la tienda NO puede serlo: las
 * clases de estado (`on-result`, `ya-bajo`) y los paneles flotantes tienen
 * que colgar de la caja del Match, que es donde llegan sus estilos. Colgados
 * del `body` de la tienda quedaban fuera de su CSS y sin sus variables.
 */
export function raiz() {
  return document.querySelector('[data-cache-match]') || document.body;
}

/**
 * Donde empieza el Match en la pagina, en px desde arriba del documento.
 * Suelto es 0. En la tienda, lo que ocupan la barra de anuncios y el header.
 */
export function inicioDelMatch() {
  const r = raiz();
  if (r === document.body) return 0;
  return Math.max(0, Math.round(r.getBoundingClientRect().top + window.scrollY));
}

/**
 * Cuanto tapan arriba los elementos fijos de la tienda (el header pegajoso
 * del movil, sobre todo). Suelto es 0. La seccion dice cuales mirar en
 * `header`, una lista de selectores: el Match no puede saber como se llama
 * el header de cada theme.
 */
export function tapaArriba() {
  if (!SHOPIFY || !SHOPIFY.header) return 0;
  let tapa = 0;
  for (const n of document.querySelectorAll(SHOPIFY.header)) {
    const cs = getComputedStyle(n);
    if (cs.display === 'none' || (cs.position !== 'sticky' && cs.position !== 'fixed')) continue;
    const r = n.getBoundingClientRect();
    if (r.height > 0) tapa = Math.max(tapa, Math.round(r.height + Math.max(0, parseFloat(cs.top) || 0)));
  }
  return tapa;
}

/**
 * El alto que le toca al Match: el de la ventana menos lo que ocupa la
 * tienda por encima, como hacia el iframe (que medía `100svh` menos el
 * header). El CSS del theme lo lee como `--cm-vh` en vez de `vh`: sin esto
 * la tarjeta del resultado, que se escala con el alto, saldria calculada
 * para una pantalla entera y se cortaria por abajo.
 *
 * En movil nunca menos de 680 px: la pregunta mas alta mide 670 y en un
 * iPhone 13 lo que queda bajo el header son 593 (re-QA del 26 de octubre).
 */
export function medirAlto() {
  const r = raiz();
  if (r === document.body) return;
  const arriba = Math.min(inicioDelMatch(), window.innerHeight * 0.4);
  const minimo = window.innerWidth < 750 ? 680 : 0;
  const alto = Math.max(window.innerHeight - arriba, minimo);
  r.style.setProperty('--cm-vh', (alto / 100) + 'px');
}
